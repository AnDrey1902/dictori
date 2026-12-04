import path from 'path';
import fs from 'fs';
import { app, net } from 'electron';
import { gunzipSync } from 'zlib';
import {
  CustomLocalModel,
  InstalledModelInfo,
  ModelCatalogEntry,
  ModelEngine,
  ModelFileSource,
  ModelProgressEvent
} from '../../src/types';
import crypto from 'crypto';
import { MODEL_CATALOG } from '../../src/modelCatalog';
import { storage } from './storage';

/* ── Catalog: bundled list + optional remote override ────────────── */

/** New models/hashes can ship without an app release; a bad URL falls back to bundled. */
const REMOTE_CATALOG_URL = 'https://raw.githubusercontent.com/AnDrey1902/dictori/main/model-catalog.json';
const REMOTE_CATALOG_TIMEOUT_MS = 6000;

let catalog: ModelCatalogEntry[] = MODEL_CATALOG;
let catalogLoadStarted = false;

export function getCatalogEntry(modelId: string): ModelCatalogEntry | undefined {
  return catalog.find((m) => m.id === modelId);
}

/** Known entries in display order (bundled first, remote-only ones appended) */
export function getModelCatalog(): ModelCatalogEntry[] {
  return catalog;
}

function catalogCachePath(): string {
  return path.join(app.getPath('userData'), 'model-catalog.json');
}

function isCatalogEntry(v: any): v is ModelCatalogEntry {
  return Boolean(
    v &&
      typeof v.id === 'string' &&
      typeof v.name === 'string' &&
      typeof v.engine === 'string' &&
      Array.isArray(v.languages) &&
      typeof v.sizeMB === 'number'
  );
}

/** Remote entries win per id; bundled entries stay when the remote omits them */
function mergeCatalog(entries: ModelCatalogEntry[]): ModelCatalogEntry[] {
  const byId = new Map(MODEL_CATALOG.map((e) => [e.id, e]));
  for (const entry of entries) {
    if (!isCatalogEntry(entry)) continue;
    byId.set(entry.id, { ...byId.get(entry.id), ...entry });
  }
  return [...byId.values()];
}

