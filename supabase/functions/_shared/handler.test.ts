import type Anthropic from '@anthropic-ai/sdk';

import { handle, type Env } from './handler.ts';
import type { ModelClient } from './model.ts';
import { labels, labelXml } from './sources.ts';

const key = 'k'.repeat(40);
const settings: Record<string, string> = {
  GENERATE_KEY: key,
  SUPABASE_URL: 'https://ref.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'service-key',
  ANTHROPIC_API_KEY: 'api-key',
};
const env = (over: Record<string, string | undefined> = {}): Env => (name) => ({ ...settings, ...over })[name];

const post = (body: unknown, authorization = `Bearer ${key}`) =>
  new Request('https://ref.supabase.co/functions/v1/generate', {
    method: 'POST',
    headers: { authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const never = jest.fn(async () => {
  throw new Error('nothing should be fetched');
});
const read = async (response: Response) => ({ status: response.status, body: (await response.json()) as Record<string, unknown> });

beforeEach(() => never.mockClear());

test('anything but POST is refused', async () => {
  const response = await handle(new Request('https://ref.supabase.co/functions/v1/generate'), env(), { fetcher: never });
  expect(response.status).toBe(405);
});

test('a wrong key is refused before the body is read or anything is fetched', async () => {
  const request = post({ domain: 'safety' }, 'Bearer wrong');
  const response = await handle(request, env(), { fetcher: never });
  expect(response.status).toBe(401);
  expect(request.bodyUsed).toBe(false);
  expect(never).not.toHaveBeenCalled();
});

test('with no key set, nobody is let in', async () => {
  expect((await handle(post({ domain: 'safety' }), env({ GENERATE_KEY: undefined }), { fetcher: never })).status).toBe(401);
});

test('a request that is not allowed is refused before anything is fetched', async () => {
  expect((await handle(post({ domain: 'law' }), env(), { fetcher: never })).status).toBe(400);
  expect(never).not.toHaveBeenCalled();
});

test.each([
  ['no API key', { ANTHROPIC_API_KEY: undefined }],
  ['an empty API key', { ANTHROPIC_API_KEY: '' }],
  ['an empty cap', { DOMAIN_CAP: '' }],
  ['a cap of zero', { DOMAIN_CAP: '0' }],
  ['a negative cap', { DOMAIN_CAP: '-5' }],
  ['a cap that is not a number', { DOMAIN_CAP: 'lots' }],
  ['a daily limit of zero', { DAILY_BATCHES: '0' }],
  ['a time budget that is not a number', { BATCH_SECONDS: 'long' }],
  ['an unknown effort', { MODEL_EFFORT: 'extreme' }],
])('%s is a missing setting, and nothing runs', async (_, over) => {
  const { status, body } = await read(await handle(post({ domain: 'safety' }), env(over), { fetcher: never }));
  expect(status).toBe(500);
  expect(body.error).toMatch(/setting/);
  expect(never).not.toHaveBeenCalled();
});

test('an unknown provider runs nothing and names no key', async () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  const { status, body } = await read(await handle(post({ domain: 'safety' }), env({ MODEL_PROVIDER: 'other' }), { fetcher: never }));
  expect(status).toBe(500);
  expect(JSON.stringify(body)).not.toMatch(/api-key|service-key/);
  expect(never).not.toHaveBeenCalled();
  quiet.mockRestore();
});

test('a good request runs a batch with the settings given and answers with its report', async () => {
  const text = `The recommended starting dosage is 10 mg once daily. ${'Take it at any time of day. '.repeat(12)}`;
  const spl = `<document><effectiveTime value="20240415"/><versionNumber value="8"/><component><section><code code="34068-7"/><title>2 DOSAGE AND ADMINISTRATION</title><text>${text}</text></section></component></document>`;
  const draft = {
    stem: 'What is the recommended starting dosage on this label?',
    choices: ['10 mg once daily', '20 mg once daily', '10 mg twice daily', '40 mg once daily'],
    answer: 0,
    explanation: 'The label recommends starting at 10 mg once daily.',
    quote: 'The recommended starting dosage is 10 mg once daily.',
  };
  const asked: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client: ModelClient = {
    messages: {
      create: jest.fn(async (params: Anthropic.MessageCreateParamsNonStreaming) => {
        asked.push(params);
        const user = String(params.messages[0].content);
        const lettered = /^([A-D])\. 10 mg once daily$/m.exec(user)?.[1];
        const judged = String(params.system).includes('belongs in a question bank');
        const answer = user.includes('Write up to') ? { questions: [draft] } : judged ? { verdict: 'useful' } : lettered !== undefined ? { verdict: lettered } : { supported: 'yes' };
        return { content: [{ type: 'text', text: JSON.stringify(answer) }], stop_reason: 'end_turn', usage: { input_tokens: 50, output_tokens: 5 } };
      }),
    },
  } as unknown as ModelClient;
  const stored: Record<string, unknown>[] = [];
  const fetcher = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (labels.some((l) => labelXml(l.setid) === url)) return new Response(spl);
    if (init?.method === 'GET') return new Response('[]', { headers: { 'Content-Range': '*/0' } });
    if (init?.method === 'POST' && url.endsWith('/questions')) stored.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    return new Response(null, { status: init?.method === 'PATCH' ? 204 : 201 });
  });
  const made = jest.fn(() => client);

  const { status, body } = await read(
    await handle(post({ domain: 'orderEntry', passages: 1, perPassage: 1 }), env({ WRITER_MODEL: 'writer-x', MODEL_EFFORT: 'low' }), { fetcher, client: made }),
  );

  expect(status).toBe(200);
  expect(body).toMatchObject({ ran: true, status: 'done', passages: 1, drafts: 1, kept: 1, usage: { inputTokens: 200, outputTokens: 20 } });
  expect(made).toHaveBeenCalledWith({ provider: 'anthropic', writerModel: 'writer-x', checkerModel: 'claude-haiku-5-5', effort: 'low' }, 'api-key');
  // Writer, usefulness, blind check, support. The bank holds nothing from this label, so nothing is compared.
  expect(asked.map((a) => a.model)).toEqual(['writer-x', 'claude-haiku-5-5', 'claude-haiku-5-5', 'claude-haiku-5-5']);
  expect(fetcher.mock.calls.some(([input]) => String(input).includes('/questions?select=stem,choices,answer&source_url=eq.'))).toBe(true);
  expect(stored).toEqual([expect.objectContaining({ domain: 'orderEntry', stem: draft.stem, quote: draft.quote, source_version: 'label version 8, 2024-04-15' })]);
  expect(stored[0]).not.toHaveProperty('status');
});
