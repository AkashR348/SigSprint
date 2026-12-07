import { domains } from '../../../src/content/domains.ts';
import { bankDomains, domainAsks, domainNames } from './bank.ts';

test('the bank names the same domains as the exam outline in the app', () => {
  expect([...bankDomains]).toEqual(domains.map((d) => d.id));
  for (const d of domains) expect(domainNames[d.id]).toBe(d.name);
});

test('every domain says what it covers, so the writer and the usefulness check are never left to guess', () => {
  for (const d of bankDomains) expect(domainAsks[d].length).toBeGreaterThan(100);
});
