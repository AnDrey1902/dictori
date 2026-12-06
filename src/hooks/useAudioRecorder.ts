import { useState, useRef, useCallback } from 'react';
import { encodeWAV } from '../utils/audioUtils';

export interface AudioRecorderOptions {
  /** Called once when the VAD hears a long pause after speech (auto-stop). */
  onSilence?: () => void;
  /**
   * 16 kHz mono PCM blocks (~0.6 s each) emitted while recording, for live
   * streaming recognition. Best-effort: dropping blocks only affects preview.
   */
  onLiveChunk?: (samples: Float32Array) => void;
}

export interface UseAudioRecorderReturn {
  isRecording: boolean;
  audioVolume: number;
  startRecording: () => Promise<void>;
  stopRecording: () => Promise<Blob | null>;
  /** WAV of the audio captured so far, without stopping the recording. */
  snapshotRecording: () => Blob | null;
}

/** RMS below this is never treated as speech, whatever the noise floor is. */
const SPEECH_MIN_RMS = 0.008;
/** Speech must clear the measured room noise by this factor. */
const NOISE_MULTIPLIER = 2.5;
/** Pause length that ends a dictation on its own. */
const SILENCE_STOP_MS = 3000;
/** Audio kept before the first voiced frame, so onsets are not clipped. */
const PRE_ROLL_SEC = 0.25;
/** Audio kept after the last voiced frame, so word tails are not clipped. */
const TAIL_SEC = 0.35;
/** Live streaming block size: 0.6 s keeps the decoder ahead of real time, but a
 *  decode costs more the longer the take is, so the block grows with it — half
 *  as many pushes is half the work and the stream stops falling behind. */
function liveBlockSamples(elapsedSec: number): number {
  return (elapsedSec < 8 ? 0.6 : elapsedSec < 20 ? 1.2 : 2) * 16000;
}

interface VadState {
  started: boolean;
  startSample: number;
  lastVoiceSample: number;
  totalSamples: number;
  noiseFloor: number;
  lastVoiceAt: number;
}

function freshVad(): VadState {
  return {
    started: false,
    startSample: 0,
    lastVoiceSample: 0,
    totalSamples: 0,
    noiseFloor: 0.004,
    lastVoiceAt: 0
  };
}

/**
 * Front-end DSP before the engine: slow AGC + soft noise gate. The browser
 * already asks for noiseSuppression/autoGainControl, but devices may ignore
 * that (and the fallback constraints omit it), and quiet far-field mics hurt
 * small local models most. Gain is bounded so room hiss is not amplified.
 */
class LevelProcessor {
  private level = 0;
  private gate = 1;
  private noiseFloor = 0.004;

  constructor(private readonly enabled = true) {}

  process(input: Float32Array): Float32Array {
    if (!this.enabled) return input;

    let sum = 0;
    for (let i = 0; i < input.length; i += 4) sum += input[i] * input[i];
    const rms = Math.sqrt(sum / Math.max(1, Math.ceil(input.length / 4)));

    if (rms < this.noiseFloor * 2) {
      this.noiseFloor = this.noiseFloor * 0.995 + rms * 0.005;
    }

    // Soft gate: quiet frames fade to 0.25 instead of muting, so word tails stay
    const gateTarget = rms < Math.max(0.006, this.noiseFloor * 1.5) ? 0.25 : 1;
    this.gate += (gateTarget - this.gate) * 0.25;

    // AGC toward a comfortable level for the decoders (target RMS ~0.09)
    if (rms > this.noiseFloor * 2) {
      this.level = this.level === 0 ? rms : this.level * 0.97 + rms * 0.03;
    }
    const gain = this.level > 0.001 ? Math.min(3, Math.max(0.7, 0.09 / this.level)) : 1;
    const total = gain * this.gate;
    if (Math.abs(total - 1) < 0.01) return input;

    const out = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) {
      const v = input[i] * total;
      out[i] = v > 1 ? 1 : v < -1 ? -1 : v;
    }
    return out;
  }
}

/**
 * Microphone recorder producing 16kHz mono PCM WAV — the native format for
 * whisper.cpp and accepted by Groq/OpenAI APIs. Raw float samples are tapped
 * with a ScriptProcessorNode (auto resampled to the AudioContext rate) and
 * downmixed to mono at 16kHz on stop.
 *
 * A lightweight energy VAD runs on the same samples: it trims silence around
 * the utterance and ends the recording after a long pause.
 */
