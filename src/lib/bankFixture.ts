import type { BankRow } from './bankFetch';

/** A published row as the bank's REST API sends it, for tests. */
export function bankRow(n: number, change: BankRow = {}): BankRow {
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    domain: 'federal',
    stem: `Under 21 CFR 1305, how long must an executed DEA Form 222 be kept? (${n})`,
    choices: ['1 year', '2 years', '5 years', '7 years'],
    answer: 1,
    explanation: 'The rule requires the forms to be kept available for inspection for 2 years.',
    source_title: '21 CFR Part 1305, Orders for Schedule I and II Controlled Substances',
    source_url: 'https://www.ecfr.gov/current/title-21/chapter-II/part-1305',
    ...change,
  };
}
