import { storage, LearningCandidate } from './storage';

/**
 * Turns repeated corrections into snippets ("what was heard" -> "what was meant").
 *
 * The signal is deliberately weak: only dictations where the raw recognition and
 * the final text have the same word count and differ in exactly one word count as
 * evidence. Rules, filler removal and rewrites change the word sequence and are
 * ignored, so the learned list stays small enough to be reviewed by hand.
 */

const REQUIRED_HITS = 2;
const MAX_LEARNED = 60;
const MIN_WORD_LENGTH = 3;
const MAX_WORD_LENGTH = 32;

const SKIP_WORDS = new Set([
  'это', 'этот', 'эта', 'как', 'так', 'что', 'чтобы', 'когда', 'если', 'уже', 'ещё', 'еще',
  'есть', 'был', 'была', 'было', 'были', 'будет', 'можно', 'нужно', 'надо', 'очень',
  'тогда', 'потом', 'там', 'тут', 'здесь', 'вот', 'или', 'для', 'при', 'без', 'через',
  'the', 'and', 'that', 'this', 'with', 'for', 'but', 'you', 'are', 'was', 'were'
]);

function words(text: string): string[] {
  return text.normalize('NFC').match(/\p{L}[\p{L}'’-]*/gu) ?? [];
}

function learnable(word: string): boolean {
  return word.length >= MIN_WORD_LENGTH && word.length <= MAX_WORD_LENGTH && !SKIP_WORDS.has(word.toLowerCase());
}

function rememberCandidate(candidate: LearningCandidate): void {
  const candidates = storage.getLearning();
  const index = candidates.findIndex((c) => c.from === candidate.from && c.to === candidate.to);
  const next = candidates.slice();
  if (index === -1) next.push(candidate);
  else next[index] = candidate;
  storage.saveLearning(next);
}

/** Returns the learned snippet trigger when a correction was promoted, else null. */
export function learnDictionaryFromCorrection(rawText: string, finalText: string): string | null {
  const raw = words(rawText);
  const final = words(finalText);
  if (raw.length < 2 || raw.length !== final.length) return null;

  let changes = 0;
  let from = '';
  let to = '';
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === final[i]) continue;
    changes++;
    if (changes > 1) return null;
    from = raw[i];
    to = final[i];
  }
  if (changes !== 1) return null;

  // Sentence capitalisation is a rule, not a correction.
  if (raw[0] === from) return null;
  if (from.toLowerCase() === to.toLowerCase()) return null;
  if (!learnable(from) || !learnable(to)) return null;

  // Already covered by the user's dictionary: that fix is applied by rules on
  // every dictation, so a snippet would only duplicate it.
  const dictionary = storage.getDictionary();
  if (dictionary.some((w) => [from.toLowerCase(), to.toLowerCase()].includes(w.word.trim().toLowerCase()))) return null;

  const candidates = storage.getLearning();
  const existing = candidates.find((c) => c.from === from && c.to === to);
  // Taught earlier and the snippet is gone now — the user deleted it, do not resurrect.
  if (existing?.learned) return null;
  const hits = (existing?.hits ?? 0) + 1;
  if (hits < REQUIRED_HITS) {
    rememberCandidate({ from, to, hits });
    return null;
  }

  const snippets = storage.getSnippets();
  const trigger = from.toLowerCase();
  const knownTrigger = snippets.some((s) => s.trigger.trim().toLowerCase() === trigger);
  const learnedCount = snippets.filter((s) => s.learned).length;
  if (knownTrigger) {
    rememberCandidate({ from, to, hits, learned: true });
    return null;
  }
  if (learnedCount >= MAX_LEARNED) {
    storage.saveLearning(candidates.filter((c) => c !== existing));
    return null;
  }

  const description = storage.getSettings().uiLanguage === 'en' ? 'auto' : 'авто';
  storage.saveSnippets([
    ...snippets,
    { id: `learned-${Date.now()}`, trigger, replacement: to, description, learned: true }
  ]);
  rememberCandidate({ from, to, hits, learned: true });
  console.log(`[Learning] «${from}» -> «${to}» добавлено в сниппеты`);
  return trigger;
}
