import { spawn, ChildProcess } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import http from 'http';
import { Worker } from 'worker_threads';
import { TranscriptionResult } from './sttService';
import { storage } from './storage';
import { buildSttPrompt } from './hotwords';
import {
  getWhisperCliPath,
  getTranscribeDllDir,
  getTinyasrDllDir,
  getInstalledModelPath,
  getInstalledModelEngine,
  findCustomModel,
  resolveCustomModelFile
} from './modelManager';

/**
 * Local transcription orchestrator. Three bundled engines, no Python:
 *  - whisper.cpp   → spawns bundled whisper-cli.exe (one process per dictation)
 *  - transcribe.cpp → worker thread keeps transcribe.dll + model in RAM (fast warm runs)
 * Input: 16kHz mono PCM WAV (produced by the renderer recorder).
 */

const RUN_TIMEOUT_MS = 120000;

export async function checkLocalWhisperAvailable(): Promise<{ available: boolean; error?: string }> {
  if (!getInstalledModelPath()) {
    return { available: false, error: 'Локальная модель не скачана (Настройки → Модели)' };
  }
  return { available: true };
}

/* ── Engine resolution ────────────────────────────────────────────── */

function resolveModel(
  modelId?: string
): { file: string; engine: 'whisper.cpp' | 'transcribe.cpp' | 'tinyasr' } | undefined {
  const custom = modelId ? findCustomModel(modelId) : undefined;
  if (custom) {
    const file = resolveCustomModelFile(custom);
    if (file) {
      // Single engine: both gguf and ggml (.bin) run on transcribe.cpp
      return { file, engine: 'transcribe.cpp' };
    }
  }
  const installed = getInstalledModelPath(modelId);
  if (installed) {
    const engine = getInstalledModelEngine(modelId) || 'transcribe.cpp';
    return { file: installed, engine };
  }
  return undefined;
}

/* ── koffi engines (worker threads) ────────────────────────────────── */

interface PendingRequest {
  resolve: (value: any) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
}

interface EngineClient {
  run(modelFile: string, samples: Float32Array, language: string, beam?: number): Promise<any>;
  stop(): void;
  isBusy(): boolean;
  /** Fire-and-forget message (live sessions bypass the run lock) */
  post(msg: any): Promise<void>;
  /** Worker messages not tied to a run (live session results) */
  subscribe(cb: (msg: any) => void): void;
}

/**
 * One native engine: its dll + worker thread, with the model kept in RAM.
 * Both engines speak the same small protocol (open → run → result), so the
 * payloads are supersets and each worker reads only its own keys.
 */