function readCachedCatalog(): ModelCatalogEntry[] {
  try {
    const raw = JSON.parse(fs.readFileSync(catalogCachePath(), 'utf-8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function fetchRemoteCatalog(): Promise<ModelCatalogEntry[]> {
  return new Promise((resolve) => {
    let done = false;
    const finish = (value: ModelCatalogEntry[]) => {
      if (done) return;
      done = true;
      resolve(value);
    };
    try {
      const req = net.request({ url: REMOTE_CATALOG_URL, redirect: 'follow' });
      req.setHeader('User-Agent', 'Dictori/1.0');
      const timer = setTimeout(() => {
        try { req.abort(); } catch {}
        finish([]);
      }, REMOTE_CATALOG_TIMEOUT_MS);
      timer.unref?.();
      req.on('response', (response) => {
        if ((response.statusCode || 0) !== 200) { clearTimeout(timer); response.resume(); finish([]); return; }
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => {
          clearTimeout(timer);
          try {
            const parsed = JSON.parse(Buffer.concat(chunks).toString('utf-8'));
            finish(Array.isArray(parsed) ? parsed : []);
          } catch {
            finish([]);
          }
        });
        response.on('error', () => { clearTimeout(timer); finish([]); });
      });
      req.on('error', () => { clearTimeout(timer); finish([]); });
      req.end();
    } catch {
      finish([]);
    }
  });
}

/**
 * Load the remote catalog once per session (cache first, bundled as fallback).
 * Never throws: a broken catalog must not block installed models.
 */
export async function refreshModelCatalog(): Promise<void> {
  if (catalogLoadStarted) return;
  catalogLoadStarted = true;
  const cached = readCachedCatalog();
  if (cached.length > 0) catalog = mergeCatalog(cached);
  const remote = await fetchRemoteCatalog();
  if (remote.length === 0) return;
  catalog = mergeCatalog(remote);
  try {
    fs.writeFileSync(catalogCachePath(), JSON.stringify(remote, null, 2), 'utf-8');
  } catch {}
}

/**
 * Dictori local model manager.
 * Models are single-file ggml/gguf checkpoints downloaded directly from
 * HuggingFace. Install location: next to the app itself (<exeDir>/models),
 * so a D:\ install keeps its models on D:. Falls back to userData/models
 * when the app dir is not writable (e.g. Program Files).
 */
export function getModelsDir(): string {
  // Prefer the directory containing the running executable (install dir)
  try {
    const exeDir = path.dirname(app.getPath('exe'));
    // unpacked dev runs from node_modules/electron/dist — keep models in userData there
    const isDev = !app.isPackaged;
    if (!isDev) {
      const installModels = path.join(exeDir, 'models');
      try {
        fs.mkdirSync(installModels, { recursive: true });
        fs.accessSync(installModels, fs.constants.W_OK);
        return installModels;
      } catch {}
    }
  } catch {}
  return path.join(app.getPath('userData'), 'models');
}

/** Bundled resource path: repo resources/ in dev, resources/ inside the packaged app */
function bundledAsset(...parts: string[]): string {
  const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'resources');
  return path.join(base, ...parts);
}

/** Path to the bundled whisper-cli binary shipped in resources/whisper */
export function getWhisperCliPath(): string {
  return bundledAsset('whisper', 'win-x64', 'whisper-cli.exe');
}

export function isWhisperCliAvailable(): boolean {
  try {
    return fs.existsSync(getWhisperCliPath());
  } catch {
    return false;
  }
}

/** Path to the bundled whisper-server binary (persistent in-RAM model) */
export function getWhisperServerPath(): string {
  return bundledAsset('whisper', 'win-x64', 'whisper-server.exe');
}

/** Directory holding the bundled transcribe.cpp native libraries */
export function getTranscribeDllDir(): string {
  return bundledAsset('transcribe', 'win-x64');
}

/** Directory holding the bundled tinyasr native library */
export function getTinyasrDllDir(): string {
  return bundledAsset('tinyasr', 'win-x64');
}

function dirSizeMB(dir: string): number {
  let bytes = 0;
  try {
    const walk = (d: string) => {
      for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, entry.name);
        if (entry.isDirectory()) walk(full);
        else {
          try {
            bytes += fs.statSync(full).size;
          } catch {}
        }
      }
    };
    walk(dir);
  } catch {}
  return Math.round((bytes / 1048576) * 10) / 10;
}

function modelDir(entry: ModelCatalogEntry): string {
  // Both engines store single model files under userData/models/<engine>/<id>/
  return path.join(getModelsDir(), entry.engine, entry.id);
}

/** Pre-consolidation install location (whisper.cpp engine dir) — kept for soft migration */
function legacyModelDir(entry: ModelCatalogEntry): string {
  return path.join(getModelsDir(), 'whisper.cpp', entry.id);
}

/** Old catalog ids that point to the same model file as a current entry */
const LEGACY_ID_ALIASES: Record<string, string[]> = {
  'parakeet-v3-q5': ['parakeet-v3-q4'],
  'whisper-small-q6': ['whisper-small-q5']
};

/**
 * Speaky (v1.1.x and earlier) installed models next to the old Speaky.exe —
 * the Dictori NSIS installer targets a fresh folder, so scan known legacy
 * install locations for the same model file (same HF file name = same model).
 */
function findLegacyModelFile(entry: ModelCatalogEntry): string | undefined {
  const candidates = new Set<string>([entry.id, ...(LEGACY_ID_ALIASES[entry.id] || [])]);
  const roots: string[] = [];

  // Old install dir: sibling of the current install (…\Programs\speaky)
  try {
    if (app.isPackaged) {
      const exeDir = path.dirname(app.getPath('exe'));
      roots.push(path.join(path.dirname(exeDir), 'speaky', 'models'));
      roots.push(path.join(path.dirname(exeDir), 'Speaky', 'models'));
    }
  } catch {}
  // Old fallback location: %APPDATA%\speaky\models
  try {
    if (process.platform === 'win32' && process.env.APPDATA) roots.push(path.join(process.env.APPDATA, 'speaky', 'models'));
  } catch {}

  for (const root of roots) {
    for (const id of candidates) {
      for (const engineDir of ['transcribe.cpp', 'whisper.cpp']) {
        const file = path.join(root, engineDir, id, ggmlFileOf(entry));
        try {
          if (fs.existsSync(file) && fs.statSync(file).size > 1024 * 1024) return file;
        } catch {}
      }
    }
  }
  return undefined;
}

