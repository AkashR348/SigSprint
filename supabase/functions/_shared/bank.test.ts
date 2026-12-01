import { domains } from '../../../src/content/domains.ts';
import { bankDomains, domainNames } from './bank.ts';

test('the bank names the same domains as the exam outline in the app', () => {
  expect([...bankDomains]).toEqual(domains.map((d) => d.id));
  for (const d of domains) expect(domainNames[d.id]).toBe(d.name);
});
