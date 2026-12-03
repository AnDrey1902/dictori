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
    languages: ['ru'],
    sizeMB: 207,
    description: 'Только русский: топ-точность с пунктуацией, очень быстрая (Vulkan). Украинский не поддерживается — для него выберите Parakeet. Отдельные английские слова распознаёт, но полный английский — нет.',
    requires: 'transcribe.cpp'
  },
  {
    id: 'parakeet-v3-q5',
    name: 'Parakeet TDT v3 (Q5_K_M)',
    engine: 'transcribe.cpp',
    huggingfaceId: 'handy-computer/parakeet-tdt-0.6b-v3-gguf',
    hfFile: 'parakeet-tdt-0.6b-v3-Q5_K_M.gguf',
    languages: ['ru', 'uk', 'multi'],
    sizeMB: 549,
    description: 'Мультиязычная (25 европейских языков, вкл. русский и украинский), с пунктуацией. Выбор для украинского. Очень быстрая — работает на GPU (Vulkan).',
    requires: 'transcribe.cpp'
  },
  {
    id: 'whisper-large-v3-turbo-q4',
    name: 'Whisper Large v3 Turbo (Q4_K_M)',
    engine: 'transcribe.cpp',
    huggingfaceId: 'handy-computer/whisper-large-v3-turbo-gguf',
    hfFile: 'whisper-large-v3-turbo-Q4_K_M.gguf',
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
    languages: ['multi'],
    sizeMB: 212,
    description: 'Мультиязычная (~99 языков) на едином движке transcribe.cpp. CPU-only: Vulkan-бэкенд искажает whisper-модели. Компактный вариант для слабых ПК.',
    requires: 'transcribe.cpp'
  }
];

const TINYASR_BASE = 'https://raw.githubusercontent.com/dkaraush/tinyasr/main/models';

MODEL_CATALOG.push({
  id: 'tinyasr-en-ru-uk',
  name: 'tinyasr en-ru-uk (63M)',
  engine: 'tinyasr',
  hfFile: 'en-ru-uk.tzf',
  files: [
    { url: `${TINYASR_BASE}/en-ru-uk.tzf.gz`, file: 'en-ru-uk.tzf', gz: true },
    { url: `${TINYASR_BASE}/silero_vad.onnx.gz`, file: 'silero_vad.onnx', gz: true }
  ],
  languages: ['ru', 'en', 'uk'],
  sizeMB: 34,
  description: 'Английский, русский и украинский в одной крошечной модели (63M, ~46 МБ в RAM). WER: ru 5.5 / uk 6.1 / en 7.6 (FLEURS). Своя пунктуация и таймстемпы, работает на CPU.',
  requires: 'tinyasr'
});

export function getCatalogEntry(modelId: string): ModelCatalogEntry | undefined {
  return MODEL_CATALOG.find((m) => m.id === modelId);
}
