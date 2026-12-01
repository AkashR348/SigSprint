import type { Draft } from './bank';
import { checkDraft, normalise, shuffleChoices, stemKey } from './check';

const passage =
  'A prescription for a controlled substance listed in Schedule II may not be refilled. Prescriptions for Schedule III or IV substances may be refilled up to five times within six months after the date of issue.';

const good: Draft = {
  stem: 'How many times may a Schedule II prescription be refilled?',
  choices: ['No refills', 'One refill', 'Five refills', 'Two refills'],
  answer: 0,
  explanation: 'A Schedule II prescription may not be refilled.',
  quote: 'A prescription for a controlled substance listed in Schedule II may not be refilled.',
};
const none = new Set<string>();

test('a sound draft passes', () => {
  expect(checkDraft(good, passage, none)).toBeNull();
});

test('a quote must be in the source word for word', () => {
  expect(checkDraft({ ...good, quote: 'Schedule II prescriptions can never be refilled at all.' }, passage, none)).toBe('quote');
  expect(checkDraft({ ...good, quote: 'may not be' }, passage, none)).toBe('quote');
});

test('a quote still matches across line breaks, case and curly quotes', () => {
  expect(checkDraft({ ...good, quote: 'listed in schedule II\n  may not be refilled' }, passage, none)).toBeNull();
  expect(normalise('“Rx”  it’s')).toBe('"rx" it\'s');
});

test.each([
  ['three choices', { choices: ['No refills', 'One refill', 'Five refills'] }],
  ['two choices alike', { choices: ['No refills', 'no  refills', 'Five refills', 'Two refills'] }],
  ['an answer outside the choices', { answer: 4 }],
  ['an answer that is not whole', { answer: 0.5 }],
  ['an empty choice', { choices: ['No refills', ' ', 'Five refills', 'Two refills'] }],
  ['a stem too short to be a question', { stem: 'Refills?' }],
  ['no explanation', { explanation: '' }],
])('%s is the wrong shape', (_, change) => {
  expect(checkDraft({ ...good, ...change }, passage, none)).toBe('shape');
});

test('a catch-all choice is dropped', () => {
  expect(checkDraft({ ...good, choices: ['No refills', 'One refill', 'Five refills', 'None of the above'] }, passage, none)).toBe('catchAll');
  expect(checkDraft({ ...good, choices: ['No refills', 'One refill', 'Five refills', 'Both A and B'] }, passage, none)).toBe('catchAll');
});

test('the answer may be the longest choice by two letters and no more', () => {
  const by = (answer: string) => checkDraft({ ...good, choices: [answer, 'One refill', 'Five refills', 'Two refills'] }, passage, none);
  expect(by('No refills at.')).toBeNull();
  expect(by('No refills at a')).toBe('longest');
});

test('a stem the bank already holds is a duplicate, whatever its case and punctuation', () => {
  const taken = new Set([stemKey('how many times may a schedule II prescription be refilled')]);
  expect(checkDraft(good, passage, taken)).toBe('duplicate');
});

test('shuffling moves the answer with its choice', () => {
  const rolls = [0.1, 0.9, 0.4];
  const shuffled = shuffleChoices(good, () => rolls.shift() ?? 0);
  expect([...shuffled.choices].sort()).toEqual([...good.choices].sort());
  expect(shuffled.choices).not.toEqual(good.choices);
  expect(shuffled.choices[shuffled.answer]).toBe('No refills');
});
