import type { Draft } from './bank.ts';

export type SumDropReason = 'sumShape' | 'sumWriting' | 'sumUnits' | 'sumNumbers' | 'sumFigure' | 'sumChoices' | 'sumAnswer';

// What a sum may use without a line of the label: metric prefixes, percent, minutes, hours and days. No household
// measure and no pounds to kilograms: neither has a source this bank may cite.
export const SUM_CONSTANTS: readonly number[] = [1000, 100, 60, 24, 7];

const MAX_SUM = 120;
const SUM_TEXT = /^[\d\s.+\-*/()]+$/;
const DIGITS = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const WORD = new RegExp(`\\b(${WORDS.join('|')}|once|twice)\\b`, 'gi');

// "1.0 mg" is read as 10 mg when the point is missed, and ".5 mL" as 5 mL: neither is ever written.
const TRAILING_ZERO = /\d\.\d*0(?!\d)/;
const NAKED_POINT = /(^|[^\d])\.\d/;
const THREE_PLACES = /\.\d{3,}/;
const FIGURE = /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(%|[a-zA-Z\u00b5]+(?:\/[a-zA-Z\u00b5]+)*)/g;
// A time is how often or how long, and stands beside a label's dose in most sentences.
const TIMES = ['hour', 'hr', 'h', 'day', 'd', 'week', 'wk', 'minute', 'min', 'month', 'year'];

// Things that are counted, never divided. A tablet is not here: half a scored tablet is a real dose,
// so a tablet is counted in halves.
const WHOLE_ONLY = [
  'inhalation', 'puff', 'spray', 'actuation', 'capsule', 'patch', 'inhaler', 'dose', 'refill',
  'vial', 'pen', 'syringe', 'suppository', 'packet', 'lozenge',
];

const HALVED = ['tablet', 'tab'];
// What a label says where a tablet may be halved; "not scored" and "unscored" say the opposite.
const NOT_SCORED = /\b(?:not|non|un)[- ]?scored\b/gi;
// "Half" counts only beside a tablet: "half-life" and "reduce the dose by half" say nothing of splitting one.
const MAY_HALVE =
  /\bscored\b|\u00bd|\b(?:one[- ])?half(?: of)? (?:an? |one |the )?(?:[\w.-]+ ){0,3}tab(?:let)?s?\b|\btab(?:let)?s? (?:may|can|should) be (?:split|broken|divided|halved)\b|\binto halves\b|\bhalf[- ]tab(?:let)?s?\b/i;

export type Figure = { value: number; unit: string };

