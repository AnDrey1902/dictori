import { ModelCatalogEntry } from './types';

/**
 * Shared catalog of local speech models (renderer + main process).
 * Single engine, bundled with the app, no Python:
 *  - transcribe.cpp → gguf/ggml models via bundled transcribe.dll
 *    (worker thread, model stays in RAM). Whisper-family models are
 *    pinned to CPU — the Vulkan backend mis-decodes that model family.
 * All models are single files downloaded straight from HuggingFace.
 */
export const MODEL_CATALOG: ModelCatalogEntry[] = [
  {
    id: 'gigaam-v3-q5',
    name: 'GigaAM v3 RNNT (Q5_K_M)',
    engine: 'transcribe.cpp',
    huggingfaceId: 'handy-computer/gigaam-v3-e2e-rnnt-gguf',
    hfFile: 'gigaam-v3-e2e-rnnt-Q5_K_M.gguf',
    bytes: 206392736,
    sha256: '0f5969b05f7e196e8922e243c64963132025a5ae7ec2f83d028ae120d201594f',
    languages: ['ru'],
    sizeMB: 207,
    description: 'Только русский: топ-точность с пунктуацией, очень быстрая (Vulkan). Украинский не поддерживается — для него выберите Parakeet. Отдельные английские слова распознаёт, но полный английский — нет.',
    requires: 'transcribe.cpp'
  },
  {
    id: 'parakeet-ultra-q5',
    name: 'Parakeet Ultra (Q5_K_M)',
    engine: 'transcribe.cpp',
    huggingfaceId: 'handy-computer/parakeet-ultra-gguf',
    hfFile: 'parakeet-ultra-Q5_K_M.gguf',
    bytes: 549800864,
    sha256: 'f6e3d8172547a3bb468e92ff395696e6d2e0371a9e52690a27741b4e8561c997',
    languages: ['ru', 'uk', 'multi'],
    sizeMB: 550,
    description: 'Новое поколение Parakeet: мультиязычная (25 европейских языков, вкл. русский и украинский), ниже ошибок, с пунктуацией. Выбор для украинского. Длинные записи режет по VAD на сегменты до 30 с. Работает на GPU (Vulkan).',
    requires: 'transcribe.cpp'
  },
  {
    id: 'whisper-large-v3-turbo-q4',
    name: 'Whisper Large v3 Turbo (Q4_K_M)',
    engine: 'transcribe.cpp',
    huggingfaceId: 'handy-computer/whisper-large-v3-turbo-gguf',
    hfFile: 'whisper-large-v3-turbo-Q4_K_M.gguf',
    bytes: 536069696,
    sha256: 'c6e172d0074f0fa9440b88247854b50643cd4bb58b8515c797bbed16d858c7df',
    languages: ['multi'],
    sizeMB: 536,
    description: 'Классика Whisper в компактном GGUF: ~100 языков и режим перевода, максимум точности. CPU-only: Vulkan-бэкенд искажает whisper-модели.',
    requires: 'transcribe.cpp'
  },
  {
    id: 'whisper-small-q6',
    name: 'Whisper Small (Q6_K)',
    engine: 'transcribe.cpp',
    huggingfaceId: 'handy-computer/whisper-small-gguf',
    hfFile: 'whisper-small-Q6_K.gguf',
    bytes: 212107328,
    sha256: '4d14215a972101fff787fc59e30b908ee511c725600317e02c9032cb8799f32d',
    languages: ['multi'],
    sizeMB: 212,
    description: 'Мультиязычная (~99 языков) на едином движке transcribe.cpp. CPU-only: Vulkan-бэкенд искажает whisper-модели. Компактный вариант для слабых ПК.',
    requires: 'transcribe.cpp'
  }
];

/**
 * Pinned upstream commit: models must not drift silently under the catalog's
 * size/WER figures. Bump it together with the sha256/bytes below.
 */
const TINYASR_COMMIT = 'fd5849b95a9bc7512f0c834158451aae219191fe';
const TINYASR_BASE = `https://raw.githubusercontent.com/dkaraush/tinyasr/${TINYASR_COMMIT}/models`;

MODEL_CATALOG.push({
  id: 'tinyasr-en-ru-uk',
  name: 'tinyasr en-ru-uk (63M)',
  engine: 'tinyasr',
  hfFile: 'en-ru-uk.tzf',
  files: [
    {
      url: `${TINYASR_BASE}/en-ru-uk.tzf.gz`,
      file: 'en-ru-uk.tzf',
      gz: true,
      bytes: 33400935,
      sha256: '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53'
    },
    {
      url: `${TINYASR_BASE}/silero_vad.onnx.gz`,
      file: 'silero_vad.onnx',
      gz: true,
      bytes: 1936861,
      sha256: '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13'
    },
    {
      url: `${TINYASR_BASE}/tinypar.tpar.gz`,
      file: 'tinypar.tpar',
      gz: true,
      bytes: 714848,
      sha256: 'e8b35212b43fd673de7fd86ced813fe44a2b126132a52b1c394d227e04917f4c'
    }
  ],
  languages: ['ru', 'en', 'uk'],
  sizeMB: 35,
  description: 'Английский, русский и украинский в одной крошечной модели (63M, ~46 МБ в RAM). WER: ru 5.5 / uk 6.1 / en 7.6 (FLEURS). Своя пунктуация, таймстемпы и абзацы в длинных диктовках (tinypar), работает на CPU.',
  requires: 'tinyasr'
});
