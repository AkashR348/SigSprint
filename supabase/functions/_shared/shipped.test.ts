import { starterQuestions } from '../../../src/content/starterQuestions.ts';
import { bankDomains } from './bank.ts';
import { shipped } from './shipped.ts';

test('the copy the repeat check reads is the app’s shipped questions, stem and answer, by domain', () => {
  for (const domain of bankDomains) {
    expect(shipped[domain]).toEqual(
      starterQuestions.filter((q) => q.domain === domain).map((q) => ({ stem: q.stem, answer: q.choices[q.answer] })),
    );
  }
  expect(bankDomains.reduce((n, domain) => n + shipped[domain].length, 0)).toBe(starterQuestions.length);
});
