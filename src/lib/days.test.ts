import { addDays, dayStart, daysBetween, isDayKey } from './days';

test('days between two keys counts calendar days, across a clock change and a year end', () => {
  expect(daysBetween('2026-11-30', '2027-01-11')).toBe(42);
  // US clocks go forward on 2027-03-14, a 23-hour day.
  expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2);
  expect(daysBetween('2027-01-11', '2026-11-30')).toBe(-42);
  expect(daysBetween('2026-12-01', '2026-12-01')).toBe(0);
});

test('adding days undoes days between', () => {
  expect(addDays('2026-11-30', 42)).toBe('2027-01-11');
  expect(addDays('2027-01-11', -42)).toBe('2026-11-30');
});

test('a day starts at local midnight', () => {
  const start = dayStart('2027-01-11');
  expect([start.getFullYear(), start.getMonth(), start.getDate(), start.getHours(), start.getMinutes()]).toEqual([2027, 0, 11, 0, 0]);
});

test('only a real calendar date is a day key', () => {
  expect(isDayKey('2027-02-28')).toBe(true);
  expect(isDayKey('2027-02-30')).toBe(false);
  expect(isDayKey('tomorrow')).toBe(false);
});
