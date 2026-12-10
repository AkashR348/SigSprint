import Anthropic from '@anthropic-ai/sdk';

import { domainAsks, type Passage } from './bank.ts';
import { answerFromSource, asksSameFact, clientFor, defaultSettings, judgeUseful, rewordChoices, solveFromSource, supportsAnswer, usefulVerdicts, writeQuestions, type ModelClient } from './model.ts';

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
  expect(sent.system).toContain('The stem never hands over its answer');
  expect(sent.system).toContain('a DEA drug code number');
  expect(sent.system).toContain('nothing at all about marijuana or cannabis');
  expect(sent.system).toContain('a 30-day or monthly sales limit for pseudoephedrine');
  expect(sent.system).toContain('the type size, typeface, spacing or layout a rule sets for a label');
  expect(sent.system).toContain('how an injection is given');
  expect(sent.system).toContain('unless the quote itself names both');
  expect(sent.system).toContain("a patient allergic to that same drug, which the drug's own label rules out");
  expect(sent.system).toContain('or a cross-allergy to another drug, is fair');
  expect(sent.system).toContain('- on which day a dose changes or a step of a course begins: whether the first day counts');
  expect(sent.system).toContain('if the answer can be picked without knowing the fact');
  // What the exam asks, and what it never does.
  expect(sent.messages[0].content).toContain('This domain covers: federal rules for storing, handling and disposing');
  expect(sent.system).toContain('figures from clinical trials');
  // One product's number is trivia; what an NDC is for is on the outline.
  expect(sent.system).toContain("one product's own NDC number");
  expect(sent.system).not.toContain('an NDC number');
  expect(sent.system).toContain('is contraindicated with');
  expect(sent.messages[0].content).toContain('Drug Supply Chain Security Act');
  expect(sent.system).toContain('Each question tests a different fact');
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
  expect(sent.system).toContain('"must" where the passage says "should"');
  expect(sent.system).toContain('such as a row of a dosing table for the weight or age');
  expect(sent.system).toContain('No tablet may be split unless the passage says it is scored');
});

test('a support check that says no, or says neither, is not a yes', async () => {
  expect(await supportsAnswer(fake(message('{"supported":"no"}')).client, defaultSettings, passage, draft)).toMatchObject({ ok: true, value: false });
  expect(await supportsAnswer(fake(message('{"supported":"maybe"}')).client, defaultSettings, passage, draft)).toMatchObject({ ok: false, reason: 'unreadable' });
});

test('the usefulness check is sent the domain, what it covers, and the question with its answer, but no passage', async () => {
  const { client, create } = fake(message('{"verdict":"trivia"}'));
  const result = await judgeUseful(client, { ...defaultSettings, checkerModel: 'checker-y' }, 'federal', draft);

  expect(result).toEqual({ ok: true, value: 'trivia', usage: { inputTokens: 900, outputTokens: 210 } });
  const sent = request(create);
  expect(sent.model).toBe('checker-y');
  expect(sent.messages[0].content).toContain('Exam domain: Federal Requirements\nThis domain covers: federal rules for storing');
  expect(sent.messages[0].content).toContain(`Question: ${draft.stem}\nAnswer: No refills\nWrong choices: One refill | Five refills | Two refills`);
  // It takes no passage at all: usefulness is judged from the question, truth from the source elsewhere.
  expect(sent.messages[0].content).not.toContain('<passage>');
  expect(sent.messages[0].content).not.toContain(passage.text);
  expect(sent.system).toContain('when in doubt, it is not useful');
  expect(sent.system).toContain('summed over the days of a course is trivia');
  expect(sent.system).toContain("a made-up patient's age and weight do not fit each other");
  expect(sent.system).toContain('a choice carries words that do not answer the stem');
  expect(sent.system).toContain("it uses the answer's own key word");
  expect(sent.system).toContain('totals something nobody dispenses or takes');
  expect(sent.system).toContain("one product's own NDC number");
  expect(sent.system).toContain('What an NDC, a lot number or an expiry date is for, and how one is read, is not trivia.');
  expect(sent.system).toContain('counts priming or test sprays, or averages a weekly or every-other-day dose');
  expect(sent.system).toContain("a patient allergic to that same drug, which the drug's own label rules out");
  expect(sent.system).toContain('such as milk proteins, or a cross-allergy to another drug, is not this');
  expect(sent.system).toContain('it asks on which day a dose changes or a step of a course begins');
  expect(sent.output_config?.format).toEqual({ type: 'json_schema', schema: expect.objectContaining({ properties: { verdict: { type: 'string', enum: [...usefulVerdicts] } } }) });
});

