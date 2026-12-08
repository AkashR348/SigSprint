import { starterQuestions } from '../../../src/content/starterQuestions.ts';
import { shipped } from './shipped.ts';

test('the copy the repeat check reads is every question the app ships, stem and answer', () => {
  expect(shipped).toEqual(starterQuestions.map((q) => ({ stem: q.stem, answer: q.choices[q.answer] })));
});
