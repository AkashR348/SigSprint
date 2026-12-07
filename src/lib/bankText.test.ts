import { toQuestion } from './bankFetch';
import { bankRow } from './bankFixture';
import type { BankState } from './bankStore';
import { bankLine } from './bankText';

const today = '2026-12-07';
const questions = [toQuestion(bankRow(1))!, toQuestion(bankRow(2))!];
const ready = (change: Partial<Extract<BankState, { status: 'ready' }>>): BankState => ({
  status: 'ready',
  questions,
  checkedOn: today,
  sync: 'idle',
  ...change,
});

test('nothing is said before the phone is read', () => {
  expect(bankLine({ status: 'loading' }, 24, 0, today)).toBeNull();
});

test('up to date counts the starter and downloaded questions together', () => {
  expect(bankLine(ready({}), 24, 2, today)).toEqual({ tone: 'ok', text: '26 questions on this phone. Checked today.' });
});

test("an earlier day's check is not called today's", () => {
  expect(bankLine(ready({ checkedOn: '2026-12-06' }), 24, 2, today)).toEqual({ tone: 'ok', text: '26 questions on this phone.' });
  expect(bankLine(ready({ checkedOn: null, questions: [] }), 24, 0, today)).toEqual({ tone: 'ok', text: '24 questions on this phone.' });
});

test('downloading says so', () => {
  expect(bankLine(ready({ sync: 'checking' }), 24, 2, today)).toEqual({ tone: 'busy', text: 'Getting new questions…' });
});

test('a failed check with downloaded questions says they are still there', () => {
  expect(bankLine(ready({ sync: 'failed', checkedOn: '2026-12-06' }), 24, 2, today)).toEqual({
    tone: 'warn',
    text: "Couldn't check for new questions. You still have 26 on this phone.",
  });
});

test('a failed check with none downloaded names the starter questions', () => {
  expect(bankLine(ready({ sync: 'failed', checkedOn: null, questions: [] }), 24, 0, today)).toEqual({
    tone: 'warn',
    text: '24 starter questions on this phone. More arrive when you are online.',
  });
});

test('with no key it only counts, and claims no check', () => {
  expect(bankLine(ready({ sync: 'off', checkedOn: null, questions: [] }), 24, 0, today)).toEqual({
    tone: 'ok',
    text: '24 questions on this phone.',
  });
});

test('a downloaded question a test cannot draw is not counted', () => {
  expect(bankLine(ready({}), 24, 1, today)).toEqual({ tone: 'ok', text: '25 questions on this phone. Checked today.' });
});