test('each usefulness verdict is read, and anything else is unreadable, never useful', async () => {
  for (const verdict of usefulVerdicts) {
    expect(await judgeUseful(fake(message(JSON.stringify({ verdict }))).client, defaultSettings, 'federal', draft)).toMatchObject({ ok: true, value: verdict });
  }
  expect(await judgeUseful(fake(message('{"verdict":"fine"}')).client, defaultSettings, 'federal', draft)).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await judgeUseful(fake(message('', { stop_reason: 'refusal', content: [] })).client, defaultSettings, 'federal', draft)).toMatchObject({ ok: false, reason: 'refused' });
});

test('the same-fact check is sent the new question and each one held, with their answers', async () => {
  const others = [
    { stem: 'A Schedule II prescription may be refilled how many times?', answer: 'It may not be refilled' },
    { stem: 'How long is a Schedule III prescription valid?', answer: 'Six months' },
  ];
  const { client, create } = fake(message('{"same":"yes"}'));
  const result = await asksSameFact(client, { ...defaultSettings, checkerModel: 'checker-y' }, draft, others);

  expect(result).toEqual({ ok: true, value: true, usage: { inputTokens: 900, outputTokens: 210 } });
  const sent = request(create);
  expect(sent.model).toBe('checker-y');
  expect(sent.messages[0].content).toBe(
    `New question: ${draft.stem}\nAnswer: No refills\n\nExisting questions:\n1. ${others[0].stem}\n   Answer: It may not be refilled\n2. ${others[1].stem}\n   Answer: Six months`,
  );
  expect(sent.system).toContain('tests the same fact');
  expect(sent.system).toContain('holds in the same exam domain, from this source or another, held once from this source and took out, or ships in its app under any domain');
  expect(sent.system).toContain('A fact counts once whichever source states it');
  // Existing questions are sent without their sources, so the prompt never asks to sort by one.
  expect(sent.system).not.toContain("the new one's source");
});