/** One of a unit's words in the singular: "patches" is "patch", "suppositories" is "suppository", "mg" is "mg". */
function singular(word: string): string {
  if (word.length <= 2) return word;
  if (word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (/(ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  return word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
}

/** Each number that carries a unit, such as 20 mg/kg/day or 8 hours. "250 mg/5 mL" is 250 mg and 5 mL. */
export function figuresIn(text: string): Figure[] {
  return [...text.matchAll(FIGURE)].map((m) => ({
    value: Number(m[1].replace(/,/g, '')),
    unit: m[2].toLowerCase().split('/').map(singular).join('/'),
  }));
}

// Measures with no source the bank may cite for the figure the exam uses.
const NO_SOURCE = /\b(tsp|teaspoons?|tbsp|tablespoons?|oz|ounces?|lbs?|pounds?|cups?|pints?|quarts?|gallons?|grains?)\b/i;

/** Whether two amounts are the same number, whatever arithmetic left in the last place. Amounts have two decimal places at most. */
export function sameNumber(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-6;
}

/** Every number a text states, in figures ("1,000", "2.5") or in words up to twelve ("twice" is 2). */
export function numbersIn(text: string): number[] {
  const figures = (text.match(DIGITS) ?? []).map((n) => Number(n.replace(/,/g, '')));
  const words = (text.match(WORD) ?? []).map((w) => {
    const word = w.toLowerCase();
    return word === 'once' ? 1 : word === 'twice' ? 2 : WORDS.indexOf(word) + 1;
  });
  return [...figures, ...words];
}

/** The value of a sum of plain numbers, + - * / and brackets, or null if it is anything else. Nothing is run as code. */
export function evaluate(sum: string): number | null {
  if (typeof sum !== 'string' || sum.length > MAX_SUM || !SUM_TEXT.test(sum)) return null;
  const tokens = sum.match(/\d+(?:\.\d+)?|[+\-*/()]|\S/g) ?? [];
  let at = 0;
  const factor = (): number => {
    const token = tokens[at++];
    if (token === '(') {
      const inside = terms();
      if (tokens[at++] !== ')') return NaN;
      return inside;
    }
    return token !== undefined && /^\d/.test(token) ? Number(token) : NaN;
  };
  const products = (): number => {
    let value = factor();
    while (tokens[at] === '*' || tokens[at] === '/') value = tokens[at++] === '*' ? value * factor() : value / factor();
    return value;
  };
  function terms(): number {
    let value = products();
    while (tokens[at] === '+' || tokens[at] === '-') value = tokens[at++] === '+' ? value + products() : value - products();
    return value;
  }
  const value = terms();
  return at === tokens.length && Number.isFinite(value) ? value : null;
}

/** The one number a choice states and the unit around it, or null if it states none or several. */
export function amount(choice: string): { value: number; unit: string } | null {
  const found = choice.match(DIGITS) ?? [];
  if (found.length !== 1) return null;
  // "1 tablet" and "2 tablets" are one unit.
  const unit = choice.replace(found[0], ' ').toLowerCase().split(/\s+/).filter((word) => word !== '').map(singular).join(' ');
  return { value: Number(found[0].replace(/,/g, '')), unit };
}

/**
 * Why a calculation draft is dropped, or null. Its sum may use only numbers the stem gives and `SUM_CONSTANTS`,
 * must use a figure the stem states as its quote does, and must come to the answer exactly.
 */
export function checkSum(draft: Draft, passage: string): SumDropReason | null {
  const value = typeof draft.sum === 'string' ? evaluate(draft.sum) : null;
  if (value === null || value <= 0 || !/[+\-*/]/.test(draft.sum ?? '')) return 'sumShape';
  const shown = [draft.stem, draft.explanation, ...draft.choices];
  if (shown.some((text) => TRAILING_ZERO.test(text) || NAKED_POINT.test(text))) return 'sumWriting';
  if (shown.some((text) => NO_SOURCE.test(text))) return 'sumUnits';
  const used = numbersIn(draft.sum ?? '');
  // The stem must give the label's figure too: a student is asked to work a sum, not to recall a label.
  const given = [...numbersIn(draft.stem), ...SUM_CONSTANTS];
  if (!used.every((n) => given.some((g) => sameNumber(g, n)))) return 'sumNumbers';
  // The label's figure is its dose where the quote holds one: "every 8 hours" in both must not carry a
  // stem that states another dose. A time that is one of the constants ("in 24 hours") is never the
  // figure, since any sum may use it; a dose of 100 mg is a dose like any other.
  const quoted = figuresIn(draft.quote);
  const isTime = (q: Figure) => q.unit.split('/').every((part) => TIMES.includes(part));
  const doses = quoted.filter((q) => !isTime(q));
  const times = quoted.filter((q) => isTime(q) && !SUM_CONSTANTS.includes(q.value));
  const stated = figuresIn(draft.stem);
  const carried = (doses.length > 0 ? doses : times).filter(
    (q) => stated.some((s) => s.unit === q.unit && sameNumber(s.value, q.value)) && used.some((n) => sameNumber(n, q.value)),
  );
  if (carried.length === 0) return 'sumFigure';
  const amounts = draft.choices.map(amount);
  if (amounts.some((a) => a === null || a.unit === '' || a.unit !== amounts[0]?.unit)) return 'sumChoices';
  // A minus sign would be read past, and no amount dispensed is below zero.
  if (draft.choices.some((c) => THREE_PLACES.test(c) || /[-\u2212\u2013]\s*\d/.test(c))) return 'sumChoices';
  const values = amounts.map((a) => a!.value);
  // Nobody takes 1.2 inhalations or 0.3 tablet: a choice like that gives itself away as wrong.
  // What is counted is named before any "per" or "in": "oral inhalations in all", but not "mL per dose".
  const counted = amounts[0]!.unit.split(/ (?:per|in|a|an|each|every|for|of) /)[0].split(' ');
  const step = counted.some((word) => WHOLE_ONLY.includes(word)) ? 1 : counted.some((word) => HALVED.includes(word)) ? 0.5 : null;
  if (step !== null && !values.every((v) => Number.isInteger(v / step))) return 'sumChoices';
  // Part of a tablet is the answer only where the passage says a tablet may be halved.
  if (step === 0.5 && !Number.isInteger(values[draft.answer]) && !MAY_HALVE.test(passage.replace(NOT_SCORED, ''))) return 'sumChoices';
  if (values.some((v, i) => values.some((w, j) => i < j && sameNumber(v, w)))) return 'sumChoices';
  return sameNumber(values[draft.answer], value) ? null : 'sumAnswer';
}
