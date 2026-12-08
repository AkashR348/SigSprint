import type Anthropic from '@anthropic-ai/sdk';

import { DOMAIN_LIMIT } from './bank.ts';
import { handle, type Env } from './handler.ts';
import type { ModelClient } from './model.ts';
import { shipped } from './shipped.ts';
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
  const spl = `<document><effectiveTime value="20240415"/><versionNumber value="8"/><component><section><code code="34067-9"/><title>1 INDICATIONS AND USAGE</title><text>${text}</text></section></component></document>`;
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
        const compared = String(params.system).includes('tests the same fact');
        const checked = judged ? { verdict: 'useful' } : compared ? { same: 'no' } : lettered !== undefined ? { verdict: lettered } : { supported: 'yes' };
        const answer = user.includes('Write up to') ? { questions: [draft] } : checked;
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
    await handle(post({ domain: 'medications', passages: 1, perPassage: 1 }), env({ WRITER_MODEL: 'writer-x', MODEL_EFFORT: 'low' }), { fetcher, client: made }),
  );

  expect(status).toBe(200);
  expect(body).toMatchObject({ ran: true, status: 'done', passages: 1, drafts: 1, kept: 1, usage: { inputTokens: 250, outputTokens: 25 } });
  expect(made).toHaveBeenCalledWith({ provider: 'anthropic', writerModel: 'writer-x', checkerModel: 'claude-haiku-5-5', effort: 'low' }, 'api-key');
  // Writer, usefulness, blind check, support, same fact: the bank holds nothing from this label, but the app ships questions.
  expect(asked.map((a) => a.model)).toEqual(['writer-x', 'claude-haiku-5-5', 'claude-haiku-5-5', 'claude-haiku-5-5', 'claude-haiku-5-5']);
  const compared = String(asked[4].messages[0].content);
  for (const q of shipped) expect(compared).toContain(`${q.stem}\n   Answer: ${q.answer}`);
  expect(fetcher.mock.calls.some(([input]) => String(input).includes('/questions?select=stem,choices,answer&source_url=eq.'))).toBe(true);
  expect(stored).toEqual([expect.objectContaining({ domain: 'medications', stem: draft.stem, quote: draft.quote, source_version: 'label version 8, 2024-04-15' })]);
  expect(stored[0]).not.toHaveProperty('status');
});

test('a request for sums outside Order Entry is refused before anything is fetched', async () => {
  never.mockClear();
  expect((await handle(post({ domain: 'medications', sums: true }), env(), { fetcher: never })).status).toBe(400);
  expect(never).not.toHaveBeenCalled();
});

test('a request for sums writes from a dosing section, solves without the choices, and stores no sum', async () => {
  const text = `The recommended dose is 20 mg/kg/day in divided doses every 8 hours. ${'Give at the start of a meal. '.repeat(12)}`;
  const spl = `<document><effectiveTime value="20240415"/><versionNumber value="8"/><component><section><code code="34068-7"/><title>2 DOSAGE AND ADMINISTRATION</title><text>${text}</text></section></component><component><section><code code="34069-5"/><title>16 HOW SUPPLIED</title><text>${'Bottles of 100 tablets. '.repeat(20)}</text></section></component></document>`;
  const draft = {
    stem: 'A drug is dosed at 20 mg/kg/day in divided doses every 8 hours. How many mg is each dose for a child who weighs 15 kg?',
    choices: ['100 mg', '300 mg', '37.5 mg', '900 mg'],
    answer: 0,
    explanation: '20 mg/kg/day times 15 kg is 300 mg a day, in 3 doses of 100 mg.',
    quote: 'The recommended dose is 20 mg/kg/day in divided doses every 8 hours.',
    sum: '20 * 15 / (24 / 8)',
  };
  const asked: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const client: ModelClient = {
    messages: {
      create: jest.fn(async (params: Anthropic.MessageCreateParamsNonStreaming) => {
        asked.push(params);
        const system = String(params.system);
        const answer = system.includes('calculation questions for')
          ? { questions: [draft] }
          : system.includes('belongs in a question bank')
            ? { verdict: 'useful' }
            : system.includes('without its answer choices')
              ? { solvable: 'yes', value: 100 }
              : system.includes('tests the same fact')
                ? { same: 'no' }
                : { supported: 'yes' };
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

  const { status, body } = await read(await handle(post({ domain: 'orderEntry', passages: 1, perPassage: 1, sums: true }), env(), { fetcher, client: () => client }));

  expect(status).toBe(200);
  expect(body).toMatchObject({ ran: true, status: 'done', passages: 1, drafts: 1, kept: 1, dropped: {} });
  // Writer, usefulness, solver, support, same fact against the app's questions.
  expect(asked).toHaveLength(5);
  expect(String(asked[4].messages[0].content)).toContain(shipped[0].stem);
  expect(String(asked[0].messages[0].content)).toContain('every 8 hours');
  expect(String(asked[0].messages[0].content)).not.toContain('Bottles of 100');
  const solver = String(asked[2].messages[0].content);
  expect(solver).toContain(draft.stem);
  for (const choice of draft.choices) expect(solver).not.toContain(choice);
  expect(stored).toEqual([expect.objectContaining({ domain: 'orderEntry', stem: draft.stem, quote: draft.quote })]);
  expect(stored[0]).not.toHaveProperty('sum');
  expect(stored[0]).not.toHaveProperty('status');
});

test('a cap set past what the same-fact check is shown is held to that, so a domain holding as many takes no more', async () => {
  const fetcher = jest.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response('[]', { headers: { 'Content-Range': `0-0/${DOMAIN_LIMIT}` } }));
  const { status, body } = await read(await handle(post({ domain: 'safety' }), env({ DOMAIN_CAP: String(DOMAIN_LIMIT * 5) }), { fetcher }));
  expect(status).toBe(200);
  expect(body).toMatchObject({ ran: false, why: 'cap', live: DOMAIN_LIMIT });
  // No batch was started: every request was a read.
  expect(fetcher.mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true);
});