test('a same-fact check that says no, or says neither, is read as that', async () => {
  const others = [{ stem: 'How long is a Schedule III prescription valid?', answer: 'Six months' }];
  expect(await asksSameFact(fake(message('{"same":"no"}')).client, defaultSettings, draft, others)).toMatchObject({ ok: true, value: false });
  expect(await asksSameFact(fake(message('{"same":"perhaps"}')).client, defaultSettings, draft, others)).toMatchObject({ ok: false, reason: 'unreadable' });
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

// What each written question must carry, as the schema sent demands it.
const asked = (sent: Anthropic.MessageCreateParamsNonStreaming) =>
  (sent.output_config?.format?.schema as { properties: { questions: { items: { required: string[] } } } });

test('the calculation writer is sent the dosing passage and a schema that demands a sum', async () => {
  const sum = { ...draft, sum: '20 * 15 / (24 / 8)' };
  const { client, create } = fake(message(JSON.stringify({ questions: [sum] })));
  const result = await writeQuestions(client, defaultSettings, { ...passage, domain: 'orderEntry' }, 2, true);

  expect(result).toMatchObject({ ok: true, value: [sum] });
  const sent = request(create);
  expect(sent.messages[0].content).toContain('Write up to 2 calculation questions');
  expect(sent.messages[0].content).toContain(`<passage>\n${passage.text}\n</passage>`);
  expect(sent.system).toContain('"sum" is the arithmetic that gives the answer');
  expect(sent.system).toContain('Every number in "sum" is one the stem gives');
  expect(sent.system).toContain('Never use a household measure');
  expect(sent.system).toContain('comes out exactly');
  expect(sent.system).toContain('Never ask the student to choose or adjust a dose');
  // Guards against bare totals, a choice nobody could take, and an explanation that misdescribes a wrong choice.
  expect(sent.system).toContain('Never ask for a bare total of milligrams');
  // With no strength in the passage a sum is still asked, as a dose or a volume.
  expect(sent.system).toContain('ask for a dose, a daily dose or a volume per dose instead');
  expect(sent.system).toContain('never an amount nobody could dispense or take');
  expect(sent.system).toContain('A tablet or capsule is dispensed whole');
  expect(sent.system).toContain('never the water a dose is mixed in');
  expect(sent.system).toContain('an age and a weight that fit each other');
  expect(sent.system).toContain('unless the passage itself says the tablet is scored');
  expect(sent.system).toContain('Name a strength only if the passage gives it');
  expect(sent.system).toContain('says nothing about the wrong choices');
  expect(sent.system).toContain('counted one way only');
  expect(sent.system).toContain('Never ask on which day a dose changes or a step of a course begins');
  expect(sent.system).toContain('Never ask for an average daily dose of a dose not taken every day');
  expect(sent.system).toContain('Never count priming or test sprays');
  // A sum must not come to a figure the label's own table rounds differently.
  expect(sent.system).toContain('a row of a dosing table for that weight or age');
  expect(sent.system).toContain('the answer must be that figure');
  expect(asked(sent).properties.questions.items.required).toEqual(['stem', 'choices', 'answer', 'explanation', 'quote', 'sum']);
});

test('a question that is not a calculation is never asked for a sum', async () => {
  const { client, create } = fake(message(JSON.stringify({ questions: [draft] })));
  await writeQuestions(client, defaultSettings, passage, 1);
  expect(asked(request(create)).properties.questions.items.required).toEqual(['stem', 'choices', 'answer', 'explanation', 'quote']);
});

test('the solver is sent the passage and the stem, with no choices and no answer, on the checker model', async () => {
  const { client, create } = fake(message(JSON.stringify({ solvable: 'yes', value: 100 })));
  const stem = 'Amoxicillin is dosed at 20 mg/kg/day in divided doses every 8 hours. How many mg is each dose for a child who weighs 15 kg?';
  const result = await solveFromSource(client, { ...defaultSettings, checkerModel: 'checker-x' }, passage, stem);

  expect(result).toEqual({ ok: true, value: 100, usage: { inputTokens: 900, outputTokens: 210 } });
  const sent = request(create);
  expect(sent.model).toBe('checker-x');
  expect(sent.messages).toEqual([{ role: 'user', content: `Source: ${passage.sourceTitle}\nSection: ${passage.heading}\n\n<passage>\n${passage.text}\n</passage>\n\nQuestion: ${stem}` }]);
  expect(sent.system).toContain('without its answer choices');
  expect(sent.system).toContain('the passage gives its own figure for this patient');
  expect(sent.system).toContain('such as on which day a dose changes or a step of a course begins');
});

test('a solver that cannot work it gives no number, and an answer that is not one is unreadable, never a number', async () => {
  const solved = async (answer: unknown) => solveFromSource(fake(message(JSON.stringify(answer))).client, defaultSettings, passage, 'How many mg?');
  // The 0 beside "no" is a placeholder, never read as the answer.
  expect(await solved({ solvable: 'no', value: 0 })).toMatchObject({ ok: true, value: null });
  expect(await solved({ solvable: 'yes', value: '100' })).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await solved({ solvable: 'maybe', value: 100 })).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await solved({ value: 100 })).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await solved(null)).toMatchObject({ ok: false, reason: 'unreadable' });
});

