import type { BankDomain, Draft, Passage, Usage } from './bank';
import { parseRequest, runBatch, type Deps } from './generate';
import { defaultSettings, type ModelResult } from './model';
import type { BatchTotals } from './store';

const text = 'The refilling of a prescription for a controlled substance listed in Schedule II is prohibited. Prescriptions for Schedule III or IV substances may be refilled up to five times within six months.';
const passage = (n: number): Passage => ({
  domain: 'federal',
  sourceTitle: '21 CFR Part 1306, Prescriptions (DEA)',
  sourceUrl: `https://www.ecfr.gov/current/title-21/chapter-II/part-130${n}`,
  heading: '§ 1306.12',
  text,
});
const draft = (stem: string, over: Partial<Draft> = {}): Draft => ({
  stem,
  choices: ['No refills', 'One refill', 'Five refills', 'Two refills'],
  answer: 0,
  explanation: 'Refilling a Schedule II prescription is prohibited.',
  quote: 'The refilling of a prescription for a controlled substance listed in Schedule II is prohibited.',
  ...over,
});
const usage: Usage = { inputTokens: 100, outputTokens: 10 };
const ok = <T,>(value: T): ModelResult<T> => ({ ok: true, value, usage });

function setup(over: Partial<Deps> = {}, live = 0) {
  const added: { batchId: string; passage: Passage; question: Draft }[] = [];
  const finished: BatchTotals[] = [];
  const store = {
    liveCount: jest.fn(async (_d: BankDomain) => live),
    startBatch: jest.fn(async () => {}),
    addQuestion: jest.fn(async (batchId: string, p: Passage, question: Draft) => {
      added.push({ batchId, passage: p, question });
      return true;
    }),
    finishBatch: jest.fn(async (_id: string, totals: BatchTotals) => {
      finished.push(totals);
    }),
  };
  const deps: Deps = {
    settings: defaultSettings,
    cap: 400,
    store,
    loadPassages: jest.fn(async (_d: BankDomain, count: number) => ({ passages: Array.from({ length: count }, (_, i) => passage(i)), unavailable: 0 })),
    write: jest.fn(async (p: Passage) => ok([draft(`Question about ${p.sourceUrl}, what is the refill limit?`)])),
    // Agrees with wherever the shuffle put the right choice.
    check: jest.fn(async (_p: Passage, q: Pick<Draft, 'stem' | 'choices'>) => ok<number | null>(q.choices.indexOf('No refills'))),
    random: () => 0.3,
    newId: () => 'batch-1',
    ...over,
  };
  return { deps, store, added, finished };
}
const request = { domain: 'federal', passages: 2, perPassage: 1 } as const;

test('a question the checker agrees with is stored for its batch, shuffled, and nothing publishes it', async () => {
  const { deps, store, added, finished } = setup();
  const report = await runBatch(deps, request);

  expect(deps.loadPassages).toHaveBeenCalledWith('federal', 2);
  expect(deps.write).toHaveBeenCalledTimes(2);
  expect(deps.write).toHaveBeenCalledWith(passage(0), 1);
  expect(store.startBatch).toHaveBeenCalledWith('batch-1', 'federal', defaultSettings);
  expect(added).toHaveLength(2);
  for (const row of added) {
    expect(row.batchId).toBe('batch-1');
    expect(row.question.choices[row.question.answer]).toBe('No refills');
    expect(row.question).not.toHaveProperty('status');
  }
  // The checker saw the shuffled choices and no answer.
  expect((deps.check as jest.Mock).mock.calls[0][1]).toEqual({ stem: added[0].question.stem, choices: added[0].question.choices });
  const totals = { passages: 2, sourcesUnavailable: 0, drafts: 2, kept: 2, dropped: {}, usage: { inputTokens: 400, outputTokens: 40 } };
  expect(finished).toEqual([totals]);
  expect(report).toEqual({ ran: true, batchId: 'batch-1', ...totals });
});

