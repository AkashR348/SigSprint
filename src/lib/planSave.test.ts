import { parsePlan } from './planSave';
import { freshProgress, parseProgress } from './progress';

const sound = { start: '2026-11-30', minutes: 20, exam: '2027-01-11', remind: 19 * 60 };

test('a sound plan round-trips, with or without a date and a reminder', () => {
  expect(parsePlan(sound)).toEqual(sound);
  expect(parsePlan({ start: '2026-11-30', minutes: 45 })).toEqual({ start: '2026-11-30', minutes: 45 });
});

test.each([
  ['a list', []],
  ['minutes the setup screen does not offer', { ...sound, minutes: 25 }],
  ['a start that is not a date', { ...sound, start: 'today' }],
  ['an exam on the day it began', { ...sound, exam: '2026-11-30' }],
  ['an exam before it began', { ...sound, exam: '2026-11-01' }],
  ['an exam more than two years out', { ...sound, exam: '2029-01-11' }],
  ['a reminder past midnight', { ...sound, remind: 24 * 60 }],
  ['a reminder at half a minute', { ...sound, remind: 0.5 }],
  ['a field nobody wrote', { ...sound, days: [1] }],
])('a plan with %s is rejected', (_name, value) => {
  expect(parsePlan(value)).toBeNull();
});

test('a save with an unsound plan is damaged, not read as having no plan', () => {
  expect(parseProgress({ ...freshProgress(), plan: { ...sound, minutes: 0 } })).toBeNull();
  expect(parseProgress({ ...freshProgress(), plan: sound })?.plan).toEqual(sound);
});
