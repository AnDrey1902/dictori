import React, { useState, useEffect, useRef } from 'react';
import { Mic, Settings, Sparkles, Check, AlertCircle, Loader2, X, Languages } from 'lucide-react';
import { Waveform } from './Waveform';
import { CapsuleBorder } from './CapsuleBorder';
import { useAudioRecorder } from '../../hooks/useAudioRecorder';
import { ActiveContext, HudState, UILanguage, DictationMode } from '../../types';
import { soundEffects } from '../../utils/soundEffects';
import { getTranslations } from '../../utils/i18n';

export const FloatingHud: React.FC = () => {
  const [hudState, setHudState] = useState<HudState>('idle');
  const [isVisible, setIsVisible] = useState<boolean>(() => typeof window !== 'undefined' && !window.speakyAPI);
  const [context, setContext] = useState<ActiveContext>({
    processName: '',
    windowTitle: '',
    category: 'general',
    categoryLabel: 'Готов'
  });
  const [latency, setLatency] = useState<number | null>(null);
  const [textSnippet, setTextSnippet] = useState<string>('');
  /** Where the take was processed: 'local', 'groq', 'openai', 'local-fallback' */
  const [providerUsed, setProviderUsed] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [recordDuration, setRecordDuration] = useState<number>(0);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [mockVoicing, setMockVoicing] = useState<boolean>(false);
  const [selectionInfo, setSelectionInfo] = useState<{ hasSelection: boolean; snippet: string }>({ hasSelection: false, snippet: '' });
  const [isRewriteResult, setIsRewriteResult] = useState<boolean>(false);
  const [currentLanguage, setCurrentLanguage] = useState<'ru' | 'uk' | 'en' | 'auto'>('ru');
  const [uiLanguage, setUiLanguage] = useState<UILanguage>('auto');
  const [appMode, setAppMode] = useState<'toggle' | 'ptt'>('toggle');
  const [savedMacroInfo, setSavedMacroInfo] = useState<{ trigger: string; replacement: string } | null>(null);
  const [dictationMode, setDictationMode] = useState<DictationMode>('dictation');
  // Mirror of dictationMode reachable from []-deps listeners (stale-closure guard):
  // hotkey handlers must always see the mode the current recording was started with.
  const dictationModeRef = useRef<DictationMode>('dictation');

  useEffect(() => {
    dictationModeRef.current = dictationMode;
  }, [dictationMode]);

  const applyDictationMode = (mode: DictationMode) => {
    dictationModeRef.current = mode;
    setDictationMode(mode);
  };

  const t = getTranslations(uiLanguage);

  // VAD auto-stop arrives from the recorder's audio callback, so it is routed
  // through a ref to the latest stop handler.
  const silenceStopRef = useRef<() => void>(() => {});
  const beginLiveRef = useRef<() => void>(() => {});
  const endLiveRef = useRef<() => void>(() => {});
  const liveChunkHandlerRef = useRef<((samples: Float32Array) => void) | null>(null);
  const { isRecording, audioVolume, startRecording, stopRecording, snapshotRecording } = useAudioRecorder({
    onSilence: () => silenceStopRef.current(),
    onLiveChunk: (samples) => liveChunkHandlerRef.current?.(samples)
  });
  const timerRef = useRef<any>(null);
  const dismissTimerRef = useRef<any>(null);
  const animTimerRef = useRef<any>(null);
  const hoverRef = useRef<boolean>(false);

  const isRecordingRef = useRef<boolean>(false);
  const isTransitioningRef = useRef<boolean>(false);
  const recordStartTimeRef = useRef<number>(0);
  const hudStateRef = useRef<HudState>('idle');

  useEffect(() => {
    hudStateRef.current = hudState;
  }, [hudState]);

  const handleToggleRecordingRef = useRef<() => void>(() => {});
  const stopRecordingActionRef = useRef<() => void>(() => {});

  const cancelDismiss = () => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    if (animTimerRef.current) {
      clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
  };

  const scheduleDismiss = (delayMs = 1400) => {
    // In browser preview, never auto-dismiss so the UI can be freely inspected
    if (typeof window !== 'undefined' && !window.speakyAPI) {
      return;
    }

    cancelDismiss();
    dismissTimerRef.current = setTimeout(() => {
      if (hoverRef.current) {
        return;
      }
      setIsVisible(false);
      animTimerRef.current = setTimeout(() => {
        window.speakyAPI?.hideHud?.();
        setHudState('idle');
        setTextSnippet('');
        setErrorMessage('');
        setLatency(null);
        setSelectionInfo({ hasSelection: false, snippet: '' });
        setIsRewriteResult(false);
        setSavedMacroInfo(null);
        setDictationMode('dictation');
      }, 380);
    }, delayMs);
  };

  const startRecordingAction = async () => {
    if (isRecordingRef.current || isTransitioningRef.current || hudState === 'processing') {
      return;
    }

    cancelDismiss();
    setIsVisible(true);
    isTransitioningRef.current = true;
    recordStartTimeRef.current = Date.now();

    try {
      setHudState('recording');
      soundEffects.playStart();
      // Open the live session first: the model loads while the mic warms up
      beginLiveRef.current();
      await startRecording();
      isRecordingRef.current = true;
    } catch (err: any) {
      endLiveRef.current();
      console.error('[HUD] Error starting recording:', err);
      isRecordingRef.current = false;
      setHudState('error');
      setErrorMessage(err?.message || t.hudMicError);
      window.speakyAPI?.notifyRecordingStopped?.();
      scheduleDismiss(2500);
    } finally {
      isTransitioningRef.current = false;
    }
  };

  const stopRecordingAction = async () => {
    if (!isRecordingRef.current && hudState !== 'recording') {
      return;
    }

    if (isTransitioningRef.current) return;
    isTransitioningRef.current = true;

    setHudState('processing');
    soundEffects.playStop();

    try {
      isRecordingRef.current = false;
      endLiveRef.current();
      const audioBlob = await stopRecording();

      if (!audioBlob || audioBlob.size < 800) {
        window.speakyAPI?.liveDiscard?.();
        setHudState('idle');
        scheduleDismiss(600);
        window.speakyAPI?.notifyRecordingStopped?.();
        return;
      }

      const arrayBuffer = await audioBlob.arrayBuffer();

      if (window.speakyAPI) {
        const result = await window.speakyAPI.transcribeAudio(arrayBuffer, audioBlob.type, dictationModeRef.current);

        if (result.success && result.text) {
          soundEffects.playSuccess();
          setHudState('success');
          setTextSnippet(result.text);
          setProviderUsed(String(result.providerUsed || ''));
          setLatency(result.latencyMs);
          const macro = result.macroSaved || result.macroCreated;
          if (macro) {
            setSavedMacroInfo(macro);
          } else {
            setSavedMacroInfo(null);
          }

          scheduleDismiss(1600);
        } else {
          soundEffects.playError();
          setHudState('error');
          const cleanErr = (result.error || t.hudRecognizeError).replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '');
          setErrorMessage(cleanErr);
          scheduleDismiss(2500);
        }
      } else {
        setHudState('success');
        setTextSnippet(t.hudDemoMode);
        scheduleDismiss(1200);
      }
    } catch (err: any) {
      console.error('[HUD] Error stopping recording:', err);
      soundEffects.playError();
      setHudState('error');
      const cleanErr = (err?.message || t.hudProcessError).replace(/^Error invoking remote method '[^']+':\s*(Error:\s*)?/, '');
      setErrorMessage(cleanErr);
      scheduleDismiss(2500);
    } finally {
      isTransitioningRef.current = false;
      window.speakyAPI?.notifyRecordingStopped?.();
    }
  };

  const handleCancelRecording = (e?: React.MouseEvent) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    cancelDismiss();

    if (isRecordingRef.current) {
      isRecordingRef.current = false;
      endLiveRef.current();
      window.speakyAPI?.liveDiscard?.(); // take the streamed words back out
      stopRecording(); // stop and discard audio
    }
    soundEffects.playStop();
    setHudState('idle');
    if (typeof window !== 'undefined' && window.speakyAPI) {
      setIsVisible(false);
      setTimeout(() => {
        window.speakyAPI?.notifyRecordingStopped?.();
        window.speakyAPI?.hideHud?.();
      }, 180);
    }
  };

  const handleConfirmRecording = (e?: React.MouseEvent) => {
    e?.stopPropagation?.();
    if (isRecordingRef.current || hudState === 'recording') {
      stopRecordingAction();
    } else if (hudState === 'success' || hudState === 'error') {
      // Result is shown: clicking checkmark smoothly dismisses HUD
      cancelDismiss();
      setIsVisible(false);
      setTimeout(() => {
        window.speakyAPI?.notifyRecordingStopped?.();
        window.speakyAPI?.hideHud?.();
        setHudState('idle');
        setTextSnippet('');
        setErrorMessage('');
        setLatency(null);
      }, 180);
    } else if (hudState === 'idle') {
      startRecordingAction();
    }
  };

  const handleCapsuleClick = () => {
    if (hudState === 'success' || hudState === 'error') {
      cancelDismiss();
      setIsVisible(false);
      setTimeout(() => {
        window.speakyAPI?.notifyRecordingStopped?.();
        window.speakyAPI?.hideHud?.();
        setHudState('idle');
        setTextSnippet('');
        setErrorMessage('');
        setLatency(null);
      }, 180);
    }
  };

  const handleToggleRecording = () => {
    if (hudState === 'recording' || isRecordingRef.current) {
      stopRecordingAction();
    } else if (hudState === 'success' || hudState === 'error') {
      cancelDismiss();
      startRecordingAction();
    } else {
      startRecordingAction();
    }
  };

  handleToggleRecordingRef.current = handleToggleRecording;
  stopRecordingActionRef.current = stopRecordingAction;
  silenceStopRef.current = stopRecordingAction;

  // Live preview while recording: every ~1.4s decode the audio captured so far
  // with the local engine and show it in the capsule. Preview only — the final
  // pass after stop stays the single source of truth.
  const [partialText, setPartialText] = useState('');
  const partialInFlightRef = useRef(false);

  // Live streaming (tinyasr): one session per take, text arrives while speaking.
  // When it is unavailable the snapshot preview below stays in charge.
  const [livePreviewActive, setLivePreviewActive] = useState(false);
  const liveModeRef = useRef<'off' | 'pending' | 'on'>('off');
  const liveChunksRef = useRef<ArrayBuffer[]>([]);
  const liveBusyRef = useRef(false);

  const liveOff = () => liveModeRef.current === 'off';

  const drainLive = async () => {
    if (liveBusyRef.current) return;
    liveBusyRef.current = true;
    try {
      while (liveChunksRef.current.length > 0 && !liveOff()) {
        // One push per round: whatever queued up while the engine was decoding is
        // merged into a single block instead of a run of small, O(n²)-ish pushes.
        const queued = liveChunksRef.current.splice(0, liveChunksRef.current.length);
        const totalSamples = queued.reduce((n, b) => n + (b.byteLength >> 2), 0);
        const merged = new Float32Array(totalSamples);
        let offset = 0;
        for (const buf of queued) {
          const view = new Float32Array(buf);
          merged.set(view, offset);
          offset += view.length;
        }
        const res = await window.speakyAPI?.livePush?.(merged.buffer as ArrayBuffer);
        if (liveOff()) break;
        if (res?.stopped) {
          // Streamed words reached the cap or the caret was lost: the rest is the
          // final pass's job, so the engine is freed now instead of decoding on.
          liveModeRef.current = 'off';
          liveChunksRef.current = [];
          setLivePreviewActive(false);
          void window.speakyAPI?.liveStop?.();
          break;
        }
        if (!isRecordingRef.current) continue;
        if (res?.typed) {
          // Words are already at the caret; the badge stays empty
          setPartialText('');
        } else {
          const text = [res?.committed, res?.partial].filter(Boolean).join(' ');
          if (text) setPartialText(text);
        }
      }
    } catch {
      // Preview is best-effort: a failed push must never disturb dictation.
    } finally {
      liveBusyRef.current = false;
    }
  };

  liveChunkHandlerRef.current = (samples: Float32Array) => {
    if (liveModeRef.current === 'off') return;
    const pcm = samples.buffer.slice(
      samples.byteOffset,
      samples.byteOffset + samples.byteLength
    ) as ArrayBuffer;
    liveChunksRef.current.push(pcm);
    // A stalled engine must not grow memory without bound: keep the newest ~60 s of
    // audio. A dropped block only shortens the live preview — the final pass
    // re-decodes the whole take, so the text itself is not lost.
    let bytes = 0;
    for (const b of liveChunksRef.current) bytes += b.byteLength;
    while (liveChunksRef.current.length > 1 && bytes > 60 * 64000) {
      bytes -= liveChunksRef.current.shift()!.byteLength;
    }
    void drainLive();
  };

  beginLiveRef.current = () => {
    if (!window.speakyAPI?.liveStart || !window.speakyAPI?.livePush) return;
    liveModeRef.current = 'pending';
    liveChunksRef.current = [];
    void window.speakyAPI
      .liveStart()
      .then((res: { ok: boolean }) => {
        if (liveModeRef.current !== 'pending') return;
        if (!res?.ok) {
          liveModeRef.current = 'off';
          liveChunksRef.current = [];
          return;
        }
        liveModeRef.current = 'on';
        setLivePreviewActive(true);
        void drainLive();
      })
      .catch(() => {
        liveModeRef.current = 'off';
        liveChunksRef.current = [];
      });
  };

  endLiveRef.current = () => {
    if (liveModeRef.current === 'off') return;
    liveModeRef.current = 'off';
    liveChunksRef.current = [];
    setLivePreviewActive(false);
    void window.speakyAPI?.liveStop?.();
  };

  useEffect(() => {
    if (!isRecording || livePreviewActive || !window.speakyAPI?.transcribePartial) {
      setPartialText('');
      return;
    }

    const timer = setInterval(async () => {
      if (partialInFlightRef.current || !isRecordingRef.current) return;
      const snapshot = snapshotRecording();
      // 16kHz 16-bit mono is 32 kB/s: preview the first ~15s only, longer takes
      // make repeated full decodes compete with the final pass.
      if (!snapshot || snapshot.size < 1600 || snapshot.size > 15 * 32000) return;

      partialInFlightRef.current = true;
      try {
        const buffer = await snapshot.arrayBuffer();
        const res = await window.speakyAPI!.transcribePartial!(buffer, snapshot.type);
        if (!isRecordingRef.current) return;
        // Already typed into the field: the badge stays empty
        if (res?.typed) setPartialText('');
        else if (res?.text) setPartialText(res.text);
      } catch {
        // Preview is best-effort: a failed partial must never disturb dictation.
      } finally {
        partialInFlightRef.current = false;
      }
    }, 1400);

    return () => {
      clearInterval(timer);
    };
  }, [isRecording, snapshotRecording, livePreviewActive]);

  useEffect(() => {
    if (!window.speakyAPI) return;

    window.speakyAPI.getActiveContext().then((ctx: ActiveContext) => {
      if (ctx) setContext(ctx);
    });

    window.speakyAPI.getSettings?.().then((s: any) => {
      if (s) {
        if (s.language) setCurrentLanguage(s.language);
        if (s.uiLanguage) setUiLanguage(s.uiLanguage);
        if (s.mode) setAppMode(s.mode);
      }
    });

    const unsubSettings = window.speakyAPI.onSettingsChanged?.((s: any) => {
      if (s) {
        if (s.language) setCurrentLanguage(s.language);
        if (s.uiLanguage) setUiLanguage(s.uiLanguage);
        if (s.mode) setAppMode(s.mode);
      }
    });

    const unsubContext = window.speakyAPI.onContextChanged((newCtx: ActiveContext) => {
      setContext(newCtx);
    });

    const unsubSelection = window.speakyAPI.onSelectionChanged?.((data: any) => {
      if (data) {
        setSelectionInfo(data);
      }
    });

    const unsubHotkey = window.speakyAPI.onTriggerRecording((action: string) => {
      if (action === 'toggle') {
        if (hudStateRef.current !== 'recording') applyDictationMode('dictation');
        handleToggleRecordingRef.current();
      } else if (action === 'translate') {
        // Unified with dictation: pressing the translate hotkey while recording
        // finishes and processes the recording instead of being ignored.
        if (hudStateRef.current === 'recording' || isRecordingRef.current) {
          stopRecordingActionRef.current();
        } else {
          applyDictationMode('translate');
          startRecordingAction();
        }
      } else if (action === 'start') {
        startRecordingAction();
      } else if (action === 'stop') {
        stopRecordingActionRef.current();
      } else if (action === 'show') {
        cancelDismiss();
        setIsVisible(true);
        scheduleDismiss(3500);
      }
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCancelRecording();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      unsubSettings?.();
      unsubContext?.();
      unsubSelection?.();
      unsubHotkey?.();
      window.removeEventListener('keydown', handleKeyDown);
      cancelDismiss();
    };
  }, []);

  useEffect(() => {
    if (hudState === 'recording') {
      setRecordDuration(0);
      timerRef.current = setInterval(() => {
        setRecordDuration((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [hudState]);

  const dragStartPos = useRef<{ mouseX: number; mouseY: number } | null>(null);
  const isDragging = useRef<boolean>(false);

  const handleDragStart = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('.app-no-drag')) {
      return;
    }
    isDragging.current = true;
    dragStartPos.current = { mouseX: e.screenX, mouseY: e.screenY };

    const handleMouseMove = (moveEvent: MouseEvent) => {
      if (!isDragging.current || !dragStartPos.current) return;
      const deltaX = moveEvent.screenX - dragStartPos.current.mouseX;
      const deltaY = moveEvent.screenY - dragStartPos.current.mouseY;
      dragStartPos.current = { mouseX: moveEvent.screenX, mouseY: moveEvent.screenY };
      window.speakyAPI?.moveHud?.(deltaX, deltaY);
    };

    const handleMouseUp = () => {
      isDragging.current = false;
      dragStartPos.current = null;
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseEnter = () => {
    setIsHovered(true);
    hoverRef.current = true;
    cancelDismiss();
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    hoverRef.current = false;
    if (typeof window !== 'undefined' && !window.speakyAPI) {
      return;
    }
    if (hudState === 'success') {
      scheduleDismiss(800);
    } else if (hudState === 'error') {
      scheduleDismiss(1200);
    } else if (hudState === 'idle' && isVisible) {
      scheduleDismiss(3000);
    }
  };

  const cycleLanguage = (e: React.MouseEvent) => {
    e.stopPropagation();
    const order = ['ru', 'uk', 'en', 'auto'] as const;
    const idx = order.indexOf(currentLanguage as any);
    const nextLang = order[(idx + 1) % order.length];
    setCurrentLanguage(nextLang);
    window.speakyAPI?.updateSettings?.({ language: nextLang });
  };

  const openSettings = () => {
    window.speakyAPI?.openSettings();
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div
      className="w-full h-full flex items-center justify-center select-none overflow-visible p-5"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <div className={`hud-spring-wrapper ${isVisible ? 'hud-spring-visible' : 'hud-spring-hidden'}`}>
        <div
          onMouseDown={handleDragStart}
          onClick={handleCapsuleClick}
          className={`wispr-capsule cursor-grab active:cursor-grabbing select-none ${
            (isRecording || hudState === 'recording') ? 'wispr-capsule-recording' : ''
          } ${dictationMode === 'translate' ? 'wispr-capsule-mode-translate' : ''}`}
        >
          {/* Unified capsule border: permanent 1px base + traveling tapered white beam */}
          <CapsuleBorder isRecording={isRecording || hudState === 'recording'} />

          {/* Left: Cancel Circle Button (✕) */}
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={handleCancelRecording}
            className="app-no-drag wispr-circle-btn cursor-pointer relative z-10"
            title={t.hudCancelTitle}
          >
            <X className="w-3.5 h-3.5 stroke-[2.5] pointer-events-none" />
          </button>

          {/* Center: Waveform / Status */}
          <div className="flex items-center justify-center min-w-[70px] px-1 relative z-10">
            {dictationMode === 'translate' && hudState !== 'idle' && hudState !== 'error' && (
              <span
                className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-indigo-300 bg-indigo-500/15 border border-indigo-500/40 px-1.5 py-0.5 rounded-full mr-1 shrink-0"
                title={t.translateTitle}
              >
                <Languages className="w-3 h-3" /> {t.tabTranslate}
              </span>
            )}
            {hudState === 'processing' ? (
              <div className="flex items-center gap-2 px-2 text-white/90 text-xs font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                <span className="text-[11px] tracking-tight">
                  {dictationMode === 'translate'
                    ? t.hudTranslating
                    : selectionInfo.hasSelection
                    ? t.hudRewriting
                    : t.hudProcessing}
                </span>
              </div>
            ) : hudState === 'success' ? (
              <div className="flex items-center gap-1.5 px-2 text-white text-xs font-medium max-w-[200px] truncate">
                <Check className="w-3.5 h-3.5 stroke-[3] text-emerald-400 shrink-0" />
                {providerUsed && (
                  <span
                    className={`text-[8px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full shrink-0 border ${
                      providerUsed.startsWith('local')
                        ? 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30'
                        : 'text-sky-300 bg-sky-500/15 border-sky-500/30'
                    }`}
                    title={providerUsed}
                  >
                    {providerUsed.startsWith('local')
                      ? t.hudProcessedLocally
                      : providerUsed === 'groq'
                      ? 'Groq'
                      : 'OpenAI'}
                  </span>
                )}
                <span className="text-[11px] truncate text-white/90">
                  {savedMacroInfo ? savedMacroInfo.trigger : textSnippet ? `«${textSnippet}»` : t.hudPasted}
                </span>
              </div>
            ) : hudState === 'error' ? (
              <div className="flex items-center gap-1.5 px-2 text-rose-300 text-xs font-medium max-w-[180px] truncate">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="text-[11px] truncate">{errorMessage || t.hudMicError}</span>
              </div>
            ) : partialText ? (
              <div className="flex items-center gap-1.5 px-1 max-w-[190px] text-white/85">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0 animate-pulse" />
                {/* While speaking the newest words matter most */}
                <span className="text-[11px] leading-tight truncate">
                  {partialText.length > 70 ? `…${partialText.slice(-70)}` : partialText}
                </span>
              </div>
            ) : (
              /* Equalizer waveform */
              <Waveform
                volume={mockVoicing ? 0.36 : audioVolume}
                isRecording={isRecording || hudState === 'recording'}
              />
            )}
          </div>

          {/* Right: Confirm Circle Button (✓) */}
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={handleConfirmRecording}
            className="app-no-drag wispr-circle-btn cursor-pointer relative z-10"
            title={hudState === 'recording' ? t.hudFinishTitle : hudState === 'success' ? t.hudDoneTitle : t.hudRecordTitle}
          >
            {hudState === 'processing' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-white pointer-events-none" />
            ) : (
              <Check className="w-3.5 h-3.5 stroke-[2.5] pointer-events-none" />
            )}
          </button>
        </div>
      </div>

      {/* Developer / Browser Preview Controls (only rendered in browser when window.speakyAPI is absent) */}
      {typeof window !== 'undefined' && !window.speakyAPI && (
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-neutral-900/90 border border-white/20 rounded-full px-3.5 py-1.5 shadow-2xl backdrop-blur-md z-50 select-none">
          <span className="text-neutral-400 font-mono text-[10px] mr-1">{t.hudTestLabel}</span>
          <button
            id="test-btn-idle"
            onClick={() => { setHudState('idle'); setIsVisible(true); setMockVoicing(false); }}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
              hudState === 'idle' ? 'bg-sky-500 text-white shadow-sm' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
            }`}
          >
            {t.hudStateReady}
          </button>
          <button
            id="test-btn-recording"
            onClick={() => { setHudState('recording'); setIsVisible(true); setMockVoicing(true); }}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
              hudState === 'recording' && mockVoicing ? 'bg-sky-500 text-white shadow-sm' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
            }`}
          >
            {t.hudStateRecording}
          </button>
          <button
            id="test-btn-processing"
            onClick={() => { setHudState('processing'); setIsVisible(true); }}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
              hudState === 'processing' ? 'bg-sky-500 text-white shadow-sm' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
            }`}
          >
            {t.hudStateProcessing}
          </button>
          <button
            id="test-btn-success"
            onClick={() => {
              setHudState('success');
              setTextSnippet('Demo OK');
              setLatency(190);
              setIsVisible(true);
            }}
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium transition-all cursor-pointer ${
              hudState === 'success' ? 'bg-emerald-500 text-white shadow-sm' : 'bg-white/10 text-neutral-300 hover:bg-white/20'
            }`}
          >
            {t.hudStateSuccess}
          </button>
        </div>
      )}
    </div>
  );
};