test.each([
  ['disagrees', ok<number | null>(3), 'checkerDisagreed'],
  ['cannot tell', ok<number | null>(null), 'checkerUnclear'],
  ['refuses', { ok: false, reason: 'refused', usage } as const, 'checkerRefused'],
  ['fails', { ok: false, reason: 'failed', usage } as const, 'checkerFailed'],
])('a question is dropped when the checker %s', async (_, verdict, why) => {
  const { deps, added, finished } = setup({ check: jest.fn(async () => verdict), random: () => 0.99 });
  await runBatch(deps, request);
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ drafts: 2, kept: 0, dropped: { [why]: 2 } });
});

test('a draft that fails a code check never reaches the checker', async () => {
  const { deps, added, finished } = setup({ write: jest.fn(async () => ok([draft('Which refill limit applies to Schedule II?', { quote: 'Schedule II drugs are never refilled, ever.' })])) });
  await runBatch(deps, { ...request, passages: 1 });
  expect(deps.check).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { quote: 1 }, usage });
});

test('the same stem twice in a batch is kept once', async () => {
  const { deps, added, finished } = setup({ write: jest.fn(async () => ok([draft('Which refill limit applies to Schedule II?')])) });
  await runBatch(deps, request);
  expect(added).toHaveLength(1);
  expect(finished[0]).toMatchObject({ kept: 1, dropped: { duplicate: 1 } });
});

test('a stem the bank already holds is counted as a duplicate', async () => {
  const { deps, store, finished } = setup();
  store.addQuestion.mockResolvedValue(false);
  await runBatch(deps, request);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { duplicate: 2 } });
});

test('a writer that refuses or fails yields nothing for its passage, and nothing is made up', async () => {
  const refused = setup({ write: jest.fn(async () => ({ ok: false, reason: 'refused', usage }) as const) });
  await runBatch(refused.deps, request);
  expect(refused.deps.check).not.toHaveBeenCalled();
  expect(refused.added).toEqual([]);
  expect(refused.finished[0]).toMatchObject({ drafts: 0, kept: 0, dropped: { writerRefused: 2 }, usage: { inputTokens: 200, outputTokens: 20 } });

  const failed = setup({ write: jest.fn(async () => ({ ok: false, reason: 'unreadable', usage }) as const) });
  await runBatch(failed.deps, request);
  expect(failed.finished[0]).toMatchObject({ kept: 0, dropped: { writerFailed: 2 } });
});

test('something that is not a question is dropped, not thrown on', async () => {
  const { deps, finished } = setup({ write: jest.fn(async () => ok([null as unknown as Draft])) });
  await runBatch(deps, { ...request, passages: 1 });
  expect(finished[0]).toMatchObject({ dropped: { notAnObject: 1 } });
});

test('sources that could not be read are reported', async () => {
  const { deps, finished } = setup({ loadPassages: jest.fn(async () => ({ passages: [passage(0)], unavailable: 1 })) });
  await runBatch(deps, request);
  expect(finished[0]).toMatchObject({ passages: 1, sourcesUnavailable: 1, kept: 1 });
});

test('at the cap a batch spends nothing', async () => {
  const { deps, store } = setup({}, 400);
  expect(await runBatch(deps, request)).toEqual({ ran: false, why: 'cap', live: 400 });
  expect(store.liveCount).toHaveBeenCalledWith('federal');
  expect(store.startBatch).not.toHaveBeenCalled();
  expect(deps.loadPassages).not.toHaveBeenCalled();
  expect(deps.write).not.toHaveBeenCalled();
});

test('a request names a known domain and stays within the limits', () => {
  expect(parseRequest({ domain: 'safety' })).toEqual({ domain: 'safety', passages: 3, perPassage: 2 });
  expect(parseRequest({ domain: 'orderEntry', passages: 5, perPassage: 3 })).toEqual({ domain: 'orderEntry', passages: 5, perPassage: 3 });
  for (const bad of [null, 'safety', {}, { domain: 'law' }, { domain: 'safety', passages: 6 }, { domain: 'safety', passages: 0 }, { domain: 'safety', perPassage: 1.5 }, { domain: 'safety', passages: '2' }]) {
    expect(parseRequest(bad)).toBeNull();
  }
});
