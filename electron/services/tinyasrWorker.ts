/**
 * Worker thread: tinyasr engine via koffi.
 * Owns tinyasr.dll and the loaded models (koffi handles are thread-bound, and
 * inference must never block the Electron main loop).
 *
 * Protocol (parent → worker):
 *   { type: 'open',  modelPath }                    → preload the models (and tinypar.tpar beside them)
 *   { type: 'run',   samples: Float32Array, language, seq }
 *   { type: 'close' }                               → free the models
 * Worker → parent:
 *   { type: 'hello' }
 *   { type: 'ready', backend }
 *   { type: 'result', text, seq }
 *   { type: 'error',  message }
 */
import { parentPort, workerData } from 'worker_threads';
import path from 'path';
import fs from 'fs';
import os from 'os';

const dllDir: string = workerData?.dllDir || '';
process.env.PATH = dllDir + path.delimiter + process.env.PATH;

/* eslint-disable @typescript-eslint/no-var-requires */
console.error('[tinyasr] starting, dllDir =', dllDir);
const koffi = require('koffi');
const lib = koffi.load(path.join(dllDir, 'tinyasr.dll'));
console.error('[tinyasr] dll loaded, version =', lib.func('uint32_t tinyasr_version()')());
parentPort!.postMessage({ type: 'hello' });

const loadFn = lib.func(
  'void *tinyasr_load(const uint8_t *asr, size_t asr_len, const uint8_t *vad, size_t vad_len, char *err, size_t err_len)'
);
const setParaFn = lib.func(
  'int tinyasr_set_para(void *m, const uint8_t *para, size_t para_len, char *err, size_t err_len)'
);
const freeFn = lib.func('void tinyasr_free(void *m)');
const setThreadsFn = lib.func('void tinyasr_set_threads(void *m, uint32_t threads)');
const fileNewFn = lib.func(
  'void *tinyasr_file_new(const void *m, const float *pcm, size_t n, const char *langs, uint32_t beam)'
);
const fileNextFn = lib.func('const char *tinyasr_file_next(void *f)');
const fileFreeFn = lib.func('void tinyasr_file_free(void *f)');
const fileLangFn = lib.func('const char *tinyasr_file_lang(const void *f)');
const sessionNewFn = lib.func(
  'void *tinyasr_session_new(const void *m, const char *langs, const char *start_lang, void *clock, uint32_t beam, int low_cpu)'
);
const sessionPushFn = lib.func('const char *tinyasr_session_push(void *s, const float *pcm, size_t n)');
const sessionFinishFn = lib.func('const char *tinyasr_session_finish(void *s)');
const sessionFreeFn = lib.func('void tinyasr_session_free(void *s)');

let models: unknown = null;
let currentModel = '';

/** A word of the library's JSON events; `join` = written without a space before it. */
type TinyWord = { text?: string; join?: boolean };

/** Words → text: keeps "\n" / "\n\n" paragraph breaks and the join flags. */
function joinWords(words: TinyWord[]): string {
  let out = '';
  for (const w of words) {
    const t = String(w?.text ?? '');
    if (!t) continue;
    if (t === '\n' || t === '\n\n') {
      out = out.replace(/[ \t]+$/, '') + t;
      continue;
    }
    if (out && !out.endsWith('\n') && !w.join) out += ' ';
    out += t;
  }
  return out.replace(/[ \t]+\n/g, '\n').trim();
}

/* Live session state: committed words + the open sentence, updated per push */
let session: unknown = null;
let liveCommitted = '';
let livePartial = '';

function resetLive(): void {
  if (session) { try { sessionFreeFn(session); } catch {} }
  session = null;
  liveCommitted = '';
  livePartial = '';
}

/** Apply the library's JSON events to the accumulated live text. */
function applyEvents(raw: string | null | undefined): void {
  if (!raw) return;
  let events: any[];
  try { events = JSON.parse(String(raw)) || []; } catch { return; }
  for (const ev of events) {
    if (ev?.type === 'commit' && Array.isArray(ev.words)) {
      const words = (ev.words as TinyWord[]).map((w) => joinWords([w])).filter(Boolean);
      if (words.length) liveCommitted = (liveCommitted ? liveCommitted + ' ' : '') + words.join(' ');
    } else if (ev?.type === 'replace' && Array.isArray(ev.words)) {
      // At finish tinypar replaces all committed words with the paragraph-formatted text
      liveCommitted = joinWords(ev.words as TinyWord[]);
    } else if (ev?.type === 'partial') {
      const words = [...(ev.open || []), ...(ev.tail || [])].map((w: any) => String(w?.text || '')).filter(Boolean);
      livePartial = words.join(' ');
    }
  }
  liveCommitted = liveCommitted.replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').trim();
  livePartial = livePartial.replace(/\s+/g, ' ').trim();
}