function createEngineClient(opts: {
  name: string;
  dllDir: () => string;
  dllFile: string;
  /** env override for the worker entry (e2e tests) */
  workerEnv: string;
  workerFile: string;
}): EngineClient {
  let worker: Worker | null = null;
  let pending: PendingRequest | null = null;
  let seq = 0;
  const subscribers = new Set<(msg: any) => void>();

  // Watchdog: a worker that stops answering pings while idle is dead (a crashed
  // DLL call inside the thread) — terminate it so the next run starts a fresh one.
  const PING_INTERVAL_MS = 5000;
  const PING_GRACE_MS = 8000;
  let heartbeat: NodeJS.Timeout | null = null;
  let pingSentAt = 0;
  let missedPings = 0;

  function stopHeartbeat(): void {
    if (heartbeat) {
      clearInterval(heartbeat);
      heartbeat = null;
    }
    pingSentAt = 0;
    missedPings = 0;
  }

  function startHeartbeat(w: Worker): void {
    stopHeartbeat();
    heartbeat = setInterval(() => {
      if (worker !== w) {
        stopHeartbeat();
        return;
      }
      // A run owns the thread for its whole duration — pings only guard idle
      if (pending) {
        pingSentAt = 0;
        missedPings = 0;
        return;
      }
      if (pingSentAt === 0) {
        pingSentAt = Date.now();
        try { w.postMessage({ type: 'ping' }); } catch {}
        return;
      }
      if (Date.now() - pingSentAt < PING_GRACE_MS) return;
      pingSentAt = 0;
      missedPings++;
      if (missedPings >= 2) {
        console.warn(`[Engine:${opts.name}] воркер не отвечает — перезапуск`);
        stop();
      }
    }, PING_INTERVAL_MS);
    (heartbeat as any).unref?.();
  }

  function getWorker(): Promise<Worker> {
    if (worker) return Promise.resolve(worker);
    const dllDir = opts.dllDir();
    if (!fs.existsSync(path.join(dllDir, opts.dllFile))) {
      return Promise.reject(new Error(`${opts.dllFile} не найден в комплекте приложения`));
    }
    return new Promise((resolve, reject) => {
      // Bundled main.js lives in dist-electron/ while the worker entry is emitted
      // to dist-electron/services/ — try both layouts. Worker threads cannot load
      // scripts from inside app.asar, so remap to the unpacked copy on disk.
      const override = process.env[opts.workerEnv];
      const candidates = override
        ? [override]
        : [path.join(__dirname, 'services', opts.workerFile), path.join(__dirname, opts.workerFile)];
      const workerPath = candidates
        .map((p) => p.replace('app.asar', 'app.asar.unpacked'))
        .find((p) => fs.existsSync(p));
      if (!workerPath) {
        reject(new Error(`${opts.workerFile} не найден (${candidates.join('; ')})`));
        return;
      }
      const w = new Worker(workerPath, { workerData: { dllDir } });
      let settled = false;
      const fail = (err: Error) => {
        if (!settled) { settled = true; reject(err); return; }
        if (!pending) return;
        clearTimeout(pending.timer);
        const p = pending;
        pending = null;
        p.reject(err);
      };
      w.on('message', (msg: any) => {
        if (msg.type === 'hello' || msg.type === 'ready') {
          if (!settled) { settled = true; resolve(w); }
          startHeartbeat(w);
        } else if (msg.type === 'pong') {
          pingSentAt = 0;
          missedPings = 0;
        } else if (msg.type === 'error') {
          fail(new Error(msg.message));
        } else if (msg.type === 'result' || msg.type === 'closed') {
          if (!pending) return;
          clearTimeout(pending.timer);
          const p = pending;
          pending = null;
          p.resolve(msg.type === 'result' ? msg : { text: '', detectedLanguage: '', backend: '' });
        }
      });
      w.on('error', (err) => {
        if (worker === w) worker = null;
        fail(err);
      });
      w.on('exit', () => {
        if (worker === w) worker = null;
        fail(new Error(`Движок ${opts.name} остановлен`));
      });
      for (const cb of subscribers) w.on('message', cb);
      worker = w;
    });
  }

  function subscribe(cb: (msg: any) => void): void {
    if (subscribers.has(cb)) return;
    subscribers.add(cb);
    worker?.on('message', cb);
  }

  async function post(msg: any): Promise<void> {
    const w = await getWorker();
    w.postMessage(msg);
  }

  function stop(): void {
    stopHeartbeat();
    if (!worker) return;
    const w = worker;
    worker = null;
    w.postMessage({ type: 'close' });
    setTimeout(() => { try { w.terminate(); } catch {} }, 2000).unref?.();
  }

  async function run(modelFile: string, samples: Float32Array, language: string, beam?: number): Promise<any> {
    const w = await getWorker();
    return new Promise<any>((resolve, reject) => {
      if (pending) { // runs are serialized by withEngineLock; keep the last one honest
        clearTimeout(pending.timer);
        pending.reject(new Error('Прервано новым запросом'));
      }
      const timer = setTimeout(() => {
        pending = null;
        // A hung run would block the worker forever — drop it; the next run reloads
        stop();
        reject(new Error(`Таймаут распознавания ${opts.name}`));
      }, RUN_TIMEOUT_MS);
      pending = { resolve, reject, timer };
      w.postMessage({ type: 'open', modelPath: modelFile, language });
      w.postMessage({ type: 'run', modelPath: modelFile, samples, language, beam, seq: ++seq });
    });
  }

  return { run, stop, isBusy: () => pending !== null, post, subscribe };
}

