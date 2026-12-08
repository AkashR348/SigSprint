import type { Draft } from './bank.ts';
import { amount, checkSum as checkSumIn, evaluate, figuresIn, numbersIn, sameNumber, SUM_CONSTANTS } from './sum.ts';

// A passage that says nothing of halving a tablet, unless a test gives another.
const checkSum = (d: Draft, passage = 'Take with or without food.') => checkSumIn(d, passage);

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
  // The allowance does not grow with the amount.
  expect(sameNumber(5_000_000, 5_000_000.004)).toBe(false);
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
  // A conversion the stem does not give has no source the bank may cite.
  expect(checkSum(draft({ stem: 'Amoxicillin is dosed at 20 mg/kg/day. How many mg a day for a child of 33 units of weight?', sum: '20 * 33 / 2.2', choices: ['300 mg', '660 mg', '30 mg', '150 mg'] }))).toBe('sumNumbers');
  const quoteOnly = draft({ stem: 'How many mg is each dose of amoxicillin for a child who weighs 15 kg, given every 8 hours?' });
  expect(checkSum(quoteOnly)).toBe('sumNumbers');
  expect(SUM_CONSTANTS).toEqual([1000, 100, 60, 24, 7]);
});

test('a figure is a number and its unit', () => {
  expect(figuresIn('20 mg/kg/day in divided doses every 8 hours')).toEqual([{ value: 20, unit: 'mg/kg/day' }, { value: 8, unit: 'hour' }]);
  expect(figuresIn('250 mg/5 mL, 2 tablets, 0.5%, 1,000 mcg and 3 mLs')).toEqual([
    { value: 250, unit: 'mg' },
    { value: 5, unit: 'ml' },
    { value: 2, unit: 'tablet' },
    { value: 0.5, unit: '%' },
    { value: 1000, unit: 'mcg' },
    { value: 3, unit: 'ml' },
  ]);
  expect(figuresIn('twice daily')).toEqual([]);
});

test('a sum that uses nothing from the label is dropped', () => {
  expect(checkSum(draft({ quote: 'Amoxicillin may be given without regard to meals and is stable in gastric acid.' }))).toBe('sumFigure');
});

test('the stem must state the label\u2019s dose as the quote does; a shared "every 8 hours" does not carry another dose', () => {
  const other = { stem: draft().stem.replace('20 mg/kg/day', '25 mg/kg/day'), sum: '25 * 15 / (24 / 8)', choices: ['125 mg', '375 mg', '46.88 mg', '1,125 mg'] };
  expect(checkSum(draft(other))).toBe('sumFigure');
  // The same number under another unit is another figure.
  expect(checkSum(draft({ stem: draft().stem.replace('20 mg/kg/day', '20 mg/kg/dose') }))).toBe('sumFigure');
  // A quote with only a time in it has nothing else to carry, so the time is its figure.
  const course = draft({
    stem: 'Cephalexin is taken as 2 capsules a day for 10 days. How many capsules are dispensed?',
    quote: 'treatment should be continued for 10 days in streptococcal infections',
    sum: '2 * 10',
    choices: ['20 capsules', '5 capsules', '12 capsules', '200 capsules'],
    explanation: '2 capsules a day for 10 days is 20 capsules.',
  });
  expect(checkSum(course)).toBeNull();
});

test('a constant is never the label\u2019s figure', () => {
  const daily = draft({
    stem: 'Acetaminophen must not exceed 4 grams in 24 hours. A patient takes 500 mg every 6 hours. How many mg is that in a day?',
    quote: 'do not exceed 4 grams in 24 hours',
    sum: '500 * (24 / 6)',
    choices: ['2,000 mg', '3,000 mg', '125 mg', '12,000 mg'],
    explanation: 'Every 6 hours is 4 doses, and 4 times 500 mg is 2,000 mg.',
  });
  expect(checkSum(daily)).toBe('sumFigure');
});

