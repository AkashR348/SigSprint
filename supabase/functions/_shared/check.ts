import type { Draft } from './bank.ts';

export type DropReason = 'shape' | 'catchAll' | 'letterRef' | 'negative' | 'barred' | 'quote' | 'longest' | 'uneven' | 'duplicate';

// Marijuana's schedule in the rule and in what students are taught do not agree, so the bank asks nothing on it.
const BARRED = /\bmari[hj]uana\b|\bcannabis\b/i;

const MIN_QUOTE = 20;
// Mirrors `starterQuestions.test.ts`: the answer may not be the longest choice by more than this.
export const LONGEST_BY = 2;
// A choice this many times the shortest, and this many letters longer, stands out whichever it is.
export const UNEVEN_TIMES = 2.5;
export const UNEVEN_LETTERS = 25;

const CATCH_ALL = /\b(all|none|both|neither) of (the above|these|those|the (choices|answers|options))\b|\bboth [a-d] and [a-d]\b/i;
// A stem that asks for the wrong one: right only by what a list leaves out, which no source line proves.
const SHOUTED = ['NOT', 'EXCEPT', 'LEAST'];
const VERB = '(is|are|was|were|does|do|would|should|can|may|must)';
const NEGATIVE_PHRASE = new RegExp(
  `\\bwhich( one)?( of (the following|these))?( [\\w-]+){0,3}? ${VERB}( [\\w-]+){0,3}? not\\b` +
    '|\\ball of (the following|these)\\b[^?]*\\bexcept\\b|\\bexcept which\\b|\\ball but\\b|\\b(is|are) (false|incorrect|untrue)\\b' +
    '|\\b(which|what) [^?]*\\bleast (likely|appropriate|accurate|correct)\\b',
  'i',
);
const ALL_CAPS = /^[A-Z]{2,}$/;

/** Whether a stem asks for the exception. A capital NOT among capitals is label text ("DO NOT CRUSH"), not emphasis. */
export function asksNegative(stem: string): boolean {
  const words = stem.split(/[^A-Za-z]+/);
  const label = (i: number) => words[i] === 'NOT' && (ALL_CAPS.test(words[i - 1] ?? '') || ALL_CAPS.test(words[i + 1] ?? ''));
  const shouted = words.some((w, i) => SHOUTED.includes(w) && !label(i));
  return shouted || NEGATIVE_PHRASE.test(stem);
}

// A whole choice such as "A and C" or "B & D only".
const LETTER_PAIR = /^\(?[A-D]\)? ?(and|or|&) ?\(?[A-D]\)?( only)?\.?$/;
// "Choice B", "option (C)", "the first choice", or a sentence opening "B is correct". Capitals only, so "answer a patient" passes.
const LETTER_REF = /\b([Cc]hoice|[Oo]ption|[Aa]nswer)s? \(?[A-D]\b|\b(first|second|third|fourth|last) (choice|option|answer)\b|(^|[.;:!?] )[A-D] is (correct|right|incorrect|wrong)\b/;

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
  // Strip, then lower case, in the database's order: lower-casing first can turn other letters into ASCII.
  return stem.replace(/[^a-zA-Z0-9]+/g, '').toLowerCase();
}

/** A choice without case, spacing or the punctuation around it, so "No refills." is "No refills". */
function choiceKey(choice: string): string {
  return normalise(choice).replace(/^[\s"'(]+|[\s"').,;:!?]+$/g, '');
}

// Control, zero-width, text-direction, variation and tag characters: a reader checking a question cannot see them.
// `src/lib/bankFetch.ts` refuses the same set on the phone; `check.test.ts` holds the two together.
export const UNSEEN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u034F\u0600-\u0605\u061C\u06DD\u070F\u08E2\u115F\u1160\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB]|\uD834[\uDD73-\uDD7A]|\uDB40[\uDC00-\uDC7F]/;

function isText(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.length <= max && !UNSEEN.test(value);
}

/** Why a draft is dropped, or null if it passes every check code can make. */
export function checkDraft(draft: Draft, passage: string, taken: ReadonlySet<string>): DropReason | null {
  if (!isText(draft.stem, 15, 400) || !isText(draft.explanation, 1, 600) || typeof draft.quote !== 'string') return 'shape';
  if (!Array.isArray(draft.choices) || draft.choices.length !== 4) return 'shape';
  if (!draft.choices.every((c) => isText(c, 1, 160))) return 'shape';
  if (new Set(draft.choices.map(choiceKey)).size !== 4) return 'shape';
  if (!Number.isInteger(draft.answer) || draft.answer < 0 || draft.answer > 3) return 'shape';
  if (draft.choices.some((c) => CATCH_ALL.test(c) || LETTER_PAIR.test(c.trim()))) return 'catchAll';
  // The choices are shuffled after this, so a letter or a place would point at the wrong one.
  if ([draft.stem, draft.explanation].some((text) => LETTER_REF.test(text))) return 'letterRef';
  if (asksNegative(draft.stem)) return 'negative';
  if ([draft.stem, ...draft.choices, draft.explanation].some((text) => BARRED.test(text))) return 'barred';
  const quote = normalise(draft.quote);
  if (quote.length < MIN_QUOTE || !normalise(passage).includes(quote)) return 'quote';
  const others = draft.choices.filter((_, i) => i !== draft.answer).map((c) => c.length);
  if (draft.choices[draft.answer].length > Math.max(...others) + LONGEST_BY) return 'longest';
  const lengths = draft.choices.map((c) => c.length);
  const [shortest, longest] = [Math.min(...lengths), Math.max(...lengths)];
  if (longest > shortest * UNEVEN_TIMES && longest - shortest > UNEVEN_LETTERS) return 'uneven';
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