export function useAudioRecorder(options: AudioRecorderOptions = {}): UseAudioRecorderReturn {
  const [isRecording, setIsRecording] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0);

  const isRecordingRef = useRef(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const chunkRef = useRef<Float32Array[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const vadRef = useRef<VadState>(freshVad());
  const autoStopFiredRef = useRef(false);

  // Mirror of the callback reachable from the audio thread without re-binding it.
  const silenceHandlerRef = useRef<(() => void) | undefined>(options.onSilence);
  silenceHandlerRef.current = options.onSilence;

  const liveHandlerRef = useRef<((samples: Float32Array) => void) | undefined>(options.onLiveChunk);
  liveHandlerRef.current = options.onLiveChunk;
  const liveAccRef = useRef<Float32Array[]>([]);
  const liveAccLenRef = useRef<number>(0);
  const levelProcessorRef = useRef<LevelProcessor>(new LevelProcessor());

  const updateVolume = useCallback(() => {
    if (!analyserRef.current || !isRecordingRef.current) {
      setAudioVolume(0);
      return;
    }

    const dataArray = new Float32Array(analyserRef.current.fftSize);
    analyserRef.current.getFloatTimeDomainData(dataArray);

    let sumSquares = 0;
    for (let i = 0; i < dataArray.length; i++) {
      sumSquares += dataArray[i] * dataArray[i];
    }
    const rms = Math.sqrt(sumSquares / dataArray.length);

    // Strict noise gate: room silence/hiss is < 0.015; human voice starts > 0.025
    const NOISE_GATE = 0.016;
    const normalized = rms < NOISE_GATE ? 0 : Math.min(1, (rms - NOISE_GATE) * 4.5);
    setAudioVolume(normalized);

    animFrameRef.current = requestAnimationFrame(updateVolume);
  }, []);

  const startRecording = useCallback(async () => {
    try {
      // Query user's selected microphone from settings if configured
      let preferredDeviceId: string | undefined;
      let noiseProcessing = true;
      try {
        const s = await window.speakyAPI?.getSettings?.();
        if (s?.selectedMicId && s.selectedMicId !== 'default') {
          preferredDeviceId = s.selectedMicId;
        }
        noiseProcessing = s?.noiseProcessing !== false;
      } catch {}

      // Try high-quality constraints first; gracefully fallback to basic audio on older sound cards
      let stream: MediaStream;
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: noiseProcessing,
        noiseSuppression: noiseProcessing,
        autoGainControl: noiseProcessing
      };
      if (preferredDeviceId) {
        audioConstraints.deviceId = { exact: preferredDeviceId };
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
      } catch (errConstraints) {
        console.warn('[Audio] Advanced constraints failed on this audio device, falling back to standard audio:', errConstraints);
        stream = await navigator.mediaDevices.getUserMedia({
          audio: preferredDeviceId ? { deviceId: { exact: preferredDeviceId } } : true
        });
      }
      streamRef.current = stream;

      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioContextRef.current = audioCtx;

      const source = audioCtx.createMediaStreamSource(stream);
      sourceRef.current = source;

      // 85Hz High-pass filter removes sub-bass rumble, desk thumps, 50/60Hz AC hum.
      // 10Hz is the bypass: the filter stays in the graph but leaves audio intact.
      const highpass = audioCtx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = noiseProcessing ? 85 : 10;

      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;

      // PCM tap: collect raw mono float samples while recording
      const processor = audioCtx.createScriptProcessor(4096, 1, 1);
      processorRef.current = processor;
      chunkRef.current = [];
      liveAccRef.current = [];
      liveAccLenRef.current = 0;
      levelProcessorRef.current = new LevelProcessor(noiseProcessing);
      vadRef.current = freshVad();
      autoStopFiredRef.current = false;
      processor.onaudioprocess = (e) => {
        if (!isRecordingRef.current) return;
        const data = e.inputBuffer.getChannelData(0);
        // Normalize once: both the take and the live stream use the same audio
        const copy = levelProcessorRef.current.process(new Float32Array(data));
        chunkRef.current.push(copy);

        // Live streaming tap: 16 kHz blocks go out while the user is still speaking
        const onLiveChunk = liveHandlerRef.current;
        if (onLiveChunk) {
          liveAccRef.current.push(resampleLinear(copy, audioCtx.sampleRate, 16000));
          liveAccLenRef.current += Math.floor(copy.length * (16000 / audioCtx.sampleRate));
          // Elapsed time is already tracked by the VAD counter
          const target = liveBlockSamples(vadRef.current.totalSamples / audioCtx.sampleRate);
          if (liveAccLenRef.current >= target) {
            const block = concatChunks(liveAccRef.current);
            liveAccRef.current = [];
            liveAccLenRef.current = 0;
            onLiveChunk(block);
          }
        }

        const vad = vadRef.current;
        vad.totalSamples += data.length;

        // Decimated RMS: sampling every 8th frame is plenty for endpointing
        // and keeps the audio callback cheap.
        let sum = 0;
        let count = 0;
        for (let i = 0; i < data.length; i += 8) {
          sum += data[i] * data[i];
          count++;
        }
        const rms = Math.sqrt(sum / Math.max(1, count));
        const threshold = Math.max(SPEECH_MIN_RMS, vad.noiseFloor * NOISE_MULTIPLIER);

        if (rms > threshold) {
          if (!vad.started) {
            vad.started = true;
            vad.startSample = vad.totalSamples;
          }
          vad.lastVoiceSample = vad.totalSamples;
          vad.lastVoiceAt = Date.now();
        } else if (!vad.started) {
          // Track the room before the first word, so quiet mics still open the gate
          vad.noiseFloor = vad.noiseFloor * 0.98 + rms * 0.02;
        } else if (!autoStopFiredRef.current && vad.lastVoiceAt && Date.now() - vad.lastVoiceAt > SILENCE_STOP_MS) {
          autoStopFiredRef.current = true;
          silenceHandlerRef.current?.();
        }
      };

      source.connect(highpass);
      highpass.connect(analyser);
      highpass.connect(processor);
      // ScriptProcessor requires a destination connection to pump events;
      // use a zero-gain node so nothing is played back aloud.
      const silentGain = audioCtx.createGain();
      silentGain.gain.value = 0;
      processor.connect(silentGain);
      silentGain.connect(audioCtx.destination);

      isRecordingRef.current = true;
      setIsRecording(true);

      animFrameRef.current = requestAnimationFrame(updateVolume);
    } catch (err) {
      cleanupGraph();
      console.error('[Audio] Failed to access microphone:', err);
      throw err;
    }
  }, [updateVolume]);

  const cleanupGraph = () => {
    try { processorRef.current?.disconnect(); } catch {}
    try { sourceRef.current?.disconnect(); } catch {}
    processorRef.current = null;
    sourceRef.current = null;
    analyserRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  };

  const stopRecording = useCallback((): Promise<Blob | null> => {
    return new Promise((resolve) => {
      isRecordingRef.current = false;
      setIsRecording(false);
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
      setAudioVolume(0);

      const audioCtx = audioContextRef.current;
      const chunks = chunkRef.current;
      chunkRef.current = [];
      liveAccRef.current = [];
      liveAccLenRef.current = 0;

      // Small delay lets the last onaudioprocess buffer land in chunkRef
      setTimeout(() => {
        cleanupGraph();

        const finalChunks = chunks.length > 0 ? chunks : chunkRef.current;
        const totalLen = finalChunks.reduce((acc, c) => acc + c.length, 0);

        // Reject if genuinely empty (< ~150ms of audio)
        if (!audioCtx || totalLen < audioCtx.sampleRate * 0.15) {
          resolve(null);
          return;
        }

        const merged = concatChunks(finalChunks);

        // Nothing crossed the speech gate: the take is silence, and sending it
        // to a Whisper-family model only invites hallucinated text.
        const voiced = voicedRange(vadRef.current, merged.length, audioCtx.sampleRate);
        if (!voiced) {
          resolve(null);
          return;
        }

        try {
          const samples16k = resampleLinear(
            merged.subarray(voiced.start, voiced.end),
            audioCtx.sampleRate,
            16000
          );
          resolve(encodeWAV(samples16k, 16000));
        } catch (err) {
          console.error('[Audio] Failed to encode WAV:', err);
          resolve(null);
        }
      }, 120);
    });
  }, []);

  const snapshotRecording = useCallback((): Blob | null => {
    const audioCtx = audioContextRef.current;
    if (!audioCtx || !isRecordingRef.current || chunkRef.current.length === 0) return null;

    try {
      const merged = concatChunks(chunkRef.current);
      if (merged.length === 0) return null;
      const voiced = voicedRange(vadRef.current, merged.length, audioCtx.sampleRate);
      if (!voiced) return null;
      const samples16k = resampleLinear(
        merged.subarray(voiced.start, voiced.end),
        audioCtx.sampleRate,
        16000
      );
      return encodeWAV(samples16k, 16000);
    } catch {
      return null;
    }
  }, []);

  return {
    isRecording,
    audioVolume,
    startRecording,
    stopRecording,
    snapshotRecording
  };
}

function concatChunks(chunks: Float32Array[]): Float32Array {
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  return merged;
}

/** Sample window of the utterance (with pre-roll/tail), or null when no speech was heard. */
function voicedRange(
  vad: VadState,
  totalLen: number,
  sampleRate: number
): { start: number; end: number } | null {
  if (!vad.started) return null;
  const start = Math.max(0, vad.startSample - Math.round(sampleRate * PRE_ROLL_SEC));
  const end = Math.min(totalLen, vad.lastVoiceSample + Math.round(sampleRate * TAIL_SEC));
  if (end - start < sampleRate * 0.1) return null;
  return { start, end };
}

/** Simple linear-interpolation resampler, fine for speech (16kHz target). */
function resampleLinear(input: Float32Array, fromRate: number, toRate: number): Float32Array {
  if (fromRate === toRate) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[idx] || 0;
    const b = input[idx + 1] ?? a;
    out[i] = a + (b - a) * frac;
  }
  return out;
}