test('the rewording is sent the passage, the choices in order and which is correct, on the writer model', async () => {
  const mended = ['One refill', 'Five refills', 'No refills', 'Two refills'];
  // The answer is not the first, so the letter sent is read from the draft.
  const long = { ...draft, choices: ['One refill', 'Five refills', 'No refills are allowed at all', 'Two refills'], answer: 2 };
  const { client, create } = fake(message(JSON.stringify({ choices: mended })));
  const result = await rewordChoices(client, { ...defaultSettings, writerModel: 'writer-x' }, passage, long);

  expect(result).toEqual({ ok: true, value: mended, usage: { inputTokens: 900, outputTokens: 210 } });
  const sent = request(create);
  expect(sent.model).toBe('writer-x');
  expect(sent.messages).toEqual([
    {
      role: 'user',
      content: `Exam domain: Federal Requirements\nThis domain covers: ${domainAsks.federal}.\nSource: ${passage.sourceTitle}\nSection: ${passage.heading}\n\n<passage>\n${passage.text}\n</passage>\n\nQuestion: ${long.stem}\nA. One refill\nB. Five refills\nC. No refills are allowed at all\nD. Two refills\nCorrect: C\nExplanation: ${long.explanation}`,
    },
  ]);
  expect(sent.system).toContain('the correct one is not the longest');
  expect(sent.system).toContain('never write one the passage also supports');
  expect(sent.system).toContain('stays what it was');
  // The limits the code holds the answer to, and the explanation the reworded choices must still fit.
  expect(sent.system).toContain('at most 2 longer than the longest wrong choice');
  expect(sent.system).toContain('more than 2.5 times the shortest and more than 25 longer');
  expect(sent.system).toContain('First shorten the correct choice');
  // A wrong choice is not made longer with words that do not answer the question.
  expect(sent.system).toContain('Never tack a label, a category or an aside onto a choice');
  expect(sent.system).toContain('leave it as it is, even if the lengths then stay uneven');
  expect(sent.system).toContain('Where it names or quotes a choice, keep those words in that choice');
  expect(sent.output_config?.format?.schema).toMatchObject({ required: ['choices'] });
});

test('reworded choices that come back with their letters lose them, and anything but four texts is unreadable', async () => {
  const reworded = async (answer: unknown) => rewordChoices(fake(message(JSON.stringify(answer))).client, defaultSettings, passage, draft);
  expect(await reworded({ choices: ['A. No refills', 'B. One refill', 'C. Five refills', 'D. Two refills'] })).toMatchObject({
    ok: true,
    value: ['No refills', 'One refill', 'Five refills', 'Two refills'],
  });
  for (const [a, b, c, d] of [['A) ', 'B) ', 'C) ', 'D) '], ['(A) ', '(B) ', '(C) ', '(D) '], ['A: ', 'B: ', 'C: ', 'D: '], ['A.', 'B.', 'C.', 'D.']]) {
    expect(await reworded({ choices: [`${a}No refills`, `${b}One refill`, `${c}Five refills`, `${d}Two refills`] })).toMatchObject({
      value: ['No refills', 'One refill', 'Five refills', 'Two refills'],
    });
  }
  // A letter on some, or out of order, would name the wrong choice after the shuffle: nothing is guessed.
  expect(await reworded({ choices: ['B. No refills', 'A. One refill', 'C. Five refills', 'D. Two refills'] })).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await reworded({ choices: ['A. No refills', 'One refill', 'Five refills', 'Two refills'] })).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await reworded({ choices: ['No refills', '(B) One refill', 'Five refills', 'Two refills'] })).toMatchObject({ ok: false, reason: 'unreadable' });
  // A capital and a point inside a word is no label.
  expect(await reworded({ choices: ['Vitamin A. palmitate', 'B.i.d. dosing', 'Candida', 'Giardia'] })).toMatchObject({ ok: true });
  expect(await reworded({ choices: ['No refills', 'One refill', 'Five refills'] })).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await reworded({ choices: ['No refills', 'One refill', 'Five refills', 4] })).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await reworded({ questions: [] })).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(await reworded(null)).toMatchObject({ ok: false, reason: 'unreadable' });
});

test('a refused rewording is a refusal, with what it spent', async () => {
  const { client } = fake(message('', { stop_reason: 'refusal' }));
  expect(await rewordChoices(client, defaultSettings, passage, draft)).toEqual({ ok: false, reason: 'refused', usage: { inputTokens: 900, outputTokens: 210 } });
});
