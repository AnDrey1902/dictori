/**
 * Worker thread: tinyasr engine via koffi.
 * Owns tinyasr.dll and the loaded models (koffi handles are thread-bound, and
 * inference must never block the Electron main loop).
 *
 * Protocol (parent → worker):
 *   { type: 'open',  modelPath }                    → preload the models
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
const freeFn = lib.func('void tinyasr_free(void *m)');
const setThreadsFn = lib.func('void tinyasr_set_threads(void *m, uint32_t threads)');
const fileNewFn = lib.func(
  'void *tinyasr_file_new(const void *m, const float *pcm, size_t n, const char *langs, uint32_t beam)'
);
const fileNextFn = lib.func('const char *tinyasr_file_next(void *f)');
const fileFreeFn = lib.func('void tinyasr_file_free(void *f)');
const fileLangFn = lib.func('const char *tinyasr_file_lang(const void *f)');

let models: unknown = null;
let currentModel = '';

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
  const threads = Math.max(1, Math.min(8, Math.floor(os.cpus().length / 2)));
  try { setThreadsFn(m, threads); } catch {}
  models = m;
  currentModel = modelPath;
  console.error('[tinyasr] models loaded:', path.basename(modelPath), 'threads =', threads);
}

function runFile(modelPath: string, samples: Float32Array, language: string): string {
  loadModels(modelPath);
  const langs = language && language !== 'auto' ? language : null;
  const f = fileNewFn(models, samples, samples.length, langs, 4);
  if (!f) throw new Error('tinyasr_file_new вернул NULL');
  try {
    const parts: string[] = [];
    for (;;) {
      const chunk = fileNextFn(f);
      if (!chunk) break;
      try {
        const arr = JSON.parse(String(chunk));
        for (const w of arr || []) {
          if (w && w.text) parts.push(String(w.text));
        }
      } catch {}
    }
    const lang = String(fileLangFn(f) || '');
    const text = parts.join(' ').replace(/\s+/g, ' ').trim();
    return lang ? `${lang}\u0000${text}` : text;
  } finally {
    fileFreeFn(f);
  }
}

parentPort!.on('message', (msg: any) => {
  try {
    if (msg.type === 'open') {
      loadModels(String(msg.modelPath));
      parentPort!.postMessage({ type: 'ready', backend: 'tinyasr' });
    } else if (msg.type === 'run') {
      const t0 = Date.now();
      const raw = runFile(String(msg.modelPath), msg.samples as Float32Array, String(msg.language || ''));
      const sep = raw.indexOf('\u0000');
      console.error('[tinyasr] run done:', Date.now() - t0, 'ms');
      parentPort!.postMessage({
        type: 'result',
        text: sep >= 0 ? raw.slice(sep + 1) : raw,
        detectedLanguage: sep >= 0 ? raw.slice(0, sep) : '',
        backend: 'tinyasr',
        seq: msg.seq
      });
    } else if (msg.type === 'close') {
      if (models) { freeFn(models); models = null; currentModel = ''; }
      parentPort!.postMessage({ type: 'closed' });
    }
  } catch (err: any) {
    parentPort!.postMessage({ type: 'error', message: err?.message || String(err) });
  }
});