const transcribeCpp = createEngineClient({
  name: 'transcribe.cpp',
  dllDir: getTranscribeDllDir,
  dllFile: 'transcribe.dll',
  workerEnv: 'SPEAKY_TRANSCRIBE_WORKER',
  workerFile: 'transcribeWorker.js'
});

const tinyasr = createEngineClient({
  name: 'tinyasr',
  dllDir: getTinyasrDllDir,
  dllFile: 'tinyasr.dll',
  workerEnv: 'SPEAKY_TINYASR_WORKER',
  workerFile: 'tinyasrWorker.js'
});

/** Free both engines (idle timeout / app quit) */
function stopEngineWorkers(): void {
  cancelEngineIdleUnload();
  transcribeCpp.stop();
  tinyasr.stop();
}

/* ── Idle unload of the transcribe.cpp model ───────────────────────── */

let engineIdleTimer: NodeJS.Timeout | null = null;

function cancelEngineIdleUnload(): void {
  if (engineIdleTimer) { clearTimeout(engineIdleTimer); engineIdleTimer = null; }
}

/** Same policy as whisper-server: unload the model after keepWarm idle minutes.
 *  0 = always cold (unload right after the dictation). */
function armEngineIdleUnload(): void {
  cancelEngineIdleUnload();
  const minutes = keepWarmMinutes();
  if (minutes <= 0) {
    stopEngineWorkers();
    return;
  }
  engineIdleTimer = setTimeout(() => {
    engineIdleTimer = null;
    if (transcribeCpp.isBusy() || tinyasr.isBusy()) return; // a run is in flight
    stopEngineWorkers();
  }, minutes * 60000);
  (engineIdleTimer as any).unref?.();
}

/** Serialize engine ops: one open/run at a time (0.x library limitation anyway) */
let engineChain: Promise<unknown> = Promise.resolve();
function withEngineLock<T>(fn: () => Promise<T>): Promise<T> {
  const run = engineChain.then(fn, fn);
  engineChain = run.catch(() => {});
  return run;
}

async function transcribeWithEngine(
  client: EngineClient,
  modelFile: string,
  samples: Float32Array,
  language: string,
  beam?: number
): Promise<{ text: string; backend: string }> {
  return withEngineLock(async () => {
    const result = await client.run(modelFile, samples, language, beam);
    // Model stays in RAM for follow-up dictations; unloaded after idle timeout
    armEngineIdleUnload();
    return { text: String(result.text || ''), backend: String(result.backend || '') };
  });
}

/* ── WAV decoding (shared by both engines) ─────────────────────────── */

function decodeWavToMono16k(
  buffer: Buffer
): { samples: Float32Array; sampleRate: number; channels: number; bits: number } | undefined {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF') return undefined;
  let pos = 12, fmt: any = null, data: Buffer | undefined;
  while (pos < buffer.length - 8) {
    const id = buffer.toString('ascii', pos, pos + 4);
    const sz = buffer.readUInt32LE(pos + 4);
    if (id === 'fmt ') {
      fmt = {
        format: buffer.readUInt16LE(pos + 8),
        ch: buffer.readUInt16LE(pos + 10),
        rate: buffer.readUInt32LE(pos + 12),
        bits: buffer.readUInt16LE(pos + 22)
      };
    } else if (id === 'data') {
      data = buffer.subarray(pos + 8, pos + 8 + sz);
      break;
    }
    pos += 8 + sz + (sz & 1);
  }
  if (!fmt || !data || fmt.bits !== 16) return undefined;

  let samples = new Float32Array(Math.floor(data.length / 2));
  for (let i = 0; i < samples.length; i++) samples[i] = data.readInt16LE(i * 2) / 32768;
  if (fmt.ch > 1) {
    const mono = new Float32Array(Math.floor(samples.length / fmt.ch));
    for (let i = 0; i < mono.length; i++) {
      let acc = 0;
      for (let c = 0; c < fmt.ch; c++) acc += samples[i * fmt.ch + c];
      mono[i] = acc / fmt.ch;
    }
    samples = mono;
  }
  return { samples, sampleRate: fmt.rate, channels: fmt.ch, bits: fmt.bits };
}

