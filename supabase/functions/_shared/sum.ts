import type { Draft } from './bank.ts';

export type SumDropReason = 'sumShape' | 'sumNumbers' | 'sumChoices' | 'sumAnswer';

// What a sum may use without a line of the label: metric prefixes, percent, minutes, hours and days. No household
// measure and no pounds to kilograms: neither has a source this bank may cite.
export const SUM_CONSTANTS: readonly number[] = [1000, 100, 60, 24, 7];

const MAX_SUM = 120;
const SUM_TEXT = /^[\d\s.+\-*/()]+$/;
const DIGITS = /\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?/g;
const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const WORD = new RegExp(`\\b(${WORDS.join('|')}|once|twice)\\b`, 'gi');

/** Whether two amounts are the same number, whatever arithmetic left in the last place. */
export function sameNumber(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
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
  const unit = choice.replace(found[0], ' ').replace(/\s+/g, ' ').trim().toLowerCase().replace(/s$/, '');
  return { value: Number(found[0].replace(/,/g, '')), unit };
}

/**
 * Why a calculation draft is dropped, or null. Its sum may use only numbers the stem gives and `SUM_CONSTANTS`,
 * must use one its quote holds, and must come to the answer exactly.
 */
export function checkSum(draft: Draft): SumDropReason | null {
  const value = typeof draft.sum === 'string' ? evaluate(draft.sum) : null;
  if (value === null || value <= 0 || !/[+\-*/]/.test(draft.sum ?? '')) return 'sumShape';
  const used = numbersIn(draft.sum ?? '');
  const quoted = numbersIn(draft.quote);
  // The stem must give the label's figure too: a student is asked to work a sum, not to recall a label.
  const given = [...numbersIn(draft.stem), ...SUM_CONSTANTS];
  if (!used.every((n) => given.some((g) => sameNumber(g, n)))) return 'sumNumbers';
  if (!used.some((n) => quoted.some((q) => sameNumber(q, n)))) return 'sumNumbers';
  const amounts = draft.choices.map(amount);
  if (amounts.some((a) => a === null || a.unit !== amounts[0]?.unit)) return 'sumChoices';
  const values = amounts.map((a) => a!.value);
  if (values.some((v, i) => values.some((w, j) => i < j && sameNumber(v, w)))) return 'sumChoices';
  return sameNumber(values[draft.answer], value) ? null : 'sumAnswer';
}