test('a dose that happens to be one of the constants is still the label\u2019s dose', () => {
  const other = draft({
    stem: 'Drug X is given as 200 mg every 12 hours. How many mg is that in a day?',
    quote: 'The recommended dose is 100 mg every 12 hours.',
    sum: '200 * 24 / 12',
    choices: ['400 mg', '200 mg', '2,400 mg', '100 mg'],
    explanation: 'Every 12 hours is 2 doses, and 2 times 200 mg is 400 mg.',
  });
  expect(checkSum(other)).toBe('sumFigure');
  const honest = draft({
    stem: 'Metformin is taken as 1,000 mg twice daily. How many mg is that in 30 days?',
    quote: 'the dose may be raised to 1,000 mg twice daily with meals',
    sum: '1000 * 2 * 30',
    choices: ['60,000 mg', '30,000 mg', '2,000 mg', '15,000 mg'],
    explanation: '1,000 mg twice a day is 2,000 mg a day, and 30 days of that is 60,000 mg.',
  });
  expect(checkSum(honest)).toBeNull();
});

test('a trailing zero or a point with no digit before it is refused wherever it is shown', () => {
  expect(checkSum(draft({ choices: ['100.0 mg', '300 mg', '37.5 mg', '900 mg'] }))).toBe('sumWriting');
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', '37.50 mg', '900 mg'] }))).toBe('sumWriting');
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', '.5 mg', '900 mg'] }))).toBe('sumWriting');
  expect(checkSum(draft({ stem: draft().stem.replace('15 kg', '15.0 kg') }))).toBe('sumWriting');
  expect(checkSum(draft({ explanation: 'Each dose is 100.0 mg.' }))).toBe('sumWriting');
  // A zero inside a number, or before the point, is not a trailing zero.
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', '0.05 mg', '10.5 mg'] }))).toBeNull();
});

test('choices must each be one number with one unit, all different', () => {
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', '37.5 mL', '900 mg'] }))).toBe('sumChoices');
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', 'It depends', '900 mg'] }))).toBe('sumChoices');
  expect(checkSum(draft({ choices: ['100 mg', '0.1 g', '37.5 mg', '900 mg'] }))).toBe('sumChoices');
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', '100 mg.', '900 mg'] }))).toBe('sumChoices');
  // A bare number has no unit, and three decimal places is more than a syringe or a balance reads.
  expect(checkSum(draft({ choices: ['100', '300', '37.5', '900'] }))).toBe('sumChoices');
  expect(checkSum(draft({ choices: ['100 mg', '300 mg', '0.375 mg', '900 mg'] }))).toBe('sumChoices');
});

test('a household measure or pounds is refused, since nothing the bank may cite converts it', () => {
  expect(checkSum(draft({ stem: draft().stem.replace('15 kg', '15 lb') }))).toBe('sumUnits');
  expect(checkSum(draft({ choices: ['100 tsp', '300 tsp', '37.5 tsp', '900 tsp'] }))).toBe('sumUnits');
  expect(checkSum(draft({ explanation: 'One teaspoon is 5 mL, so each dose is 100 mg.' }))).toBe('sumUnits');
});

test('a choice below zero is not an amount', () => {
  expect(checkSum(draft({ choices: ['100 mg', '-300 mg', '37.5 mg', '900 mg'] }))).toBe('sumChoices');
  expect(checkSum(draft({ choices: ['-100 mg', '-300 mg', '-37.5 mg', '-900 mg'] }))).toBe('sumChoices');
});

