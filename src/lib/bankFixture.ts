import type { BankRow, Fetcher } from './bankFetch';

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

const reply = (body: unknown, range: string | null = null) => ({
  ok: true,
  headers: { get: (name: string) => (name.toLowerCase() === 'content-range' ? range : null) },
  json: async () => body,
});

/** One answer of the bank's REST API, for a test that scripts each request. */
export const bankReply = reply;

/** A stand-in for the bank's REST API holding `rows`, last changed at `latest`: it answers the count request and each page as the real one does. */
export function bankHolding(rows: readonly BankRow[], latest = '2026-12-07T01:00:00+00:00') {
  const fetcher = jest.fn<ReturnType<Fetcher>, Parameters<Fetcher>>(async (address) => {
    const query = new URLSearchParams(address.slice(address.indexOf('?') + 1));
    if (query.get('select') === 'updated_at') {
      return rows.length === 0 ? reply([], '*/0') : reply([{ updated_at: latest }], `0-0/${rows.length}`);
    }
    const after = query.get('id')?.replace('gt.', '') ?? '';
    const sorted = [...rows].sort((a, b) => String(a.id).localeCompare(String(b.id)));
    return reply(sorted.filter((r) => String(r.id) > after).slice(0, Number(query.get('limit'))));
  });
  return { fetcher, url: 'https://example.supabase.co', publishableKey: 'sb_publishable_test' as string | null };
}