function ggmlFileOf(entry: ModelCatalogEntry): string {
  return entry.hfFile || `${entry.id}.bin`;
}

/** Engine of whichever model getInstalledModelPath() would resolve to */
export type LocalEngine = 'whisper.cpp' | 'transcribe.cpp' | 'tinyasr';

/**
 * Path of a catalog entry's model file, wherever it is installed.
 * Multi-file engines resolve to their main artifact (its folder holds the rest).
 */
function findModelFile(entry: ModelCatalogEntry): string | undefined {
  const dir = modelDir(entry);
  const name = ggmlFileOf(entry);
  if (entry.files && entry.files.length > 0) {
    const complete = entry.files.every((f) => {
      try {
        const p = path.join(dir, f.file);
        return fs.existsSync(p) && fs.statSync(p).size > 0;
      } catch {
        return false;
      }
    });
    return complete ? path.join(dir, name) : undefined;
  }
  // Current location first, then the legacy whisper.cpp dir
  for (const candidate of [path.join(dir, name), path.join(legacyModelDir(entry), name)]) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).size > MODEL_MIN_BYTES) return candidate;
    } catch {}
  }
  // Speaky v1.1.x installs: models live in the old install dir under old ids
  return findLegacyModelFile(entry);
}

export function isModelInstalled(entry: ModelCatalogEntry): boolean {
  return findModelFile(entry) !== undefined;
}

/** The entry for modelId if installed, else the first installed catalog entry */
function pickInstalled(modelId?: string): ModelCatalogEntry | undefined {
  const entry = modelId ? getCatalogEntry(modelId) : undefined;
  if (entry && isModelInstalled(entry)) return entry;
  return catalog.find(isModelInstalled);
}

export function getInstalledModelEngine(modelId?: string): LocalEngine | undefined {
  return pickInstalled(modelId)?.engine as LocalEngine | undefined;
}

/** Absolute path to the model file if installed (main artifact for multi-file models) */
export function getInstalledModelPath(modelId?: string): string | undefined {
  const entry = pickInstalled(modelId);
  return entry ? findModelFile(entry) : undefined;
}

export function getCatalogStatus(): InstalledModelInfo[] {
  const entries = catalog.map((entry) => {
    const installed = isModelInstalled(entry);
    const file = installed ? getInstalledModelPath(entry.id) : undefined;
    return {
      ...entry,
      installed,
      path: file,
      sizeOnDiskMB: file ? Math.round(fs.statSync(file).size / 1048576) : undefined
    };
  });

  const custom = (storage.getSettings().customLocalModels || []).map((m) => ({
    id: m.id,
    name: m.name,
    engine: m.engine,
    engineModelId: m.engineModelId,
    languages: ['custom'],
    sizeMB: dirSizeMB(m.path),
    description: m.path,
    requires: m.engine,
    installed: fs.existsSync(m.path),
    path: m.path,
    sizeOnDiskMB: fs.existsSync(m.path) ? dirSizeMB(m.path) : undefined,
    isCustom: true
  }));

  return [...entries, ...custom];
}

/* ── Custom models (user-picked ggml files/folders) ──────────────── */

function listFilesShallow(dir: string): string[] {
  try {
    return fs.readdirSync(dir).map((n) => n.toLowerCase());
  } catch {
    return [];
  }
}

/** Best-effort engine detection by folder contents */
export function detectEngineFromFolder(dir: string): ModelEngine | undefined {
  const files = listFilesShallow(dir);
  if (files.length === 0) return undefined;
  // Single-file model: both ggml (.bin) and gguf (.gguf) run on transcribe.cpp
  if (files.some((f) => f.endsWith('.gguf'))) return 'transcribe.cpp';
  if (files.some((f) => f.endsWith('.bin'))) return 'transcribe.cpp';
  return undefined;
}

