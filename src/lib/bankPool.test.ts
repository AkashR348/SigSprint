import { starterQuestions } from '@/content/starterQuestions';

import { toQuestion } from './bankFetch';
import { bankRow } from './bankFixture';
import { mergePool } from './bankPool';

const downloaded = [toQuestion(bankRow(1))!, toQuestion(bankRow(2))!];

test('the pool is every shipped question, then the downloaded ones', () => {
  const pool = mergePool(starterQuestions, downloaded);
  expect(pool.slice(0, starterQuestions.length)).toEqual(starterQuestions);
  expect(pool.slice(starterQuestions.length)).toEqual(downloaded);
});

test('a downloaded question that asks what a shipped one asks is left out', () => {
  const shipped = starterQuestions[0];
  const same = toQuestion(bankRow(3, { stem: `  ${shipped.stem.toUpperCase()} ` }))!;
  expect(mergePool(starterQuestions, [same, ...downloaded])).toHaveLength(starterQuestions.length + 2);
});

test('two downloaded questions with one stem count once', () => {
  const twin = toQuestion(bankRow(4, { stem: downloaded[0].stem }))!;
  const pool = mergePool(starterQuestions, [...downloaded, twin]);
  expect(pool).toHaveLength(starterQuestions.length + 2);
  expect(pool).not.toContain(twin);
});
