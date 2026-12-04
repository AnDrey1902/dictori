import { storage } from './storage';

/**
 * Prompt-terms for speech engines (cloud Whisper and local whisper.cpp).
 * Built from the user dictionary; short on purpose (Whisper keeps only
 * n_text_ctx/2 prompt tokens, a long list would be truncated anyway).
 */
export function buildSttPrompt(language?: string): string | undefined {
  const terms = storage.getDictionary()
    .slice(0, 10)
    .map((d) => d.word)
    .filter(Boolean)
    .join(', ');
  if (!terms) return undefined;
  const prefix = language === 'en' ? 'English speech:' : !language || language === 'auto' ? 'Speech terms:' : 'Русская речь:';
  return `${prefix} ${terms}`;
}