export function validateModelFolder(dir: string): { ok: boolean; error?: string; engine?: ModelEngine } {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(dir);
  } catch {
    return { ok: false, error: 'Путь не найден' };
  }
  // A single model file (gguf/bin) is accepted as-is
  if (stat.isFile()) {
    const lower = dir.toLowerCase();
    if (lower.endsWith('.gguf')) return { ok: true, engine: 'transcribe.cpp' };
    if (lower.endsWith('.bin')) return { ok: true, engine: 'transcribe.cpp' };
    return { ok: false, error: 'Нужен файл *.gguf или *.bin (transcribe.cpp)' };
  }
  if (!stat.isDirectory()) return { ok: false, error: 'Выбранный путь — не папка' };

  const files = listFilesShallow(dir);
  const hasGguf = files.some((f) => f.endsWith('.gguf'));
  const hasGgml = files.some((f) => f.endsWith('.bin'));
  if (!hasGguf && !hasGgml) {
    return {
      ok: false,
      error: 'Не удалось определить модель. Нужен файл *.gguf или *.bin (transcribe.cpp)'
    };
  }
  return { ok: true, engine: 'transcribe.cpp' };
}

export function registerCustomModel(model: CustomLocalModel): { ok: boolean; error?: string } {
  const check = validateModelFolder(model.path);
  if (!check.ok) return { ok: false, error: check.error };
  const detectedEngine = check.engine;

  const list = [...(storage.getSettings().customLocalModels || [])];
  if (list.some((m) => m.path === model.path)) {
    return { ok: false, error: 'Эта папка уже подключена' };
  }

  list.push({
    id: model.id,
    name: model.name || path.basename(model.path),
    path: model.path,
    engine: detectedEngine || detectEngineFromFolder(model.path) || 'whisper.cpp',
    engineModelId: undefined
  });
  storage.updateSettings({ customLocalModels: list });
  return { ok: true };
}

export function unregisterCustomModel(modelId: string): { ok: boolean; error?: string } {
  const list = (storage.getSettings().customLocalModels || []).filter((m) => m.id !== modelId);
  storage.updateSettings({ customLocalModels: list });
  return { ok: true };
}

export function findCustomModel(modelId: string): CustomLocalModel | undefined {
  return (storage.getSettings().customLocalModels || []).find((m) => m.id === modelId);
}

/** Find the model file (ggml .bin or gguf .gguf) inside a custom model folder */
export function resolveCustomModelFile(custom: CustomLocalModel): string | undefined {
  try {
    const stat = fs.statSync(custom.path);
    const lower = custom.path.toLowerCase();
    if (stat.isFile() && (lower.endsWith('.bin') || lower.endsWith('.gguf'))) return custom.path;
    const found = fs.readdirSync(custom.path).find((f) => {
      const fl = f.toLowerCase();
      return fl.endsWith('.gguf') || fl.endsWith('.bin');
    });
    return found ? path.join(custom.path, found) : undefined;
  } catch {
    return undefined;
  }
}

/* ── Download (Node-side, killable, resumable, no Python) ─────────── */

/** Integrity metadata is optional; a malformed remote value must not block the download */
function integrityOf(entry: ModelCatalogEntry): Pick<ModelFileSource, 'bytes' | 'sha256'> {
  const bytes = typeof entry.bytes === 'number' && entry.bytes > 0 ? entry.bytes : undefined;
  const sha = typeof entry.sha256 === 'string' ? entry.sha256.trim() : '';
  const sha256 = /^[0-9a-f]{64}$/i.test(sha) ? sha : undefined;
  return { bytes, sha256 };
}

/** Download every artifact of an entry (one HF file, or the tinyasr set) */
function modelFileList(entry: ModelCatalogEntry): ModelFileSource[] {
  if (entry.files && entry.files.length > 0) return entry.files;
  if (!entry.huggingfaceId) return [];
  const file = ggmlFileOf(entry);
  return [
    {
      url: `https://huggingface.co/${entry.huggingfaceId}/resolve/main/${file}`,
      file,
      ...integrityOf(entry)
    }
  ];
}

const MODEL_MIN_BYTES = 1024 * 1024;
const DOWNLOAD_MAX_ATTEMPTS = 8;
/** A transfer that delivers nothing for this long is dropped; retry resumes it */
const DOWNLOAD_STALL_MS = 60000;

/** Map electron.net error codes to user-friendly messages */
function describeNetError(err: any): string {
  const msg = String(err?.message || err || '');
  if (/ERR_SSL_PROTOCOL_ERROR|ERR_CERT/i.test(msg)) return 'Ошибка SSL-соединения с HuggingFace';
  if (/ERR_INTERNET_DISCONNECTED|ERR_CONNECTION_/i.test(msg)) return 'Нет соединения — докачка продолжится автоматически';
  if (/ERR_NAME_NOT_RESOLVED/i.test(msg)) return 'DNS не разрешён — проверьте интернет';
  return msg || 'Сетевая ошибка';
}