/** Simple linear resampler to 16kHz (sufficient for speech, no deps) */
function resampleLinear(samples: Float32Array, fromRate: number): Float32Array {
  if (fromRate === 16000) return samples;
  const ratio = 16000 / fromRate;
  const outLen = Math.floor(samples.length * ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const src = i / ratio;
    const i0 = Math.floor(src);
    const i1 = Math.min(i0 + 1, samples.length - 1);
    const frac = src - i0;
    out[i] = samples[i0] * (1 - frac) + samples[i1] * frac;
  }
  return out;
}

/* ── whisper.cpp ─────────────────────────────────────────────────── */

const WHISPER_SERVER_PORT = 18422;

interface WhisperServerState {
  proc: ChildProcess;
  modelPath: string;
  ready: boolean;
  idleTimer: NodeJS.Timeout | null;
}

let whisperServer: WhisperServerState | null = null;
let serverStarting: Promise<boolean> | null = null;

/** Idle timeout from settings: whisperKeepWarmMinutes (0 = always cold) */
function keepWarmMinutes(): number {
  const v = storage.getSettings().whisperKeepWarmMinutes;
  return typeof v === 'number' ? v : 15;
}

function stopWhisperServer(): void {
  if (whisperServer) {
    const s = whisperServer;
    whisperServer = null;
    if (s.idleTimer) clearTimeout(s.idleTimer);
    try { s.proc.kill(); } catch {}
  }
  serverStarting = null;
}

function armIdleUnload(): void {
  if (!whisperServer) return;
  if (whisperServer.idleTimer) clearTimeout(whisperServer.idleTimer);
  const minutes = keepWarmMinutes();
  if (minutes <= 0) return;
  whisperServer.idleTimer = setTimeout(stopWhisperServer, minutes * 60000);
  // Do not keep the event loop alive just for the unload timer
  (whisperServer.idleTimer as any).unref?.();
}

