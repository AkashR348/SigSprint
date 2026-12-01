import type { Passage } from './bank';
import { defaultSettings } from './model';
import { supabaseStore } from './store';

const passage: Passage = {
  domain: 'federal',
  sourceTitle: '21 CFR Part 1306, Prescriptions (DEA)',
  sourceUrl: 'https://www.ecfr.gov/current/title-21/chapter-II/part-1306',
  heading: '§ 1306.12',
  text: 'The refilling of a prescription for a controlled substance listed in Schedule II is prohibited.',
};
const question = {
  stem: 'How many times may a Schedule II prescription be refilled?',
  choices: ['One refill', 'No refills', 'Five refills', 'Two refills'],
  answer: 1,
  explanation: 'Refilling a Schedule II prescription is prohibited.',
  quote: passage.text,
};

function answering(response: () => Response) {
  const fetcher = jest.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => response());
  return { store: supabaseStore('https://ref.supabase.co/', 'service-key', fetcher), fetcher };
}
const sent = (fetcher: jest.Mock) => {
  const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
  return { url, method: init.method, headers: init.headers as Record<string, string>, body: init.body === undefined ? undefined : JSON.parse(String(init.body)) };
};

test('the live count asks for an exact count of the domain’s questions that are not retired', async () => {
  const { store, fetcher } = answering(() => new Response('[{"id":"x"}]', { status: 206, headers: { 'Content-Range': '0-0/57' } }));
  expect(await store.liveCount('safety')).toBe(57);
  expect(sent(fetcher)).toMatchObject({
    url: 'https://ref.supabase.co/rest/v1/questions?select=id&domain=eq.safety&status=neq.retired&limit=1',
    method: 'GET',
    headers: { apikey: 'service-key', Authorization: 'Bearer service-key', Prefer: 'count=exact' },
  });
});

test('an empty domain counts zero, and an answer with no count is an error, not zero', async () => {
  expect(await answering(() => new Response('[]', { headers: { 'Content-Range': '*/0' } })).store.liveCount('safety')).toBe(0);
  await expect(answering(() => new Response('[]')).store.liveCount('safety')).rejects.toThrow('no count');
});

test('a question is stored with its source and quote, and without a status so it starts pending', async () => {
  const { store, fetcher } = answering(() => new Response(null, { status: 201 }));
  expect(await store.addQuestion('batch-1', passage, question)).toBe(true);
  const request = sent(fetcher);
  expect(request).toMatchObject({ url: 'https://ref.supabase.co/rest/v1/questions', method: 'POST' });
  expect(request.body).toEqual({
    domain: 'federal',
    stem: question.stem,
    choices: question.choices,
    answer: 1,
    explanation: question.explanation,
    source_title: passage.sourceTitle,
    source_url: passage.sourceUrl,
    quote: passage.text,
    batch_id: 'batch-1',
  });
});

test('a stem the bank already holds is reported, and any other refusal is an error', async () => {
  expect(await answering(() => new Response('{}', { status: 409 })).store.addQuestion('b', passage, question)).toBe(false);
  await expect(answering(() => new Response('{}', { status: 400 })).store.addQuestion('b', passage, question)).rejects.toThrow('400');
});

test('a batch starts with its settings and ends with its totals', async () => {
  const start = answering(() => new Response(null, { status: 201 }));
  await start.store.startBatch('batch-1', 'federal', defaultSettings);
  expect(sent(start.fetcher).body).toEqual({
    id: 'batch-1',
    domain: 'federal',
    provider: 'anthropic',
    writer_model: 'claude-haiku-5-5',
    checker_model: 'claude-haiku-5-5',
  });

  const end = answering(() => new Response(null, { status: 204 }));
  await end.store.finishBatch('batch-1', {
    passages: 3,
    sourcesUnavailable: 1,
    drafts: 6,
    kept: 4,
    dropped: { quote: 1, checkerDisagreed: 1 },
    usage: { inputTokens: 9000, outputTokens: 2000 },
  });
  const request = sent(end.fetcher);
  expect(request).toMatchObject({ url: 'https://ref.supabase.co/rest/v1/generation_batches?id=eq.batch-1', method: 'PATCH' });
  expect(request.body).toMatchObject({
    status: 'done',
    passages: 3,
    sources_unavailable: 1,
    drafts: 6,
    kept: 4,
    dropped: { quote: 1, checkerDisagreed: 1 },
    input_tokens: 9000,
    output_tokens: 2000,
  });
});