/** One URL → part file. Resumes from its current size, retries with backoff. */
function downloadOneUrl(opts: {
  url: string;
  partFile: string;
  fallbackBytes: number;
  /** called with a function that aborts this transfer, or null when it settles */
  onAbortable: (abort: (() => void) | null) => void;
  onBytes: (received: number, total: number) => void;
}): Promise<void> {
  const { url, partFile, fallbackBytes, onAbortable, onBytes } = opts;
  return new Promise<void>((resolve, reject) => {
    // A retry scheduled before cancel must not resurrect the download
    let dead = false;
    let retryTimer: NodeJS.Timeout | null = null;
    const attempt = (tryIndex: number): void => {
      if (dead) return;
      if (tryIndex >= DOWNLOAD_MAX_ATTEMPTS) {
        reject(new Error('Скачивание не удалось — проверьте соединение'));
        return;
      }
      const offset = fs.existsSync(partFile) ? fs.statSync(partFile).size : 0;
      let received = offset;
      let total = 0;
      let settled = false;
      let stallTimer: NodeJS.Timeout | null = null;
      let req: Electron.ClientRequest | null = null;
      let stream = fs.createWriteStream(partFile, { flags: offset > 0 ? 'a' : 'w' });
      // A disk error must fail the attempt (retry), not crash the process
      stream.on('error', (err) => retry(err));

      const clearStall = () => {
        if (stallTimer) { clearTimeout(stallTimer); stallTimer = null; }
      };
      const settle = () => {
        settled = true;
        clearStall();
        onAbortable(null);
        try { stream.close(); } catch {}
      };
      const armStall = () => {
        clearStall();
        stallTimer = setTimeout(() => retry(new Error('нет данных 60 с')), DOWNLOAD_STALL_MS);
        stallTimer.unref?.();
      };
      const retry = (err?: any) => {
        if (settled) return;
        settle();
        console.warn('[Model] download retry', tryIndex + 1, describeNetError(err));
        retryTimer = setTimeout(() => attempt(tryIndex + 1), Math.min(30000, 2000 * Math.pow(2, tryIndex)));
      };

      // Cancel must settle right here: net.abort() alone can leave the stream
      // open and the promise pending forever.
      onAbortable(() => {
        if (settled) return;
        dead = true;
        if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
        settle();
        try { req?.abort(); } catch {}
        reject(new Error('Скачивание отменено'));
      });

      try {
        req = net.request({ url, redirect: 'follow' });
        req.setHeader('User-Agent', 'Dictori/1.0');
        if (offset > 0) req.setHeader('Range', `bytes=${offset}-`);
        armStall();

        req.on('response', (response) => {
          const status = response.statusCode || 0;
          if (offset > 0 && status === 200) {
            // Server ignored Range — restart the file
            try { stream.close(); } catch {}
            stream = fs.createWriteStream(partFile, { flags: 'w' });
            stream.on('error', (err) => retry(err));
            received = 0;
          } else if (status < 200 || status >= 300) {
            retry(new Error(`HTTP ${status}`));
            return;
          }
          const lenHeader = parseInt(response.headers['content-length'] as string, 10);
          total = received + (Number.isFinite(lenHeader) && lenHeader > 0 ? lenHeader : fallbackBytes);
          onBytes(received, total);
          armStall();

          response.on('data', (chunk: Buffer) => {
            if (settled) return;
            received += chunk.length;
            stream.write(chunk);
            onBytes(received, total);
            armStall();
          });
          response.on('end', () => {
            if (settled) return;
            stream.end(() => {
              if (settled) return;
              // The server may end the body early without an error — validate size
              const size = fs.existsSync(partFile) ? fs.statSync(partFile).size : 0;
              if (total > 0 && size < total) { retry(new Error('соединение оборвалось')); return; }
              settle();
              resolve();
            });
          });
          response.on('error', retry);
        });
        req.on('error', retry);
        req.end();
      } catch (err) {
        retry(err);
      }
    };
    attempt(0);
  });
}

/** Free bytes on the volume holding `dir` (undefined when the API is unavailable) */
function freeDiskBytes(dir: string): number | undefined {
  try {
    const statfsSync = (fs as any).statfsSync;
    if (typeof statfsSync !== 'function') return undefined;
    const st = statfsSync(dir);
    return Number(st.bavail) * Number(st.bsize);
  } catch {
    return undefined;
  }
}

