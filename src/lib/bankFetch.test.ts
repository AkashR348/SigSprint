import { fetchFingerprint, fetchPublished, PAGE, stemKey, toQuestion, type Fetcher } from './bankFetch';
import { bankHolding, bankReply, bankRow } from './bankFixture';

const URL = 'https://example.supabase.co';
const KEY = 'sb_publishable_test';
const SELECT = 'select=id,domain,stem,choices,answer,explanation,source_title,source_url&status=eq.published&order=id&limit=1000';

function serving(...pages: unknown[]): jest.MockedFunction<Fetcher> {
  const fetcher: jest.MockedFunction<Fetcher> = jest.fn();
  pages.forEach((page) => fetcher.mockResolvedValueOnce(bankReply(page)));
  return fetcher;
}

const fullPage = (from: number) => Array.from({ length: PAGE }, (_, i) => bankRow(from + i));

test('a row becomes a question with its source and an id no shipped question has', () => {
  expect(toQuestion(bankRow(1))).toEqual({
    id: 'bank-00000000-0000-4000-8000-000000000001',
    domain: 'federal',
    stem: 'Under 21 CFR 1305, how long must an executed DEA Form 222 be kept? (1)',
    choices: ['1 year', '2 years', '5 years', '7 years'],
    answer: 1,
    explanation: 'The rule requires the forms to be kept available for inspection for 2 years.',
    source: {
      title: '21 CFR Part 1305, Orders for Schedule I and II Controlled Substances',
      url: 'https://www.ecfr.gov/current/title-21/chapter-II/part-1305',
    },
  });
});

test.each([
  ['no id', { id: '' }],
  ['an id that is not a uuid', { id: 'ord-001' }],
  ['a topic the exam does not have', { domain: 'compounding' }],
  ['an empty stem', { stem: '  ' }],
  ['a stem longer than the bank allows', { stem: 'a'.repeat(401) }],
  ['a text-direction character in the stem', { stem: 'How long must an executed DEA Form 222 be kept?\u202E' }],
  ['an Arabic letter mark in the explanation', { explanation: 'The rule says 2 years.\u061C' }],
  ['a tag character in the stem', { stem: 'How long must an executed DEA Form 222 be kept?\u{E0041}' }],
  ['a zero-width character in a choice', { choices: ['1 year', '2\u200B years', '5 years', '7 years'] }],
  ['a control character in the source address', { source_url: 'https://www.ecfr.gov/current/\u0000title-21' }],
  ['three choices', { choices: ['1 year', '2 years', '5 years'] }],
  ['a choice that is not text', { choices: ['1 year', 2, '5 years', '7 years'] }],
  ['a choice far too long to be one', { choices: ['1 year', '2 years', '5 years', 'a'.repeat(301)] }],
  ['the same choice twice', { choices: ['1 year', '2 years', '2 years', '7 years'] }],
  ['an answer outside the choices', { answer: 4 }],
  ['an answer sent as text', { answer: '1' }],
  ['no explanation', { explanation: null }],
  ['an explanation longer than the bank allows', { explanation: 'a'.repeat(601) }],
  ['no source title', { source_title: '' }],
  ['a source title far too long to be one', { source_title: 'a'.repeat(301) }],
  ['a source that is not https', { source_url: 'http://www.ecfr.gov/current/title-21' }],
  ['a source on another site', { source_url: 'https://example.com/part-1305' }],
  ['a source on a government site the bank is not written from', { source_url: 'https://www.nih.gov/health' }],
  ['a source on another part of an approved site', { source_url: 'https://tools.cdc.gov/page' }],
  ['a source that only starts like a primary site', { source_url: 'https://www.ecfr.gov.example.com/part-1305' }],
  ['a source with a login in front of the site', { source_url: 'https://www.ecfr.gov@example.com/part-1305' }],
  ['a source address far too long to be one', { source_url: `https://www.ecfr.gov/${'a'.repeat(500)}` }],
])('a row with %s is not a question', (_what, change) => {
  expect(toQuestion(bankRow(1, change))).toBeNull();
});