function serverHttpCheck(timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port: WHISPER_SERVER_PORT, path: '/', timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

/**
 * Ensure whisper-server is running with the given model.
 * Starts on first dictation (not at app launch), unloads after idle.
 */
async function ensureWhisperServer(modelPath: string): Promise<boolean> {
  // Running with the right model?
  if (whisperServer?.ready && whisperServer.modelPath === modelPath) {
    armIdleUnload();
    return true;
  }
  // Different model (or dead process) — restart
  stopWhisperServer();

  if (!serverStarting) {
    serverStarting = (async () => {
      const serverPath = getWhisperServerPath();
      if (!fs.existsSync(serverPath)) return false;
      const threads = Math.max(2, Math.floor(os.cpus().length / 2));
      const args = ['-m', modelPath, '--host', '127.0.0.1', '--port', String(WHISPER_SERVER_PORT), '-t', String(threads), '-l', 'auto'];
      const proc = spawn(serverPath, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore'] });
      proc.on('exit', () => { if (whisperServer?.proc === proc) { whisperServer = null; } });
      // Wait up to 30s for HTTP readiness
      for (let i = 0; i < 60; i++) {
        if (proc.pid === undefined) return false;
        if (await serverHttpCheck()) {
          whisperServer = { proc, modelPath, ready: true, idleTimer: null };
          armIdleUnload();
          return true;
        }
        await new Promise((r) => setTimeout(r, 500));
      }
      try { proc.kill(); } catch {}
      return false;
    })().finally(() => { serverStarting = null; });
  }
  return serverStarting;
}

/** Multipart POST of a wav file to whisper-server /inference */
function postWavToServer(wavPath: string, language: string, prompt?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const boundary = '----SpeakyBoundary' + Date.now();
    const chunks: Buffer[] = [];
    // IMPORTANT: whisper-server's multipart parser (v1.9.x) corrupts fields that
    // come AFTER the file part — the language field must be sent BEFORE the file,
    // otherwise it is dropped and the server silently falls back to English.
    if (language) {
      chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="language"\r\n\r\n${language}\r\n`));
    }
    if (prompt) {
      chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="prompt"\r\n\r\n${prompt}\r\n`));
    }
    chunks.push(Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="audio.wav"\r\nContent-Type: audio/wav\r\n\r\n`));
    chunks.push(fs.readFileSync(wavPath));
    chunks.push(Buffer.from(`\r\n--${boundary}--\r\n`));
    const body = Buffer.concat(chunks);
    const req = http.request({
      host: '127.0.0.1', port: WHISPER_SERVER_PORT, path: '/inference', method: 'POST',
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Content-Length': body.length },
      timeout: RUN_TIMEOUT_MS
    }, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (res.statusCode && res.statusCode >= 400) reject(new Error(json.error || `HTTP ${res.statusCode}`));
          else resolve(String(json.text || ''));
        } catch { reject(new Error('Некорректный ответ whisper-server')); }
      });
    });
    req.on('error', (err) => reject(new Error(`whisper-server недоступен: ${err.message}`)));
    req.on('timeout', () => { req.destroy(); reject(new Error('Таймаут запроса к whisper-server')); });
    req.write(body);
    req.end();
  });
}

async function transcribeWithWhisperCpp(
  modelPath: string,
  tempPath: string,
  language: string,
  prompt?: string
): Promise<string> {
  const warm = keepWarmMinutes() > 0;
  if (warm) {
    // Persistent server path (model stays in RAM)
    const ok = await ensureWhisperServer(modelPath);
    if (ok) {
      try {
        const text = await postWavToServer(tempPath, language, prompt);
        armIdleUnload();
        return text;
      } catch {
        // Server broke mid-flight — fall through to one-shot CLI
        stopWhisperServer();
      }
    }
  }

  // One-shot CLI fallback (also the path for keepWarm=0)
  const cliPath = getWhisperCliPath();
  const args = ['-m', modelPath, '-f', tempPath, '-nt', '-np'];
  const threads = Math.max(2, Math.floor(os.cpus().length / 2));
  args.push('-t', String(threads));
  // Always pass -l: whisper-cli also defaults to English without it
  args.push('-l', language || 'auto');
  // Dictionary terms as initial prompt: whisper-cli takes only the long form
  if (prompt) args.push('--prompt', prompt);

  return new Promise<string>((resolve, reject) => {
    const proc = spawn(cliPath, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      try { proc.kill(); } catch {}
      reject(new Error('Таймаут локального распознавания (120с)'));
    }, RUN_TIMEOUT_MS);

    proc.stdout?.on('data', (d) => { stdout += d.toString(); });
    proc.stderr?.on('data', (d) => { stderr += d.toString(); });
    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`Не удалось запустить whisper-cli: ${err.message}`));
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(stdout);
      else {
        const tail = stderr.split('\n').filter(Boolean).slice(-3).join(' | ');
        reject(new Error(`whisper-cli завершился с кодом ${code}${tail ? ': ' + tail : ''}`));
      }
    });
  });
}

/* ── Public API ───────────────────────────────────────────────────── */

export async function transcribeAudioLocal(
  audioBuffer: Buffer,
  mimeType = 'audio/wav',
  language = 'ru',
  modelId?: string,
  /** tinyasr beam width: 4 (default, best quality) or 1 (greedy, live preview) */
  beam?: number
): Promise<TranscriptionResult> {
  const startTime = Date.now();

  const resolved = resolveModel(modelId);
  if (!resolved) {
    throw new Error('Локальная модель не скачана. Скачайте её в Настройки → Модели.');
  }
  const { file: modelFile, engine } = resolved;

  let text: string;
  // Decoded once: the in-process engines need PCM, and the duration comes from it
  const wav = decodeWavToMono16k(audioBuffer);
  const durationSeconds = wav && wav.sampleRate ? wav.samples.length / wav.sampleRate : 0;
  if (engine === 'transcribe.cpp' || engine === 'tinyasr') {
    // In-process engines: decode WAV → Float32 PCM ourselves
    if (!wav) throw new Error('Ожидается WAV PCM16 от рекордера');
    const pcm = resampleLinear(wav.samples, wav.sampleRate);
    const r = await transcribeWithEngine(
      engine === 'tinyasr' ? tinyasr : transcribeCpp,
      modelFile,
      pcm,
      language,
      beam
    );
    text = r.text;
  } else {
    if (!fs.existsSync(getWhisperCliPath())) {
      throw new Error('whisper-cli не найден в комплекте приложения');
    }
    // whisper.cpp needs the wav on disk
    const tempPath = path.join(
      os.tmpdir(),
      `speaky_local_${Date.now()}_${Math.random().toString(36).slice(2)}.wav`
    );
    try {
      await fs.promises.writeFile(tempPath, audioBuffer);
      text = await transcribeWithWhisperCpp(modelFile, tempPath, language, buildSttPrompt(language));
    } finally {
      fs.promises.unlink(tempPath).catch(() => {});
    }
  }

  const latencyMs = Date.now() - startTime;
  const cleaned = text
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return { text: cleaned, durationSeconds, latencyMs };
}

/* ── Live streaming (tinyasr sessions) ─────────────────────────────── */

let liveWaiter: { resolve: (msg: any) => void; timer: NodeJS.Timeout } | null = null;
let liveSeq = 0;

// Session answers arrive outside the run protocol; hand them to the caller
// that is waiting for one (only one live call is outstanding at a time).
tinyasr.subscribe((msg: any) => {
  const wait = liveWaiter;
  if (!wait) return;
  if (msg.type !== 'sessionText' && msg.type !== 'sessionReady' && msg.type !== 'sessionStopped' && msg.type !== 'error') return;
  liveWaiter = null;
  clearTimeout(wait.timer);
  wait.resolve(msg);
});

function liveRequest(msg: any, timeoutMs = 20000): Promise<any> {
  return new Promise((resolve) => {
    if (liveWaiter) {
      const prev = liveWaiter;
      liveWaiter = null;
      clearTimeout(prev.timer);
      prev.resolve({ type: 'cancelled' });
    }
    const timer = setTimeout(() => { liveWaiter = null; resolve({ type: 'timeout' }); }, timeoutMs);
    liveWaiter = { resolve, timer };
    tinyasr.post({ ...msg, seq: ++liveSeq }).catch(() => {
      if (liveWaiter) { clearTimeout(liveWaiter.timer); liveWaiter = null; }
      resolve({ type: 'error' });
    });
  });
}

/** Live streaming needs the tinyasr engine (the bundled model supports it) */
export function isLiveStreamingSupported(modelId?: string): boolean {
  return resolveModel(modelId)?.engine === 'tinyasr';
}

export interface LiveStreamUpdate {
  committed: string;
  partial: string;
}

/** Open a tinyasr live session; audio is pushed as it is captured */
export async function startLiveStream(modelId: string | undefined, language: string): Promise<boolean> {
  const resolved = resolveModel(modelId);
  if (!resolved || resolved.engine !== 'tinyasr') return false;
  const res = await liveRequest({ type: 'sessionStart', modelPath: resolved.file, language });
  return res.type === 'sessionReady';
}

/** Push one block of 16 kHz mono PCM; returns the text decoded so far */
export async function pushLiveAudio(samples: Float32Array): Promise<LiveStreamUpdate> {
  if (!samples || samples.length === 0) return { committed: '', partial: '' };
  const res = await liveRequest({ type: 'sessionPush', samples });
  if (res.type !== 'sessionText') return { committed: '', partial: '' };
  return { committed: String(res.committed || ''), partial: String(res.partial || '') };
}

/** Free the live session (preview only — the final pass re-decodes the take) */
export function stopLiveStream(): void {
  tinyasr.post({ type: 'sessionStop', seq: ++liveSeq }).catch(() => {});
}

/** Free the transcribe.cpp worker (called on app quit) */
export function shutdownLocalWhisper(): void {
  stopEngineWorkers();
}
