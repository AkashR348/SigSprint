import type { Draft } from './bank.ts';

export type DropReason = 'shape' | 'catchAll' | 'quote' | 'longest' | 'duplicate';

const MIN_QUOTE = 20;
// Mirrors `starterQuestions.test.ts`: the answer may not be the longest choice by more than this.
const LONGEST_BY = 2;

/** Lower case, straight quotes and single spaces, so a quote matches its source across line breaks. */
export function normalise(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Letters and digits only; the database builds the same key for its unique index. */
export function stemKey(stem: string): string {
  return stem.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function isText(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.length <= max;
}

/** Why a draft is dropped, or null if it passes every check code can make. */
export function checkDraft(draft: Draft, passage: string, taken: ReadonlySet<string>): DropReason | null {
  if (!isText(draft.stem, 15, 400) || !isText(draft.explanation, 1, 600) || typeof draft.quote !== 'string') return 'shape';
  if (!Array.isArray(draft.choices) || draft.choices.length !== 4) return 'shape';
  if (!draft.choices.every((c) => isText(c, 1, 160))) return 'shape';
  if (new Set(draft.choices.map(normalise)).size !== 4) return 'shape';
  if (!Number.isInteger(draft.answer) || draft.answer < 0 || draft.answer > 3) return 'shape';
  if (draft.choices.some((c) => /\b(all|none|both) of the above\b|\bboth [a-d] and [a-d]\b/i.test(c))) return 'catchAll';
  const quote = normalise(draft.quote);
  if (quote.length < MIN_QUOTE || !normalise(passage).includes(quote)) return 'quote';
  const others = draft.choices.filter((_, i) => i !== draft.answer).map((c) => c.length);
  if (draft.choices[draft.answer].length > Math.max(...others) + LONGEST_BY) return 'longest';
  if (taken.has(stemKey(draft.stem))) return 'duplicate';
  return null;
}

/** The draft with its choices in a new order, so the answer's place is never the writer's habit. */
export function shuffleChoices(draft: Draft, random: () => number): Draft {
  const order = [0, 1, 2, 3];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return { ...draft, choices: order.map((i) => draft.choices[i]), answer: order.indexOf(draft.answer) };
}
