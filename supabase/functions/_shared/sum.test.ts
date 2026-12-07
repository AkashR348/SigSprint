import type { Draft } from './bank.ts';
import { amount, checkSum, evaluate, numbersIn, sameNumber, SUM_CONSTANTS } from './sum.ts';

const draft = (over: Partial<Draft> = {}): Draft => ({
  stem: 'Amoxicillin is dosed at 20 mg/kg/day in divided doses every 8 hours. How many mg is each dose for a child who weighs 15 kg?',
  choices: ['100 mg', '300 mg', '37.5 mg', '900 mg'],
  answer: 0,
  explanation: '20 mg/kg/day times 15 kg is 300 mg a day; every 8 hours is 3 doses, so each is 100 mg.',
  quote: 'the recommended dose is 20 mg/kg/day in divided doses every 8 hours',
  sum: '20 * 15 / (24 / 8)',
  ...over,
});

test('a sum of numbers, + - * / and brackets is worked in the usual order', () => {
  expect(evaluate('20 * 15 / (24 / 8)')).toBe(100);
  expect(evaluate('2 + 3 * 4')).toBe(14);
  expect(evaluate('(2 + 3) * 4 - 0.5')).toBe(19.5);
  expect(evaluate('10 - 4 - 3')).toBe(3);
});

test.each(['', '2 +', '(2 + 3', '2 3', '2 ** 3', '-2 + 3', '1e3', '2 * x', 'alert(1)', '4 / 0', '1.2.3', '2 + 3)', '1,000 / 2', '9'.repeat(121)])(
  '"%s" is not a sum, and nothing is run',
  (text) => {
    expect(evaluate(text)).toBeNull();
  },
);

test('numbers are read from figures and from words', () => {
  expect(numbersIn('250 mg/5 mL twice daily for 10 days, up to 1,000 mg; 0.5 mL once')).toEqual([250, 5, 10, 1000, 0.5, 2, 1]);
  expect(numbersIn('Three tablets, then one every twelve hours')).toEqual([3, 1, 12]);
  expect(numbersIn('no figures here')).toEqual([]);
});

test('a choice is one number and its unit', () => {
  expect(amount('7.5 mL')).toEqual({ value: 7.5, unit: 'ml' });
  expect(amount('2 tablets')).toEqual({ value: 2, unit: 'tablet' });
  expect(amount('1 tablet')).toEqual({ value: 1, unit: 'tablet' });
  expect(amount('1,500 mg')).toEqual({ value: 1500, unit: 'mg' });
  expect(amount('250 mg/5 mL')).toBeNull();
  expect(amount('twice daily')).toBeNull();
});

test('a sum that uses the stem and the quote and comes to the answer passes', () => {
  expect(checkSum(draft())).toBeNull();
  // Arithmetic that leaves a stray last place is still the same number.
  expect(sameNumber(0.1 + 0.2, 0.3)).toBe(true);
  expect(sameNumber(100, 100.001)).toBe(false);
});

test('a draft with no sum, a sum that is not one, or a bare number is dropped', () => {
  expect(checkSum(draft({ sum: undefined }))).toBe('sumShape');
  expect(checkSum(draft({ sum: 'twenty times fifteen' }))).toBe('sumShape');
  expect(checkSum(draft({ sum: '100' }))).toBe('sumShape');
  expect(checkSum(draft({ sum: '15 - 20' }))).toBe('sumShape');
});

test('a number the stem does not give is not allowed, whatever the quote holds', () => {
  // 3 doses a day is stated nowhere: it has to be worked from "every 8 hours".
  expect(checkSum(draft({ sum: '20 * 15 / 3' }))).toBe('sumNumbers');
  // 2.2 lb to the kg has no source the bank may cite.
  expect(checkSum(draft({ stem: 'Amoxicillin is dosed at 20 mg/kg/day. How many mg a day for a child of 33 lb?', sum: '20 * 33 / 2.2', choices: ['300 mg', '660 mg', '30 mg', '150 mg'] }))).toBe('sumNumbers');
  const quoteOnly = draft({ stem: 'How many mg is each dose of amoxicillin for a child who weighs 15 kg, given every 8 hours?' });
  expect(checkSum(quoteOnly)).toBe('sumNumbers');
  expect(SUM_CONSTANTS).toEqual([1000, 100, 60, 24, 7]);
});

test('a sum that uses nothing from the label is dropped', () => {
  expect(checkSum(draft({ quote: 'Amoxicillin may be given without regard to meals and is stable in gastric acid.' }))).toBe('sumNumbers');
});

test('choices must each be one number with one unit, all different', () => {
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', '37.5 mL', '900 mg'] }))).toBe('sumChoices');
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', 'It depends', '900 mg'] }))).toBe('sumChoices');
  expect(checkSum(draft({ choices: ['100 mg', '100.0 mg', '37.5 mg', '900 mg'] }))).toBe('sumChoices');
});

test('an answer the sum does not come to exactly is dropped', () => {
  expect(checkSum(draft({ answer: 1 }))).toBe('sumAnswer');
  expect(checkSum(draft({ choices: ['100.4 mg', '300 mg', '37.5 mg', '900 mg'] }))).toBe('sumAnswer');
});
