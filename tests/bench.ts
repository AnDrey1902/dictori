/**
 * WER/RTF benchmark for the local engines.
 *
 *   npm run bench:corpus                    # build the fixed corpus (Windows SAPI)
 *   npm run bench                           # every installed model, clean audio
 *   npm run bench -- --models tinyasr-en-ru-uk,gigaam-v3-q5 --noise --limit 5
 *
 * Clips are transcribed through the same transcribeAudioLocal path dictation
 * uses, so prompt/VAD/engine changes show up as numbers instead of impressions.
 * Synthetic SAPI speech is a smoke baseline, not real dictation: drop real
 * recordings into bench/corpus with matching manifest rows for meaningful WER.
 */
import { app } from 'electron';
import fs from 'fs';
import path from 'path';
import { transcribeAudioLocal, shutdownLocalWhisper } from '../electron/services/localWhisper';
import { getCatalogStatus } from '../electron/services/modelManager';

interface Clip {
  file: string;
  text: string;
  lang: string;
  tag?: string;
}

interface Row {
  model: string;
  clip: string;
  lang: string;
  tag: string;
  audioSec: number;
  latencyMs: number;
  rtf: number;
  wer: number;
  text: string;
}

const argv = process.argv.slice(2);
const hasFlag = (name: string) => argv.includes(`--${name}`);
const option = (name: string, fallback: string): string => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};

const corpusDir = path.resolve(option('corpus', path.join('bench', 'corpus')));
const onlyModels = option('models', '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const limit = Number(option('limit', '0')) || 0;
const withNoise = hasFlag('noise');
const NOISE_SNR_DB = 10;

/* ── WER ──────────────────────────────────────────────────────────── */

/** Punctuation and case are not word errors, so they are dropped first. */
function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[.,!?;:«»"'()\[\]—–]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

function wordErrorRate(reference: string, hypothesis: string): number {
  const ref = words(reference);
  const hyp = words(hypothesis);
  if (ref.length === 0) return hyp.length === 0 ? 0 : 1;

  let prev = Array.from({ length: hyp.length + 1 }, (_, j) => j);
  for (let i = 1; i <= ref.length; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= hyp.length; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1)
      );
    }
    prev = cur;
  }
  return prev[hyp.length] / ref.length;
}

/* ── WAV helpers ──────────────────────────────────────────────────── */

interface WavInfo {
  sampleRate: number;
  channels: number;
  bits: number;
  dataOffset: number;
  dataSize: number;
}

function readWav(buffer: Buffer): WavInfo {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('not a WAV file');
  }
  let sampleRate = 16000;
  let channels = 1;
  let bits = 16;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === 'fmt ') {
      channels = buffer.readUInt16LE(body + 2);
      sampleRate = buffer.readUInt32LE(body + 4);
      bits = buffer.readUInt16LE(body + 14);
    } else if (id === 'data') {
      return { sampleRate, channels, bits, dataOffset: body, dataSize: Math.min(size, buffer.length - body) };
    }
    offset = body + size + (size % 2);
  }
  throw new Error('WAV has no data chunk');
}

/** Mix white noise at a fixed SNR so the bench has a degraded scenario too. */
function addNoise(buffer: Buffer): Buffer {
  const info = readWav(buffer);
  if (info.bits !== 16) throw new Error('noise mixing expects 16-bit PCM');
  const out = Buffer.from(buffer);
  const samples = Math.floor(info.dataSize / 2);
  let sumSquares = 0;
  for (let i = 0; i < samples; i++) {
    const s = out.readInt16LE(info.dataOffset + i * 2) / 32768;
    sumSquares += s * s;
  }
  const rms = Math.sqrt(sumSquares / Math.max(1, samples)) || 0.01;
  // Uniform noise has 1/sqrt(3) of the amplitude as its RMS
  const amplitude = (rms / Math.pow(10, NOISE_SNR_DB / 20)) * Math.sqrt(3);
  for (let i = 0; i < samples; i++) {
    const mixed = out.readInt16LE(info.dataOffset + i * 2) / 32768 + (Math.random() * 2 - 1) * amplitude;
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(mixed * 32767))), info.dataOffset + i * 2);
  }
  return out;
}

function durationSeconds(buffer: Buffer): number {
  const info = readWav(buffer);
  return info.dataSize / 2 / info.channels / info.sampleRate;
}

/* ── Corpus ───────────────────────────────────────────────────────── */

function loadCorpus(): Clip[] {
  const manifestPath = path.join(corpusDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`no manifest at ${manifestPath} — run npm run bench:corpus or add real recordings`);
  }
  // PowerShell writes a BOM; JSON.parse rejects it
  const raw = fs.readFileSync(manifestPath, 'utf-8').replace(/^\uFEFF/, '');
  const list: Clip[] = JSON.parse(raw);
  const clips = list.filter((c) => c && c.file && c.text);
  return limit > 0 ? clips.slice(0, limit) : clips;
}

/* ── Run ──────────────────────────────────────────────────────────── */

