import Anthropic from '@anthropic-ai/sdk';

import type { Passage } from './bank.ts';
import { answerFromSource, clientFor, defaultSettings, supportsAnswer, writeQuestions, type ModelClient } from './model.ts';

const passage: Passage = {
  domain: 'federal',
  sourceTitle: '21 CFR Part 1306, Prescriptions (DEA)',
  sourceUrl: 'https://www.ecfr.gov/current/title-21/chapter-II/part-1306',
  sourceVersion: 'eCFR as of 2026-11-27',
  heading: '§ 1306.12 Refilling prescriptions',
  text: 'The refilling of a prescription for a controlled substance listed in Schedule II is prohibited.',
};

const draft = {
  stem: 'How many times may a Schedule II prescription be refilled?',
  choices: ['No refills', 'One refill', 'Five refills', 'Two refills'],
  answer: 0,
  explanation: 'Refilling a Schedule II prescription is prohibited.',
  quote: 'The refilling of a prescription for a controlled substance listed in Schedule II is prohibited.',
};

// A Messages API answer as the SDK returns it: an empty thinking block, then the JSON as text.
function message(text: string, over: Partial<Anthropic.Message> = {}): Anthropic.Message {
  return {
    id: 'msg_01',
    type: 'message',
    role: 'assistant',
    model: 'claude-haiku-5-5',
    content: [
      { type: 'thinking', thinking: '', signature: 'sig' },
      { type: 'text', text, citations: null },
    ],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 900, output_tokens: 210 },
    ...over,
  } as Anthropic.Message;
}

function fake(answer: Anthropic.Message | Error) {
  const create = jest.fn(async () => {
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return { client: { messages: { create } } as unknown as ModelClient, create };
}

const request = (create: jest.Mock) => (create.mock.calls[0] as unknown[])[0] as Anthropic.MessageCreateParamsNonStreaming;

test('the writer is sent the passage, the domain and the schema, on the writer model', async () => {
  const { client, create } = fake(message(JSON.stringify({ questions: [draft, draft, draft] })));
  const result = await writeQuestions(client, { ...defaultSettings, writerModel: 'writer-x', effort: 'low' }, passage, 2);

  expect(result).toEqual({ ok: true, value: [draft, draft], usage: { inputTokens: 900, outputTokens: 210 } });
  expect(create).toHaveBeenCalledTimes(1);
  const sent = request(create);
  expect(sent.model).toBe('writer-x');
  expect(sent.messages).toEqual([{ role: 'user', content: expect.stringContaining(`<passage>\n${passage.text}\n</passage>`) }]);
  expect(sent.messages[0].content).toContain('Exam domain: Federal Requirements');
  expect(sent.messages[0].content).toContain('Write up to 2 questions');
  expect(sent.system).toContain('exactly one is correct');
  expect(sent.system).toContain('Never name a choice by its letter');
  expect(sent.output_config).toEqual({ effort: 'low', format: { type: 'json_schema', schema: expect.objectContaining({ required: ['questions'] }) } });
});

test('the checker is sent the lettered choices without the answer, on the checker model', async () => {
  const { client, create } = fake(message('{"verdict":"C"}'));
  const result = await answerFromSource(client, { ...defaultSettings, checkerModel: 'checker-y' }, passage, draft);

  expect(result).toEqual({ ok: true, value: 2, usage: { inputTokens: 900, outputTokens: 210 } });
  const sent = request(create);
  expect(sent.model).toBe('checker-y');
  expect(sent.messages[0].content).toContain('A. No refills\nB. One refill\nC. Five refills\nD. Two refills');
  expect(sent.messages[0].content).not.toContain(draft.explanation);
  expect(sent.messages[0].content).not.toContain('answer');
  expect(sent.system).toContain('from the passage alone');
  expect(sent.output_config?.effort).toBe('medium');
  // Room to think as well as to answer.
  expect(sent.max_tokens).toBeGreaterThanOrEqual(16000);
});

test('the support check is sent the marked answer, the quote and the explanation, on the checker model', async () => {
  const { client, create } = fake(message('{"supported":"yes"}'));
  const result = await supportsAnswer(client, { ...defaultSettings, checkerModel: 'checker-y' }, passage, draft);

  expect(result).toEqual({ ok: true, value: true, usage: { inputTokens: 900, outputTokens: 210 } });
  const sent = request(create);
  expect(sent.model).toBe('checker-y');
  expect(sent.messages[0].content).toContain(`<passage>\n${passage.text}\n</passage>`);
  expect(sent.messages[0].content).toContain('Answer marked correct: No refills');
  expect(sent.messages[0].content).toContain(`Quote: ${draft.quote}`);
  expect(sent.messages[0].content).toContain(`Explanation: ${draft.explanation}`);
});

test('a support check that says no, or says neither, is not a yes', async () => {
  expect(await supportsAnswer(fake(message('{"supported":"no"}')).client, defaultSettings, passage, draft)).toMatchObject({ ok: true, value: false });
  expect(await supportsAnswer(fake(message('{"supported":"maybe"}')).client, defaultSettings, passage, draft)).toMatchObject({ ok: false, reason: 'unreadable' });
});

test('an unclear verdict is no answer', async () => {
  const { client } = fake(message('{"verdict":"unclear"}'));
  expect(await answerFromSource(client, defaultSettings, passage, draft)).toMatchObject({ ok: true, value: null });
});

test('a refusal refuses, and its tokens are still counted', async () => {
  const { client } = fake(message('', { stop_reason: 'refusal', content: [] }));
  expect(await writeQuestions(client, defaultSettings, passage, 2)).toEqual({
    ok: false,
    reason: 'refused',
    usage: { inputTokens: 900, outputTokens: 210 },
  });
});

test('an answer cut off at the length limit fails', async () => {
  const { client } = fake(message('{"questions":[', { stop_reason: 'max_tokens' }));
  expect(await writeQuestions(client, defaultSettings, passage, 2)).toMatchObject({ ok: false, reason: 'failed' });
});

test.each([
  ['text that is not JSON', 'Here are your questions'],
  ['JSON without the questions', '{"items":[]}'],
])('%s is unreadable', async (_, text) => {
  const { client } = fake(message(text));
  expect(await writeQuestions(client, defaultSettings, passage, 2)).toMatchObject({ ok: false, reason: 'unreadable' });
});

test('a verdict that is not one of the choices is unreadable', async () => {
  const { client } = fake(message('{"verdict":"E"}'));
  expect(await answerFromSource(client, defaultSettings, passage, draft)).toMatchObject({ ok: false, reason: 'unreadable' });
});

test('an API error fails without tokens; any other error is not swallowed', async () => {
  const apiError = new Anthropic.APIError(529, { type: 'error' }, 'Overloaded', new Headers());
  expect(await writeQuestions(fake(apiError).client, defaultSettings, passage, 2)).toEqual({
    ok: false,
    reason: 'failed',
    usage: { inputTokens: 0, outputTokens: 0 },
  });
  await expect(writeQuestions(fake(new TypeError('bug')).client, defaultSettings, passage, 2)).rejects.toThrow('bug');
});

test('an unknown provider is refused, never swapped for another', () => {
  expect(() => clientFor({ ...defaultSettings, provider: 'other' }, 'key')).toThrow('Unknown model provider "other"');
});
