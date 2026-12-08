import { readFileSync } from 'fs';
import { join } from 'path';

import type { Draft } from './bank.ts';
import { asksNegative, checkDraft, normalise, shuffleChoices, stemKey, UNSEEN } from './check.ts';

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

test('a draft about marijuana is dropped, in its stem, a choice or its explanation', () => {
  expect(checkDraft({ ...good, stem: 'Which schedule is marijuana in under federal rules?' }, passage, none)).toBe('barred');
  expect(checkDraft({ ...good, stem: 'Which schedule is Marihuana extract placed in?' }, passage, none)).toBe('barred');
  expect(checkDraft({ ...good, choices: ['No refills', 'One refill', 'Cannabis only', 'Two refills'] }, passage, none)).toBe('barred');
  expect(checkDraft({ ...good, explanation: `${good.explanation} Marijuana, by contrast, is in schedule I.` }, passage, none)).toBe('barred');
});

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
  ['two choices alike but for a full stop', { choices: ['No refills', 'No refills.', 'Five refills', 'Two refills'] }],
  ['an answer outside the choices', { answer: 4 }],
  ['an answer that is not whole', { answer: 0.5 }],
  ['an empty choice', { choices: ['No refills', ' ', 'Five refills', 'Two refills'] }],
  ['a stem too short to be a question', { stem: 'Refills?' }],
  ['no explanation', { explanation: '' }],
  ['a text-direction character in the stem', { stem: `${good.stem}\u202E` }],
  ['an Arabic letter mark in the stem', { stem: `${good.stem}\u061C` }],
  ['a Hangul filler in the stem', { stem: `${good.stem}\u3164` }],
  ['a tag character in the stem', { stem: `${good.stem}\u{E0041}` }],
  ['a variation selector in a choice', { choices: ['No refills', 'One refill\uFE0F', 'Five refills', 'Two refills'] }],
  ['a zero-width character in a choice', { choices: ['No refills', 'One\u200B refill', 'Five refills', 'Two refills'] }],
  ['a control character in the explanation', { explanation: `${good.explanation}\u0007` }],
])('%s is the wrong shape', (_, change) => {
  expect(checkDraft({ ...good, ...change }, passage, none)).toBe('shape');
});

test('a catch-all choice is dropped', () => {
  expect(checkDraft({ ...good, choices: ['No refills', 'One refill', 'Five refills', 'None of the above'] }, passage, none)).toBe('catchAll');
  for (const last of ['Both A and B', 'All of these', 'None of the choices', 'Neither of these', 'A and C', 'B & D only']) {
    expect(checkDraft({ ...good, choices: ['No refills', 'One refill', 'Five refills', last] }, passage, none)).toBe('catchAll');
  }
});

test('choices that differ inside, not only at the edge, stay distinct', () => {
  expect(checkDraft({ ...good, choices: ['No refills', '1.5 refills', '15 refills', 'Two refills'] }, passage, none)).toBeNull();
});

test('a stem or explanation that names a choice by letter or place is dropped, since the choices are shuffled', () => {
  for (const explanation of ['Choice A is right: no refills.', 'The first option is the rule.', 'B is correct because refills are prohibited.', 'See option (C).']) {
    expect(checkDraft({ ...good, explanation }, passage, none)).toBe('letterRef');
  }
  expect(checkDraft({ ...good, stem: 'Which answer a pharmacist gives about Schedule II refills is right?' }, passage, none)).toBeNull();
  expect(checkDraft({ ...good, explanation: 'Refilling is prohibited, so vitamin D is wrong here and no refills is right.' }, passage, none)).toBeNull();
});

test.each([
  'Which of the following is NOT a Schedule II requirement for refills?',
  'All of the following apply to a Schedule II prescription EXCEPT which?',
  'All of the following are required on a DEA Form 222 EXCEPT DEA registration?',
  'All of the following are required on a DEA Form 222 except the supplier name?',
  'Which is the LEAST likely refill limit for a Schedule II prescription?',
  'Which of the following is not allowed for a Schedule II prescription?',
  'Which one of the following is not required on a Schedule II prescription?',
  'Which of these drugs is not a Schedule II controlled substance?',
  'Each of the following is a Schedule II drug except which?',
  'All of the following except one apply to Schedule II refills. Which?',
  'Which statement about Schedule II refills is false under the rule?',
  'Which of these statements about Schedule II refills is incorrect?',
  'All but one of these apply to a Schedule II prescription. Which one?',
  'Which refill limit is least likely to apply to a Schedule II prescription?',
  // The same question however it is worded: the writer is told to ask "is contraindicated with".
  'Which of the following should not be taken with simvastatin tablets?',
  'Which drug should not be taken with simvastatin tablets?',
  'Which drug should a patient not take with grapefruit juice?',
])('a stem that asks for the wrong one is dropped: %s', (stem) => {
  expect(asksNegative(stem)).toBe(true);
  expect(checkDraft({ ...good, stem }, passage, none)).toBe('negative');
});

test.each([
  'A Schedule II prescription may not be refilled. How many refills does it allow?',
  'At least how many months may a Schedule III prescription be refilled within?',
  'Which schedule has the least potential for abuse under the Controlled Substances Act?',
  'Which drug is contraindicated with simvastatin tablets?',
  'A label reads DO NOT CRUSH. Which dosage form is this most likely to be?',
  'Dispensing an incorrect dose is which type of prescription error?',
  'A patient reports a false positive on a drug screen. Which drug class can cause this?',
])('a stem that only uses the word is kept: %s', (stem) => {
  expect(asksNegative(stem)).toBe(false);
  expect(checkDraft({ ...good, stem }, passage, none)).toBeNull();
});

test('one choice far longer than another is dropped, whichever it is', () => {
  const long = 'Five refills within six months of the date it was issued';
  expect(checkDraft({ ...good, choices: ['No refills', 'One refill', long, 'Two refills'] }, passage, none)).toBe('uneven');
  expect(checkDraft({ ...good, choices: ['No refills at all', 'One refill, then none', 'Five refills in six months', 'Two refills'] }, passage, none)).toBeNull();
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

test('the stem key strips and then lower-cases, exactly as the database builds its unique key', () => {
  const sql = readFileSync(join(__dirname, '../../migrations/20261201000000_question_bank.sql'), 'utf8');
  expect(sql).toContain("lower(regexp_replace(stem, '[^a-zA-Z0-9]+', '', 'g'))");
  // Lower-casing first would turn the Kelvin sign into "k" and keep it.
  expect(stemKey('What is 300 \u212A in \u00B0C?')).toBe('whatis300inc');
  expect(stemKey('\u0130s it BID?')).toBe('sitbid');
});

test('shuffling moves the answer with its choice', () => {
  const rolls = [0.1, 0.9, 0.4];
  const shuffled = shuffleChoices(good, () => rolls.shift() ?? 0);
  expect([...shuffled.choices].sort()).toEqual([...good.choices].sort());
  expect(shuffled.choices).not.toEqual(good.choices);
  expect(shuffled.choices[shuffled.answer]).toBe('No refills');
});

test('the phone refuses the same unseen characters as the server', () => {
  const phone = readFileSync(join(__dirname, '../../../src/lib/bankFetch.ts'), 'utf8');
  expect(phone).toContain(`const UNSEEN = /${UNSEEN.source}/;`);
});

test('a tab, a line break and ordinary accented or Greek letters are not unseen', () => {
  expect(UNSEEN.test('5 mg\tonce daily\nwith food: caf\u00e9, \u00b5g, \u03b2-blocker, 2\u00a0mL')).toBe(false);
});