test('a count of things that are never divided is a whole number in every choice', () => {
  const puffs = draft({
    stem: 'Albuterol is ordered as 2 inhalations every 4 hours. How many inhalations is that in 24 hours?',
    quote: '2 inhalations by oral inhalation repeated every 4 to 6 hours',
    sum: '2 * 24 / 4',
    explanation: 'Every 4 hours is 6 doses, and 6 times 2 is 12 inhalations.',
    choices: ['12 inhalations', '6 inhalations', '48 inhalations', '1.2 inhalations'],
  });
  expect(checkSum(puffs)).toBe('sumChoices');
  expect(checkSum({ ...puffs, choices: ['12 inhalations', '6 inhalations', '48 inhalations', '3 inhalations'] })).toBeNull();
  // Plurals in -es and -ies, and a unit with words after it, are the same counted things.
  const counted = (unit: string) => checkSum({ ...puffs, choices: ['12', '6', '48', '2.5'].map((n) => `${n} ${unit}`) });
  for (const unit of ['patches', 'suppositories', 'capsules in all', 'pens', 'syringes']) expect(counted(unit)).toBe('sumChoices');
  expect(amount('2 patches')).toEqual({ value: 2, unit: 'patch' });
  expect(amount('1 patch')).toEqual({ value: 1, unit: 'patch' });
  expect(amount('6 suppositories')).toEqual({ value: 6, unit: 'suppository' });
  expect(amount('3 doses')).toEqual({ value: 3, unit: 'dose' });
  for (const unit of ['oral inhalations', 'metered doses', 'oral inhalations in all']) expect(counted(unit)).toBe('sumChoices');
  // A volume for each dose is a volume, not a count of doses.
  expect(checkSum({ ...puffs, choices: ['12 mL per dose', '6 mL per dose', '48 mL per dose', '2.5 mL per dose'] })).toBeNull();
  // Half a scored tablet is a real dose; three tenths of one is not.
  const halves = draft({
    stem: 'A drug is given as 12.5 mg once daily from 25 mg tablets. How many tablets is each dose?',
    quote: 'the recommended starting dose is 12.5 mg once daily',
    sum: '12.5 / 25',
    explanation: '12.5 mg from a 25 mg tablet is 0.5 tablet.',
    choices: ['0.5 tablet', '2 tablets', '1 tablet', '1.5 tablets'],
  });
  const scored = 'The 25 mg tablets are scored.';
  expect(checkSum(halves, scored)).toBeNull();
  expect(checkSum({ ...halves, choices: ['0.5 tablet', '2 tablets', '1 tablet', '0.3 tablet'] }, scored)).toBe('sumChoices');
  expect(checkSum({ ...halves, choices: ['0.5 tablet', '2 tablets', '1 tablet', '0.25 tablet'] }, scored)).toBe('sumChoices');
});

test('part of a tablet is the answer only where the passage says a tablet may be halved', () => {
  const halves = draft({
    stem: 'A drug is given as 12.5 mg once daily from 25 mg tablets. How many tablets is each dose?',
    quote: 'the recommended starting dose is 12.5 mg once daily',
    sum: '12.5 / 25',
    explanation: '12.5 mg from a 25 mg tablet is 0.5 tablet.',
    choices: ['0.5 tablet', '2 tablets', '1 tablet', '1.5 tablets'],
  });
  expect(checkSum(halves)).toBe('sumChoices');
  for (const text of [
    'The tablets are not scored.',
    'Unscored, film-coated tablets.',
    'Swallow whole; non-scored.',
    'Elimination half-life is 2.5 hours.',
    'In hepatic impairment, reduce the dose by half.',
  ]) expect(checkSum(halves, text)).toBe('sumChoices');
  for (const text of [
    'Functionally scored tablets.',
    'Give one half of a 25 mg tablet.',
    'Tablets may be split.',
    'The tablet can be divided into halves.',
    'Take one-half tablet at bedtime.',
    'Start with \u00bd tablet daily.',
  ]) expect(checkSum(halves, text)).toBeNull();
  // A whole answer needs no such words, and a wrong choice of half a tablet is a fair slip.
  const whole = { ...halves, stem: 'A drug is given as 50 mg once daily from 25 mg tablets. How many tablets is each dose?', sum: '50 / 25', explanation: '50 mg is 2 tablets.', quote: 'the usual dose is 50 mg once daily', choices: ['2 tablets', '0.5 tablet', '1 tablet', '4 tablets'] };
  expect(checkSum(whole)).toBeNull();
});

test('an answer the sum does not come to exactly is dropped', () => {
  expect(checkSum(draft({ answer: 1 }))).toBe('sumAnswer');
  expect(checkSum(draft({ choices: ['100.4 mg', '300 mg', '37.5 mg', '900 mg'] }))).toBe('sumAnswer');
});