function sha256File(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(file);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

function formatGB(bytes: number): string {
  return (bytes / 1073741824).toFixed(1);
}

export function downloadModel(
  modelId: string,
  onProgress: (ev: ModelProgressEvent) => void
): { promise: Promise<void>; cancel: () => void } {
  const entry = getCatalogEntry(modelId);
  const files = entry ? modelFileList(entry) : [];
  if (!entry || files.length === 0) {
    return { promise: Promise.reject(new Error(`Unknown model: ${modelId}`)), cancel: () => {} };
  }

  const dir = modelDir(entry);
  fs.mkdirSync(dir, { recursive: true });

  // Precheck disk: a 500 MB download that dies at 99% on a full disk is painful
  const knownBytes = files.reduce((sum, f) => sum + (typeof f.bytes === 'number' ? f.bytes : 0), 0);
  const needed = knownBytes > 0 ? knownBytes : entry.sizeMB * 1048576;
  const free = freeDiskBytes(dir);
  if (free !== undefined && free < needed * 1.1) {
    return {
      promise: Promise.reject(
        new Error(`Недостаточно места на диске: нужно ~${formatGB(needed)} ГБ, свободно ${formatGB(free)} ГБ`)
      ),
      cancel: () => {}
    };
  }

  let cancelled = false;
  let abortCurrent: (() => void) | null = null;
  const cancel = () => {
    cancelled = true;
    abortCurrent?.();
  };

  const promise = (async () => {
    for (let i = 0; i < files.length; i++) {
      if (cancelled) throw new Error('Скачивание отменено');
      const f = files[i];
      const dest = path.join(dir, f.file);
      const partFile = dest + '.part';
      let lastEmit = 0;
      await downloadOneUrl({
        url: f.url,
        partFile,
        fallbackBytes: Math.max(1, Math.round((entry.sizeMB * 1048576) / files.length)),
        onAbortable: (fn) => { abortCurrent = fn; },
        onBytes: (received, total) => {
          const now = Date.now();
          if (now - lastEmit < 250) return;
          lastEmit = now;
          const frac = total > 0 ? received / total : 0;
          onProgress({
            modelId,
            state: 'downloading',
            percent: Math.min(99.5, Math.round(((i + frac) / files.length) * 1000) / 10),
            receivedMB: Math.round((received / 1048576) * 10) / 10
          });
        }
      });
      // Integrity: the catalog may carry the exact size and SHA-256 of the artifact
      let problem = '';
      const size = fs.existsSync(partFile) ? fs.statSync(partFile).size : 0;
      if (typeof f.bytes === 'number' && size !== f.bytes) {
        problem = `размер ${size} вместо ${f.bytes}`;
      } else if (f.sha256) {
        const digest = await sha256File(partFile);
        if (digest.toLowerCase() !== f.sha256.toLowerCase()) problem = 'контрольная сумма не совпала';
      }
      // A broken artifact is worse than none: never move it into place
      if (problem) {
        try { fs.unlinkSync(partFile); } catch {}
        throw new Error(`Файл модели повреждён (${problem}). Скачайте ещё раз.`);
      }

      if (f.gz) {
        // Unpack in place: the engine expects the plain .tzf / .onnx names
        fs.writeFileSync(dest, gunzipSync(fs.readFileSync(partFile)));
        fs.unlinkSync(partFile);
      } else {
        fs.renameSync(partFile, dest);
      }
    }
    onProgress({ modelId, state: 'done', percent: 100 });
  })();

  return { promise, cancel };
}

export function removeModel(modelId: string): void {
  // Custom models: unregister only — never delete a user-owned folder
  if (findCustomModel(modelId)) {
    unregisterCustomModel(modelId);
    return;
  }
  const entry = getCatalogEntry(modelId);
  if (!entry) throw new Error(`Unknown model: ${modelId}`);
  const dir = modelDir(entry);
  const modelsDir = getModelsDir();
  // Guard: never delete anything outside the models directory
  if (!path.resolve(dir).startsWith(path.resolve(modelsDir))) {
    throw new Error('Refusing to delete outside models dir');
  }
  fs.rmSync(dir, { recursive: true, force: true });
}
