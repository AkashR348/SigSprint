import { fetchPublished, PAGE, toQuestion, type Fetcher } from './bankFetch';
import { bankRow } from './bankFixture';

const URL = 'https://example.supabase.co';
const KEY = 'sb_publishable_test';

function serving(...pages: unknown[]): jest.MockedFunction<Fetcher> {
  const fetcher: jest.MockedFunction<Fetcher> = jest.fn();
  pages.forEach((page) => fetcher.mockResolvedValueOnce({ ok: true, json: async () => page }));
  return fetcher;
}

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
  ['three choices', { choices: ['1 year', '2 years', '5 years'] }],
  ['a choice that is not text', { choices: ['1 year', 2, '5 years', '7 years'] }],
  ['the same choice twice', { choices: ['1 year', '2 years', '2 years', '7 years'] }],
  ['an answer outside the choices', { answer: 4 }],
  ['an answer sent as text', { answer: '1' }],
  ['no explanation', { explanation: null }],
  ['no source title', { source_title: '' }],
  ['a source that is not https', { source_url: 'http://www.ecfr.gov/current/title-21' }],
  ['a source on another site', { source_url: 'https://example.com/part-1305' }],
  ['a source that only starts like a primary site', { source_url: 'https://www.ecfr.gov.example.com/part-1305' }],
  ['a source with a login in front of the site', { source_url: 'https://www.ecfr.gov@example.com/part-1305' }],
])('a row with %s is not a question', (_what, change) => {
  expect(toQuestion(bankRow(1, change))).toBeNull();
});

test('what is not a row is not a question', () => {
  expect(toQuestion(null)).toBeNull();
  expect(toQuestion('row')).toBeNull();
});

test('it asks for published rows only, with the key in the apikey header', async () => {
  const fetcher = serving([bankRow(1), bankRow(2)]);
  expect(await fetchPublished(fetcher, URL, KEY)).toEqual([bankRow(1), bankRow(2)]);
  expect(fetcher).toHaveBeenCalledTimes(1);
  const [url, init] = fetcher.mock.calls[0];
  expect(url).toBe(
    `${URL}/rest/v1/questions?select=id,domain,stem,choices,answer,explanation,source_title,source_url&status=eq.published&order=id&limit=1000&offset=0`,
  );
  expect(init.headers).toEqual({ apikey: KEY });
});

test('a full page is followed by the next one', async () => {
  const full = Array.from({ length: PAGE }, (_, i) => bankRow(i));
  const fetcher = serving(full, [bankRow(PAGE)]);
  expect(await fetchPublished(fetcher, URL, KEY)).toHaveLength(PAGE + 1);
  expect(fetcher.mock.calls[1][0]).toContain(`offset=${PAGE}`);
});

test('a row that is not a sound question is left out, and the rest are kept', async () => {
  const fetcher = serving([bankRow(1), bankRow(2, { answer: 9 }), bankRow(3)]);
  expect(await fetchPublished(fetcher, URL, KEY)).toEqual([bankRow(1), bankRow(3)]);
});

test('a refused request throws', async () => {
  const fetcher: jest.MockedFunction<Fetcher> = jest.fn();
  fetcher.mockResolvedValueOnce({ ok: false, json: async () => ({ message: 'Invalid API key' }) });
  await expect(fetchPublished(fetcher, URL, KEY)).rejects.toThrow();
});

test('an answer that is not a list throws', async () => {
  await expect(fetchPublished(serving({ message: 'error' }), URL, KEY)).rejects.toThrow();
});

test('a failure on a later page throws, so half a bank is never taken for all of it', async () => {
  const fetcher = serving(Array.from({ length: PAGE }, (_, i) => bankRow(i)));
  fetcher.mockRejectedValueOnce(new Error('offline'));
  await expect(fetchPublished(fetcher, URL, KEY)).rejects.toThrow('offline');
});