function formatRow(row: Row): string {
  return [
    row.model.padEnd(24),
    row.tag.padEnd(9),
    row.lang.padEnd(3),
    `${row.audioSec.toFixed(1)}s`.padStart(7),
    `${Math.round(row.latencyMs)}ms`.padStart(9),
    row.rtf.toFixed(2).padStart(6),
    `${(row.wer * 100).toFixed(1)}%`.padStart(8),
  ].join(' ');
}

async function main(): Promise<void> {
  await app.whenReady();
  process.env.SPEAKY_TINYASR_WORKER = path.resolve(__dirname, '..', 'dist-electron', 'services', 'tinyasrWorker.js');

  const clips = loadCorpus();
  const installed = getCatalogStatus().filter((m) => m.installed).map((m) => m.id);
  const models = onlyModels.length > 0 ? onlyModels : installed;
  const missing = models.filter((id) => !installed.includes(id));
  if (missing.length > 0) console.warn(`[bench] not installed, skipped: ${missing.join(', ')}`);
  const ready = models.filter((id) => installed.includes(id));
  if (ready.length === 0) throw new Error('no installed models to benchmark');
  if (clips.length === 0) throw new Error('corpus is empty');

  console.log(`[bench] corpus ${corpusDir} (${clips.length} clips), models: ${ready.join(', ')}${withNoise ? `, noise ${NOISE_SNR_DB}dB` : ''}`);

  const rows: Row[] = [];
  for (const model of ready) {
    for (const clip of clips) {
      const filePath = path.join(corpusDir, clip.file);
      if (!fs.existsSync(filePath)) {
        console.warn(`[bench] missing clip ${clip.file}, skipped`);
        continue;
      }
      const audio = withNoise ? addNoise(fs.readFileSync(filePath)) : fs.readFileSync(filePath);
      const tag = withNoise ? `${clip.tag || 'clean'}+noise` : clip.tag || 'clean';
      const audioSec = durationSeconds(audio);
      try {
        const started = Date.now();
        const result = await transcribeAudioLocal(audio, 'audio/wav', clip.lang || 'ru', model);
        const latencyMs = Date.now() - started;
        const row: Row = {
          model,
          clip: clip.file,
          lang: clip.lang || 'ru',
          tag,
          audioSec,
          latencyMs,
          rtf: audioSec > 0 ? latencyMs / 1000 / audioSec : 0,
          wer: wordErrorRate(clip.text, result.text),
          text: result.text,
        };
        rows.push(row);
        console.log(formatRow(row));
        if (row.wer > 0.35) console.log(`           ref: ${clip.text}\n           got: ${row.text}`);
      } catch (err: any) {
        console.error(`[bench] ${model} / ${clip.file} failed: ${err?.message || err}`);
      }
    }
    // One engine per model keeps RAM flat: the next model reloads on demand
    shutdownLocalWhisper();
  }

  if (rows.length === 0) throw new Error('every benchmark run failed');

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.resolve('bench', 'results');
  fs.mkdirSync(outDir, { recursive: true });

  const jsonPath = path.join(outDir, `${stamp}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify({ withNoise, noiseSnrDb: NOISE_SNR_DB, rows }, null, 2));

  const summary = ready.map((model) => {
    const own = rows.filter((r) => r.model === model);
    const audioSec = own.reduce((sum, r) => sum + r.audioSec, 0);
    const latencyMs = own.reduce((sum, r) => sum + r.latencyMs, 0);
    return {
      model,
      clips: own.length,
      wer: own.reduce((sum, r) => sum + r.wer, 0) / own.length,
      rtf: audioSec > 0 ? latencyMs / 1000 / audioSec : 0,
    };
  });

  const lines = [
    `# Dictori bench ${stamp}`,
    '',
    `corpus: ${corpusDir} · clips: ${clips.length} · noise: ${withNoise ? `${NOISE_SNR_DB} dB` : 'off'}`,
    '',
    'The first clip of each model includes model loading, so its latency and RTF are cold numbers.',
    '',
    '| model | clips | WER | RTF |',
    '| --- | --- | --- | --- |',
    ...summary.map((s) => `| ${s.model} | ${s.clips} | ${(s.wer * 100).toFixed(1)}% | ${s.rtf.toFixed(2)} |`),
    '',
    '| model | tag | lang | audio | latency | RTF | WER |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((r) => `| ${r.model} | ${r.tag} | ${r.lang} | ${r.audioSec.toFixed(1)}s | ${Math.round(r.latencyMs)}ms | ${r.rtf.toFixed(2)} | ${(r.wer * 100).toFixed(1)}% |`),
    '',
  ];
  const mdPath = path.join(outDir, `${stamp}.md`);
  fs.writeFileSync(mdPath, lines.join('\n'));

  console.log('\n[bench] average');
  for (const s of summary) {
    console.log(`  ${s.model.padEnd(24)} WER ${(s.wer * 100).toFixed(1)}%  RTF ${s.rtf.toFixed(2)}`);
  }
  console.log(`[bench] wrote ${jsonPath} and ${mdPath}`);
}

main()
  .catch((err) => {
    console.error('[bench] failed:', err?.message || err);
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      shutdownLocalWhisper();
    } catch {}
    app.quit();
  });