test('a stem and an explanation at the bank\'s own limits are kept', () => {
  expect(toQuestion(bankRow(1, { stem: 'a'.repeat(400), explanation: 'b'.repeat(600) }))).not.toBeNull();
});

test('what is not a row is not a question', () => {
  expect(toQuestion(null)).toBeNull();
  expect(toQuestion('row')).toBeNull();
});

test('it asks for published rows only, with the key in the apikey header, until a page is empty', async () => {
  const fetcher = serving([bankRow(1), bankRow(2)], []);
  expect(await fetchPublished(fetcher, URL, KEY)).toEqual([bankRow(1), bankRow(2)]);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[0][0]).toBe(`${URL}/rest/v1/questions?${SELECT}`);
  expect(fetcher.mock.calls[0][1].headers).toEqual({ apikey: KEY });
  expect(fetcher.mock.calls[1][0]).toBe(`${URL}/rest/v1/questions?${SELECT}&id=gt.${bankRow(2).id}`);
});

test('a short page is not taken for the end, so a server that sends fewer rows a page still gives the whole bank', async () => {
  const rows = Array.from({ length: 7 }, (_, i) => bankRow(i));
  const fetcher = serving(rows.slice(0, 3), rows.slice(3, 6), rows.slice(6), []);
  expect(await fetchPublished(fetcher, URL, KEY)).toEqual(rows);
  expect(fetcher.mock.calls[2][0]).toContain(`id=gt.${bankRow(5).id}`);
  expect(fetcher.mock.calls.every(([address]) => !address.includes('offset'))).toBe(true);
});

test('against a bank that pages as the real one does, every row arrives once', async () => {
  const rows = Array.from({ length: PAGE + 5 }, (_, i) => bankRow(i));
  const { fetcher } = bankHolding(rows);
  expect(await fetchPublished(fetcher, URL, KEY)).toEqual(rows);
  expect(fetcher).toHaveBeenCalledTimes(3);
});

test('a row sent twice is kept once', async () => {
  const fetcher = serving([bankRow(1), bankRow(2)], [bankRow(2), bankRow(3)], []);
  expect(await fetchPublished(fetcher, URL, KEY)).toEqual([bankRow(1), bankRow(2), bankRow(3)]);
});

test('the next page starts after the last row sent, even when that row is not a sound question', async () => {
  const fetcher = serving([bankRow(1), bankRow(2, { answer: 9 })], []);
  expect(await fetchPublished(fetcher, URL, KEY)).toEqual([bankRow(1)]);
  expect(fetcher.mock.calls[1][0]).toContain(`id=gt.${bankRow(2).id}`);
});

test('a page whose last row has no id throws', async () => {
  await expect(fetchPublished(serving([bankRow(1), { stem: 'no id' }], []), URL, KEY)).rejects.toThrow('no place to go on');
});

test('a page that does not move on throws, so the same rows are never asked for again and again', async () => {
  await expect(fetchPublished(serving([bankRow(2)], [bankRow(1)], []), URL, KEY)).rejects.toThrow('no place to go on');
});

test('a bank of exactly twenty full pages is confirmed complete by one more request', async () => {
  const fetcher = serving(...Array.from({ length: 20 }, (_, p) => fullPage(p * PAGE)), []);
  expect(await fetchPublished(fetcher, URL, KEY)).toHaveLength(20 * PAGE);
  expect(fetcher).toHaveBeenCalledTimes(21);
});

test('a bank that never ends throws', async () => {
  const pages = Array.from({ length: 21 }, (_, p) => fullPage(p * PAGE));
  await expect(fetchPublished(serving(...pages), URL, KEY)).rejects.toThrow('more pages');
});