function loadModels(modelPath: string): void {
  if (models && currentModel === modelPath) return;
  if (models) { freeFn(models); models = null; currentModel = ''; }

  const vadPath = path.join(path.dirname(modelPath), 'silero_vad.onnx');
  if (!fs.existsSync(vadPath)) {
    throw new Error('silero_vad.onnx не найден рядом с моделью tinyasr');
  }
  const asr = fs.readFileSync(modelPath);
  const vad = fs.readFileSync(vadPath);
  const err = Buffer.alloc(512);
  const m = loadFn(asr, asr.length, vad, vad.length, err, err.length);
  if (!m) {
    const reason = err.toString('utf8').split('\0')[0] || 'неизвестная ошибка';
    throw new Error(`tinyasr_load: ${reason}`);
  }
  // All logical cores: measured ~1.7x faster greedy pass than half of them
  const threads = Math.max(1, Math.min(8, os.cpus().length));
  try { setThreadsFn(m, threads); } catch {}
  // Optional tinypar model next to the recognizer: makes long dictations come out as paragraphs
  const paraPath = path.join(path.dirname(modelPath), 'tinypar.tpar');
  if (fs.existsSync(paraPath)) {
    const para = fs.readFileSync(paraPath);
    if (setParaFn(m, para, para.length, err, err.length)) {
      console.error('[tinyasr] tinypar loaded:', path.basename(paraPath));
    } else {
      const reason = err.toString('utf8').split('\0')[0] || 'неизвестная ошибка';
      console.error('[tinyasr] tinyasr_set_para:', reason);
    }
  }
  models = m;
  currentModel = modelPath;
  console.error('[tinyasr] models loaded:', path.basename(modelPath), 'threads =', threads);
}

function runFile(modelPath: string, samples: Float32Array, language: string, beam?: number): string {
  loadModels(modelPath);
  const langs = language && language !== 'auto' ? language : null;
  // 4 = default second pass (best quality), 1 = greedy (live preview)
  const width = beam && beam > 0 ? beam : 4;
  const f = fileNewFn(models, samples, samples.length, langs, width);
  if (!f) throw new Error('tinyasr_file_new вернул NULL');
  try {
    const parts: TinyWord[] = [];
    for (;;) {
      const chunk = fileNextFn(f);
      if (!chunk) break;
      try {
        const arr = JSON.parse(String(chunk));
        for (const w of (arr as TinyWord[]) || []) if (w && w.text) parts.push(w);
      } catch {}
    }
    const lang = String(fileLangFn(f) || '');
    const text = joinWords(parts);
    return lang ? `${lang}\u0000${text}` : text;
  } finally {
    fileFreeFn(f);
  }
}

parentPort!.on('message', (msg: any) => {
  try {
    if (msg.type === 'ping') {
      // Watchdog: answered only while the thread is free, so a hung native call
      // shows up as a missing pong on the parent side.
      parentPort!.postMessage({ type: 'pong' });
    } else if (msg.type === 'open') {
      loadModels(String(msg.modelPath));
      parentPort!.postMessage({ type: 'ready', backend: 'tinyasr' });
    } else if (msg.type === 'run') {
      const t0 = Date.now();
      const raw = runFile(
        String(msg.modelPath),
        msg.samples as Float32Array,
        String(msg.language || ''),
        Number(msg.beam) || 0
      );
      const sep = raw.indexOf('\u0000');
      console.error('[tinyasr] run done:', Date.now() - t0, 'ms');
      parentPort!.postMessage({
        type: 'result',
        text: sep >= 0 ? raw.slice(sep + 1) : raw,
        detectedLanguage: sep >= 0 ? raw.slice(0, sep) : '',
        backend: 'tinyasr',
        seq: msg.seq
      });
    } else if (msg.type === 'sessionStart') {
      loadModels(String(msg.modelPath));
      resetLive();
      // Streaming text is always greedy; the beam only shapes full-context re-decodes
      const langs = msg.language && msg.language !== 'auto' ? String(msg.language) : null;
      session = sessionNewFn(models, langs, null, null, 1, 0);
      if (!session) throw new Error('tinyasr_session_new вернул NULL');
      parentPort!.postMessage({ type: 'sessionReady', seq: msg.seq });
    } else if (msg.type === 'sessionPush') {
      if (!session) throw new Error('Живая сессия не запущена');
      const samples = msg.samples as Float32Array;
      applyEvents(sessionPushFn(session, samples, samples.length));
      parentPort!.postMessage({
        type: 'sessionText',
        committed: liveCommitted,
        partial: livePartial,
        seq: msg.seq
      });
    } else if (msg.type === 'sessionFinish') {
      let text = liveCommitted;
      if (session) {
        applyEvents(sessionFinishFn(session));
        text = liveCommitted;
        resetLive();
      }
      parentPort!.postMessage({ type: 'sessionText', committed: text, partial: '', final: true, seq: msg.seq });
    } else if (msg.type === 'sessionStop') {
      resetLive();
      parentPort!.postMessage({ type: 'sessionStopped', seq: msg.seq });
    } else if (msg.type === 'close') {
      resetLive();
      if (models) { freeFn(models); models = null; currentModel = ''; }
      parentPort!.postMessage({ type: 'closed' });
    }
  } catch (err: any) {
    parentPort!.postMessage({ type: 'error', message: err?.message || String(err) });
  }
});