test('a refused request throws', async () => {
  const fetcher: jest.MockedFunction<Fetcher> = jest.fn();
  fetcher.mockResolvedValueOnce({ ...bankReply({ message: 'Invalid API key' }), ok: false });
  await expect(fetchPublished(fetcher, URL, KEY)).rejects.toThrow('refused');
});

test('an answer that is not a list throws', async () => {
  await expect(fetchPublished(serving({ message: 'error' }), URL, KEY)).rejects.toThrow('list');
});

test('a failure on a later page throws, so half a bank is never taken for all of it', async () => {
  const fetcher = serving(fullPage(0));
  fetcher.mockRejectedValueOnce(new Error('offline'));
  await expect(fetchPublished(fetcher, URL, KEY)).rejects.toThrow('offline');
});

test('the fingerprint is one small request for the count and the latest change', async () => {
  const { fetcher } = bankHolding([bankRow(1), bankRow(2)], '2026-12-07T01:00:00+00:00');
  expect(await fetchFingerprint(fetcher, URL, KEY)).toBe('2:2026-12-07T01:00:00+00:00');
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toBe(`${URL}/rest/v1/questions?select=updated_at&status=eq.published&order=updated_at.desc&limit=1`);
  expect(fetcher.mock.calls[0][1].headers).toEqual({ apikey: KEY, Prefer: 'count=exact' });
});

test('an empty bank has a fingerprint too', async () => {
  expect(await fetchFingerprint(bankHolding([]).fetcher, URL, KEY)).toBe('0:');
});

test('the fingerprint changes when a question is added, removed or edited', async () => {
  const print = (rows: number[], latest: string) => fetchFingerprint(bankHolding(rows.map((n) => bankRow(n)), latest).fetcher, URL, KEY);
  const before = await print([1, 2], '2026-12-07T01:00:00+00:00');
  expect(await print([1, 2, 3], '2026-12-08T01:00:00+00:00')).not.toBe(before);
  expect(await print([1], '2026-12-07T01:00:00+00:00')).not.toBe(before);
  expect(await print([1, 2], '2026-12-08T01:00:00+00:00')).not.toBe(before);
});

test.each([
  ['no count', bankReply([{ updated_at: '2026-12-07T01:00:00+00:00' }])],
  ['a count that is not a number', bankReply([{ updated_at: '2026-12-07T01:00:00+00:00' }], '0-0/*')],
  ['rows counted but none sent', bankReply([], '*/3')],
  ['a row with no time', bankReply([{}], '0-0/3')],
  ['a refusal', { ...bankReply([], '*/0'), ok: false }],
])('a fingerprint answer with %s throws, so the bank is never taken for unchanged', async (_what, answer) => {
  const fetcher: jest.MockedFunction<Fetcher> = jest.fn();
  fetcher.mockResolvedValueOnce(answer);
  await expect(fetchFingerprint(fetcher, URL, KEY)).rejects.toThrow();
});

test("a stem's key is its letters and digits, as the bank's own duplicate check reads it", () => {
  expect(stemKey('How long: 2 years?')).toBe(stemKey('how long 2 YEARS'));
  expect(stemKey('How long: 2 years?')).toBe('howlong2years');
  // The Kelvin sign lowercases to k; the server strips it first, so it must not count as a letter here either.
  expect(stemKey('300 \u212A')).toBe('300');
});

test.each([
  'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=08098cb2-c048-4640-f387-6beec4a38936',
  'https://www.ecfr.gov/current/title-21/chapter-I/part-207',
  'https://www.fda.gov/drugs/medication-errors-related-cder-regulated-drug-products/fda-name-differentiation-project',
  'https://www.cdc.gov/clean-hands/hcp/clinical-safety/index.html',
])('a source on a site the bank is written from is kept: %s', (source_url) => {
  expect(toQuestion(bankRow(1, { source_url }))?.source.url).toBe(source_url);
});
