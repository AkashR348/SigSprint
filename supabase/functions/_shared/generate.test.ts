import { DOMAIN_LIMIT, SOURCE_LIMIT, type BankDomain, type Draft, type Known, type Passage, type Usage } from './bank.ts';
import { parseRequest, runBatch, type Deps } from './generate.ts';
import { defaultSettings, type ModelResult, type ModelSettings, type UsefulVerdict } from './model.ts';
import type { BatchTotals } from './store.ts';

const text = 'The refilling of a prescription for a controlled substance listed in Schedule II is prohibited. Prescriptions for Schedule III or IV substances may be refilled up to five times within six months.';
const passage = (n: number): Passage => ({
  domain: 'federal',
  sourceTitle: '21 CFR Part 1306, Prescriptions (DEA)',
  sourceUrl: `https://www.ecfr.gov/current/title-21/chapter-II/part-130${n}`,
  sourceVersion: 'eCFR as of 2026-11-27',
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

function setup(over: Partial<Deps> = {}, live = 0, held: Known[] = [], around: Known[] = []) {
  const added: { batchId: string; passage: Passage; question: Draft }[] = [];
  const finished: (BatchTotals & { status: 'done' | 'failed' })[] = [];
  const store = {
    liveCount: jest.fn(async (_d: BankDomain) => live),
    batchesSince: jest.fn(async (_since: Date) => 3),
    startBatch: jest.fn(async (_id: string, _d: BankDomain, _s: ModelSettings) => true),
    // A new list each time, as a fresh read of the bank is.
    questionsFrom: jest.fn(async (_url: string, _d: BankDomain) => [...held]),
    questionsIn: jest.fn(async (_d: BankDomain) => [...around]),
    addQuestion: jest.fn(async (batchId: string, p: Passage, question: Draft) => {
      added.push({ batchId, passage: p, question });
      return true;
    }),
    finishBatch: jest.fn(async (_id: string, status: 'done' | 'failed', totals: BatchTotals) => {
      finished.push({ status, ...totals });
    }),
  };
  const deps: Deps = {
    settings: defaultSettings,
    cap: 400,
    dailyBatches: 40,
    budgetMs: 90_000,
    store,
    loadPassages: jest.fn(async (_d: BankDomain, count: number) => ({ passages: Array.from({ length: count }, (_, i) => passage(i)), unavailable: 0, failed: [] })),
    write: jest.fn(async (p: Passage) => ok([draft(`Question about ${p.sourceUrl}, what is the refill limit?`)])),
    // Agrees with wherever the shuffle put the right choice.
    check: jest.fn(async (_p: Passage, q: Pick<Draft, 'stem' | 'choices'>) => ok<number | null>(q.choices.indexOf('No refills'))),
    solve: jest.fn(async () => ok<number | null>(100)),
    reword: jest.fn(async () => ok(['No refills', 'One refill', 'Five refills', 'Two refills'])),
    supports: jest.fn(async () => ok(true)),
    useful: jest.fn(async () => ok<UsefulVerdict>('useful')),
    sameFact: jest.fn(async () => ok(false)),
    shipped: [],
    random: () => 0.3,
    newId: () => 'batch-1',
    now: () => new Date('2026-12-01T21:30:00Z'),
    ...over,
  };
  return { deps, store, added, finished };
}
const request = { domain: 'federal', passages: 2, perPassage: 1 } as const;

test('a question the checker agrees with is stored for its batch, shuffled, and nothing publishes it', async () => {
  const { deps, store, added, finished } = setup();
  const report = await runBatch(deps, request);

  expect(deps.loadPassages).toHaveBeenCalledWith('federal', 2, false);
  expect(deps.solve).not.toHaveBeenCalled();
  // Choices of like length are never sent back.
  expect(deps.reword).not.toHaveBeenCalled();
  expect(deps.write).toHaveBeenCalledTimes(2);
  expect(deps.write).toHaveBeenCalledWith(passage(0), 1, false);
  expect(store.startBatch).toHaveBeenCalledWith('batch-1', 'federal', defaultSettings);
  expect(added).toHaveLength(2);
  for (const row of added) {
    expect(row.batchId).toBe('batch-1');
    expect(row.question.choices[row.question.answer]).toBe('No refills');
    expect(row.question).not.toHaveProperty('status');
  }
  // The checker saw the shuffled choices and no answer.
  expect((deps.check as jest.Mock).mock.calls[0][1]).toEqual({ stem: added[0].question.stem, choices: added[0].question.choices });
  // The second check is shown the whole stored question, answer included.
  expect((deps.supports as jest.Mock).mock.calls[0]).toEqual([added[0].passage, added[0].question]);
  expect(store.batchesSince).toHaveBeenCalledWith(new Date('2026-12-01T00:00:00Z'));
  // The usefulness check sees the stored question and its domain.
  expect((deps.useful as jest.Mock).mock.calls[0]).toEqual(['federal', added[0].question]);
  // The bank holds nothing, so the first has nothing to compare with and pays for no call; the second is compared with the first.
  expect(store.questionsFrom).toHaveBeenCalledWith(passage(0).sourceUrl, passage(0).domain);
  expect(store.questionsIn.mock.calls).toEqual([['federal']]);
  expect(deps.sameFact).toHaveBeenCalledTimes(1);
  // Four calls a passage: writer, usefulness, checker, support; and the one comparison.
  const totals = { passages: 2, sourcesUnavailable: 0, drafts: 2, kept: 2, dropped: {}, usage: { inputTokens: 900, outputTokens: 90 } };
  expect(finished).toEqual([{ status: 'done', ...totals }]);
  expect(report).toEqual({ ran: true, batchId: 'batch-1', status: 'done', ...totals, unavailable: [], reworded: { tried: 0, passed: 0, kept: [] } });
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
  expect(deps.supports).not.toHaveBeenCalled();
  expect(finished[0]).toMatchObject({ drafts: 2, kept: 0, dropped: { [why]: 2 } });
});

test.each([
  ['says the quote or explanation is not borne out', ok(false), 'unsupported'],
  ['refuses', { ok: false, reason: 'refused', usage } as const, 'supportRefused'],
  ['fails', { ok: false, reason: 'unreadable', usage } as const, 'supportFailed'],
])('a question the checker agreed with is still dropped when the support check %s', async (_, verdict, why) => {
  const { deps, added, finished } = setup({ supports: jest.fn(async () => verdict) });
  await runBatch(deps, request);
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { [why]: 2 } });
});

test.each([
  ['trivia', 'trivia'],
  ['beyond a technician', 'beyondTechnician'],
  ['outside its domain', 'offDomain'],
  ['poorly formed', 'poorlyFormed'],
] as const)('a question judged %s is dropped under that name before the other checks are paid for', async (_, verdict) => {
  const { deps, added, finished } = setup({ useful: jest.fn(async () => ok<UsefulVerdict>(verdict)) });
  await runBatch(deps, request);
  expect(added).toEqual([]);
  expect(deps.check).not.toHaveBeenCalled();
  expect(deps.supports).not.toHaveBeenCalled();
  // The writer and the usefulness check, for each of two passages.
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { [verdict]: 2 }, usage: { inputTokens: 400, outputTokens: 40 } });
});

test.each([
  ['refuses', { ok: false, reason: 'refused', usage } as const, 'usefulRefused'],
  ['fails', { ok: false, reason: 'unreadable', usage } as const, 'usefulFailed'],
])('a question is dropped, never kept unjudged, when the usefulness check %s', async (_, verdict, why) => {
  const { deps, added, finished } = setup({ useful: jest.fn(async () => verdict) });
  await runBatch(deps, request);
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { [why]: 2 } });
});

const held: Known[] = [{ stem: 'How many times may a Schedule II prescription be refilled?', answer: 'It may not be refilled' }];

test('a question is compared with those the bank holds from its source, and dropped when one asks the same fact', async () => {
  const { deps, store, added, finished } = setup({ sameFact: jest.fn(async () => ok(true)) }, 0, held);
  await runBatch(deps, { ...request, passages: 1 });
  expect(store.questionsFrom).toHaveBeenCalledTimes(1);
  expect(store.questionsFrom).toHaveBeenCalledWith(passage(0).sourceUrl, passage(0).domain);
  const [question, others] = (deps.sameFact as jest.Mock).mock.calls[0];
  expect(question.choices[question.answer]).toBe('No refills');
  expect(others).toEqual(held);
  expect(added).toEqual([]);
  // Writer, usefulness, checker, support and the comparison.
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { sameFact: 1 }, usage: { inputTokens: 500, outputTokens: 50 } });
});

test('a question that asks something new of the same source is kept', async () => {
  const { deps, added, finished } = setup({}, 0, held);
  await runBatch(deps, { ...request, passages: 1 });
  expect(deps.sameFact).toHaveBeenCalledTimes(1);
  expect(added).toHaveLength(1);
  expect(finished[0]).toMatchObject({ kept: 1, dropped: {} });
});

test('a question that repeats one shipped in the app under any domain is dropped, though the bank holds nothing from its source', async () => {
  // A Federal draft from the recall rule is caught by a question the app ships under Patient Safety.
  const inApp: Known[] = [{ stem: 'Which recall class is for a product that may cause serious harm or death?', answer: 'Class I' }];
  const { deps, added, finished } = setup({ sameFact: jest.fn(async () => ok(true)), shipped: inApp });
  await runBatch(deps, { ...request, passages: 1 });
  expect((deps.sameFact as jest.Mock).mock.calls[0][1]).toEqual(inApp);
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { sameFact: 1 } });
});

test.each([
  ['refuses', { ok: false, reason: 'refused', usage } as const, 'sameFactRefused'],
  ['fails', { ok: false, reason: 'failed', usage } as const, 'sameFactFailed'],
])('a question is dropped, never kept uncompared, when the comparison %s', async (_, verdict, why) => {
  const { deps, added, finished } = setup({ sameFact: jest.fn(async () => verdict) }, 0, held);
  await runBatch(deps, { ...request, passages: 1 });
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { [why]: 1 } });
});

test('two drafts in one batch that ask the same fact are compared one after the other, and one is kept', async () => {
  const first = draft('How many refills does a Schedule II prescription allow?');
  const second = draft('A Schedule II prescription may be refilled how many times?');
  // Same fact whenever there is anything to compare with.
  const sameFact = jest.fn(async (_q: Draft, others: readonly Known[]) => ok(others.length > 0));
  const { deps, store, added, finished } = setup({ write: jest.fn(async () => ok([first, second])), sameFact });
  await runBatch(deps, { ...request, passages: 1 });
  expect(store.questionsFrom).toHaveBeenCalledTimes(1);
  expect(added).toHaveLength(1);
  // The second was shown the first, with the text of its answer.
  expect(sameFact).toHaveBeenCalledTimes(1);
  expect(sameFact.mock.calls[0][1]).toEqual([{ stem: added[0].question.stem, answer: 'No refills' }]);
  expect(finished[0]).toMatchObject({ drafts: 2, kept: 1, dropped: { sameFact: 1 } });
});

test('a source that already holds as many questions as can be compared takes no more', async () => {
  const full = Array.from({ length: SOURCE_LIMIT }, (_, i) => ({ stem: `Held question ${i}?`, answer: 'An answer' }));
  const { deps, added, finished } = setup({}, 0, full);
  await runBatch(deps, { ...request, passages: 1 });
  expect(deps.sameFact).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { sourceFull: 1 } });
});

test('after a write fails, the next question from that source is compared with a fresh read of the bank', async () => {
  const first = draft('How many refills does a Schedule II prescription allow?');
  const second = draft('Which refill limit applies to a Schedule II prescription?');
  const { deps, store } = setup({ write: jest.fn(async () => ok([first, second])) });
  // The write is refused to our eyes, though the row may have landed.
  store.addQuestion.mockRejectedValueOnce(new Error('The bank answered 500'));
  await expect(runBatch(deps, { ...request, passages: 1 })).rejects.toThrow('The bank answered 500');
  expect(store.questionsFrom).toHaveBeenCalledTimes(2);
});

// A clock that moves on by `step` ms each time it is read.
function ticking(step: number) {
  let at = new Date('2026-12-01T21:30:00Z').getTime() - step;
  return () => new Date((at += step));
}

test('past its time budget a batch starts no new call, drops what is left under that name, and is still closed', async () => {
  // Read for the day's count, for the deadline, then before the writer: the third read is already late.
  const { deps, added, finished } = setup({ now: ticking(60_000), budgetMs: 60_000 });
  const report = await runBatch(deps, request);
  expect(deps.write).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished).toEqual([expect.objectContaining({ status: 'done', kept: 0, dropped: { outOfTime: 2 }, usage: { inputTokens: 0, outputTokens: 0 } })]);
  expect(report).toMatchObject({ ran: true, status: 'done' });
});

test('a batch that runs out of time partway keeps what it finished and pays for nothing more', async () => {
  // One passage: the writer and the usefulness check are in time, the blind check would start too late.
  const { deps, added, finished } = setup({ now: ticking(10_000), budgetMs: 25_000 });
  await runBatch(deps, { ...request, passages: 1 });
  expect(deps.write).toHaveBeenCalledTimes(1);
  expect(deps.useful).toHaveBeenCalledTimes(1);
  expect(deps.check).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ status: 'done', drafts: 1, kept: 0, dropped: { outOfTime: 1 }, usage: { inputTokens: 200, outputTokens: 20 } });
});

test('a stem already kept, or a full domain, is dropped before the comparison is paid for', async () => {
  const stem = 'Which refill limit applies to Schedule II?';
  const twice = setup({ write: jest.fn(async () => ok([draft(stem), draft(stem)])) }, 0, held);
  await runBatch(twice.deps, { ...request, passages: 1 });
  expect(twice.deps.sameFact).toHaveBeenCalledTimes(1);
  expect(twice.finished[0]).toMatchObject({ kept: 1, dropped: { duplicate: 1 } });

  const full = setup({ write: jest.fn(async () => ok([draft(stem), draft('How many refills does Schedule II allow in all?')])) }, 399, held);
  await runBatch(full.deps, { ...request, passages: 1 });
  expect(full.deps.sameFact).toHaveBeenCalledTimes(1);
  expect(full.finished[0]).toMatchObject({ kept: 1, dropped: { overCap: 1 } });
});

test('two sources that state one fact are compared within a batch, one after the other, and one question is kept', async () => {
  const sameFact = jest.fn(async (_q: Draft, _others: readonly Known[]) => ok(true));
  const { deps, store, added, finished } = setup({ sameFact });
  await runBatch(deps, request);
  expect(store.questionsFrom).toHaveBeenCalledTimes(2);
  // The first found nothing held; the second is shown the first, kept a moment before from another source.
  expect(sameFact).toHaveBeenCalledTimes(1);
  expect(sameFact.mock.calls[0][1]).toEqual([{ stem: added[0].question.stem, answer: 'No refills' }]);
  expect(added).toHaveLength(1);
  expect(finished[0]).toMatchObject({ kept: 1, dropped: { sameFact: 1 } });
});

test('a question is compared with what its domain holds from other sources, each listed once', async () => {
  const elsewhere = { stem: 'Which schedule of drug may never be refilled?', answer: 'Schedule II' };
  // The domain's list repeats what the source's own list gave.
  const sameFact = jest.fn(async (_q: Draft, _others: readonly Known[]) => ok(true));
  const { deps, store, added, finished } = setup({ sameFact }, 0, held, [elsewhere, held[0]]);
  await runBatch(deps, { ...request, passages: 1 });
  expect(store.questionsIn.mock.calls).toEqual([['federal']]);
  expect(sameFact.mock.calls[0][1]).toEqual([...held, elsewhere]);
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { sameFact: 1 } });
});

test('a bank that cannot say what its domain holds fails the batch, and nothing is kept uncompared', async () => {
  const { deps, store, added, finished } = setup();
  store.questionsIn.mockRejectedValue(new Error('The bank answered 500'));
  await expect(runBatch(deps, request)).rejects.toThrow('The bank answered 500');
  expect(added).toEqual([]);
  expect(finished).toEqual([expect.objectContaining({ status: 'failed', kept: 0 })]);
});

test('a domain whose list would be cut short takes no more, since the comparison would not be shown all of it', async () => {
  const many = Array.from({ length: DOMAIN_LIMIT }, (_, i) => ({ stem: `Held question ${i}?`, answer: 'An answer' }));
  const { deps, added, finished } = setup({ cap: DOMAIN_LIMIT + 10 }, 0, [], many);
  await runBatch(deps, { ...request, passages: 1 });
  expect(deps.sameFact).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { overCap: 1 } });
});

test('a bank that cannot say what it holds from a source fails the batch, and nothing is kept uncompared', async () => {
  const { deps, store, added, finished } = setup();
  store.questionsFrom.mockRejectedValue(new Error('The bank answered 500'));
  await expect(runBatch(deps, request)).rejects.toThrow('The bank answered 500');
  expect(added).toEqual([]);
  expect(finished).toEqual([expect.objectContaining({ status: 'failed', kept: 0 })]);
});

test('a draft that fails a code check never reaches the checker', async () => {
  const { deps, added, finished } = setup({ write: jest.fn(async () => ok([draft('Which refill limit applies to Schedule II?', { quote: 'Schedule II drugs are never refilled, ever.' })])) });
  await runBatch(deps, { ...request, passages: 1 });
  expect(deps.useful).not.toHaveBeenCalled();
  expect(deps.check).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0]).toMatchObject({ kept: 0, dropped: { quote: 1 }, usage });
});

test('the same stem twice in a batch is kept once', async () => {
  const stem = 'Which refill limit applies to Schedule II?';
  const { deps, added, finished } = setup({ write: jest.fn(async () => ok([draft(stem), draft(stem)])) });
  await runBatch(deps, { ...request, passages: 1 });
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
  const { deps, finished } = setup({ loadPassages: jest.fn(async () => ({ passages: [passage(0)], unavailable: 1, failed: [{ source: '21 CFR Part 1305', why: 'answered 503' }] })) });
  const report = await runBatch(deps, request);
  expect(finished[0]).toMatchObject({ passages: 1, sourcesUnavailable: 1, kept: 1 });
  // Which source and why reaches the caller, so a person can tell a moved page from an empty one.
  expect(report).toMatchObject({ unavailable: [{ source: '21 CFR Part 1305', why: 'answered 503' }] });
  expect(report).not.toHaveProperty('sums');
});

test('a draft the checker drops does not block a sound one with the same stem', async () => {
  const stem = 'Which refill limit applies to a Schedule II prescription?';
  const wrong = draft(stem, { choices: ['One refill', 'No refills', 'Five refills', 'Two refills'] });
  const { deps, added, finished } = setup({ write: jest.fn(async () => ok([wrong, draft(stem)])) });
  await runBatch(deps, { ...request, passages: 1 });
  expect(added).toHaveLength(1);
  expect(added[0].question.choices[added[0].question.answer]).toBe('No refills');
  expect(finished[0]).toMatchObject({ drafts: 2, kept: 1, dropped: { checkerDisagreed: 1 } });
});

test('a batch stores only as many questions as the cap has room for', async () => {
  const { deps, added, finished } = setup({}, 399);
  await runBatch(deps, request);
  expect(added).toHaveLength(1);
  expect(finished[0]).toMatchObject({ kept: 1, dropped: { overCap: 1 } });
});

test('a batch that breaks partway is closed as failed, with the tokens it had spent', async () => {
  const { deps, store, finished } = setup();
  store.addQuestion.mockRejectedValueOnce(new Error('The bank answered 500'));
  await expect(runBatch(deps, request)).rejects.toThrow('The bank answered 500');
  // The other passage still ran to its end and is counted.
  expect(finished).toEqual([expect.objectContaining({ status: 'failed', drafts: 2, kept: 1, usage: { inputTokens: 800, outputTokens: 80 } })]);
});

test('a batch whose sources cannot be loaded at all is closed as failed', async () => {
  const { deps, finished } = setup({ loadPassages: jest.fn(async () => Promise.reject(new Error('no network'))) });
  await expect(runBatch(deps, request)).rejects.toThrow('no network');
  expect(finished).toEqual([expect.objectContaining({ status: 'failed', kept: 0, usage: { inputTokens: 0, outputTokens: 0 } })]);
});

test('a request sent twice with the same id runs once', async () => {
  const id = '0b0e7c1e-6a8f-4f0e-9d5e-2f1c3a4b5c6d';
  const { deps, store } = setup();
  store.startBatch.mockResolvedValue(false);
  expect(await runBatch(deps, { ...request, id })).toEqual({ ran: false, why: 'alreadyRun', batchId: id });
  expect(store.startBatch).toHaveBeenCalledWith(id, 'federal', defaultSettings);
  expect(deps.loadPassages).not.toHaveBeenCalled();
  expect(deps.write).not.toHaveBeenCalled();
});

test('past the day\'s batch limit nothing is spent', async () => {
  const { deps, store } = setup({ dailyBatches: 3 });
  expect(await runBatch(deps, request)).toEqual({ ran: false, why: 'dailyLimit', today: 3 });
  expect(store.startBatch).not.toHaveBeenCalled();
  expect(deps.write).not.toHaveBeenCalled();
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
  const id = '0b0e7c1e-6a8f-4f0e-9d5e-2f1c3a4b5c6d';
  expect(parseRequest({ domain: 'safety', id })).toEqual({ domain: 'safety', passages: 3, perPassage: 2, id });
  expect(parseRequest({ domain: 'safety', id: 'batch-1' })).toBeNull();
  for (const bad of [null, 'safety', {}, { domain: 'law' }, { domain: 'safety', passages: 6 }, { domain: 'safety', passages: 0 }, { domain: 'safety', perPassage: 1.5 }, { domain: 'safety', passages: '2' }]) {
    expect(parseRequest(bad)).toBeNull();
  }
});

const dosing: Passage = {
  domain: 'orderEntry',
  sourceTitle: 'Amoxil label, DailyMed',
  sourceUrl: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=abc',
  sourceVersion: 'label version 8, 2024-04-15',
  heading: '2 DOSAGE AND ADMINISTRATION',
  text: 'For mild infections the recommended dose is 20 mg/kg/day in divided doses every 8 hours.',
};
const sum = (over: Partial<Draft> = {}): Draft => ({
  stem: 'Amoxicillin is dosed at 20 mg/kg/day in divided doses every 8 hours. How many mg is each dose for a child who weighs 15 kg?',
  choices: ['100 mg', '300 mg', '37.5 mg', '900 mg'],
  answer: 0,
  explanation: '20 mg/kg/day times 15 kg is 300 mg a day; every 8 hours is 3 doses, so each is 100 mg.',
  quote: 'the recommended dose is 20 mg/kg/day in divided doses every 8 hours',
  sum: '20 * 15 / (24 / 8)',
  ...over,
});
const sums = (drafts: Draft[], over: Partial<Deps> = {}) =>
  setup({
    loadPassages: jest.fn(async () => ({ passages: [dosing], unavailable: 0, failed: [] })),
    write: jest.fn(async () => ok(drafts)),
    ...over,
  });
const sumRequest = { domain: 'orderEntry', passages: 1, perPassage: 1, sums: true } as const;

test('a calculation is asked of the dosing passages, solved without its choices, and stored when the solver agrees', async () => {
  const { deps, added, finished } = sums([sum()]);
  const report = await runBatch(deps, sumRequest);
  // The working code checked goes back to the caller, for the person who reads the lot.
  expect(report).toMatchObject({ sums: [{ stem: sum().stem, sum: '20 * 15 / (24 / 8)' }] });

  expect(deps.loadPassages).toHaveBeenCalledWith('orderEntry', 1, true);
  expect(deps.write).toHaveBeenCalledWith(dosing, 1, true);
  // The solver is shown the stem alone; the pick-a-choice check is not used for a sum.
  expect(deps.solve).toHaveBeenCalledWith(dosing, sum().stem);
  expect(deps.check).not.toHaveBeenCalled();
  expect(deps.useful).toHaveBeenCalledTimes(1);
  expect(deps.supports).toHaveBeenCalledTimes(1);
  expect(added).toHaveLength(1);
  expect(added[0].question.choices[added[0].question.answer]).toBe('100 mg');
  expect(finished[0]).toMatchObject({ status: 'done', kept: 1, dropped: {} });
});

test.each([
  ['a sum that does not come to the answer', sum({ answer: 1 }), 'sumAnswer'],
  ['a number the stem never gives', sum({ sum: '20 * 15 / 3' }), 'sumNumbers'],
  ['a dose the label does not state', sum({ stem: sum().stem.replace('20 mg/kg/day', '25 mg/kg/day'), sum: '25 * 15 / (24 / 8)', choices: ['125 mg', '375 mg', '46.88 mg', '1,125 mg'] }), 'sumFigure'],
  ['a trailing zero', sum({ choices: ['100 mg', '300 mg', '37.50 mg', '900 mg'] }), 'sumWriting'],
  ['a choice that is not an amount', sum({ choices: ['100 mg', '300 mg', 'It depends', '900 mg'] }), 'sumChoices'],
  ['no sum at all', sum({ sum: undefined }), 'sumShape'],
  ['a quote that is not on the label', sum({ quote: 'the recommended dose is 20 mg/kg/day in divided doses every 12 hours' }), 'quote'],
])('%s is dropped before any model is paid for', async (_, bad, why) => {
  const { deps, added, finished } = sums([bad]);
  await runBatch(deps, sumRequest);
  expect(deps.useful).not.toHaveBeenCalled();
  expect(deps.solve).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0].dropped).toEqual({ [why]: 1 });
});

test.each([
  ['comes to another number', ok<number | null>(300), 'solverDisagreed'],
  ['cannot work it', ok<number | null>(null), 'solverUnclear'],
  ['refuses', { ok: false, reason: 'refused', usage } as const, 'solverRefused'],
  ['fails', { ok: false, reason: 'failed', usage } as const, 'solverFailed'],
  ['answers unreadably', { ok: false, reason: 'unreadable', usage } as const, 'solverFailed'],
])('a calculation whose solver %s is dropped, never kept unchecked', async (_, solved, why) => {
  const { deps, added, finished } = sums([sum()], { solve: jest.fn(async () => solved as ModelResult<number | null>) });
  await runBatch(deps, sumRequest);
  expect(deps.supports).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0].dropped).toEqual({ [why]: 1 });
  // useful and the solver were both paid for.
  expect(finished[0].usage).toEqual({ inputTokens: 300, outputTokens: 30 });
});

test('a request for sums is allowed for Order Entry alone', () => {
  expect(parseRequest({ domain: 'orderEntry', sums: true })).toEqual({ domain: 'orderEntry', passages: 3, perPassage: 2, sums: true });
  expect(parseRequest({ domain: 'orderEntry', sums: false })).toEqual({ domain: 'orderEntry', passages: 3, perPassage: 2 });
  expect(parseRequest({ domain: 'medications', sums: true })).toBeNull();
  expect(parseRequest({ domain: 'orderEntry', sums: 'yes' })).toBeNull();
  const id = '123e4567-e89b-42d3-a456-426614174000';
  expect(parseRequest({ domain: 'orderEntry', sums: true, id })).toEqual({ domain: 'orderEntry', passages: 3, perPassage: 2, id, sums: true });
});

const tooLong = (over: Partial<Draft> = {}) =>
  draft('How many times may a Schedule II prescription be refilled?', { choices: ['No refills are allowed at all', 'One refill', 'Five refills', 'Two refills'], ...over });
const one = { domain: 'federal', passages: 1, perPassage: 1 } as const;

test('a draft whose answer is the longest is reworded once, and every check then reads the new choices', async () => {
  const { deps, added, finished } = setup({ write: jest.fn(async () => ok([tooLong()])) });
  const report = await runBatch(deps, one);

  // The writer's own draft is sent, before any shuffle, so the order that comes back is the order sent.
  expect(deps.reword).toHaveBeenCalledTimes(1);
  expect(deps.reword).toHaveBeenCalledWith(passage(0), tooLong());
  expect(added).toHaveLength(1);
  const kept = added[0].question;
  expect([...kept.choices].sort()).toEqual(['Five refills', 'No refills', 'One refill', 'Two refills']);
  expect(kept.choices[kept.answer]).toBe('No refills');
  // Stem, quote and explanation are the writer's, untouched.
  expect(kept).toMatchObject({ stem: tooLong().stem, quote: tooLong().quote, explanation: tooLong().explanation });
  expect((deps.useful as jest.Mock).mock.calls[0][1]).toEqual(kept);
  expect((deps.check as jest.Mock).mock.calls[0][1]).toEqual({ stem: kept.stem, choices: kept.choices });
  expect((deps.supports as jest.Mock).mock.calls[0][1]).toEqual(kept);
  // Five calls: writer, reword, usefulness, checker, support.
  expect(finished[0]).toMatchObject({ kept: 1, dropped: {}, usage: { inputTokens: 500, outputTokens: 50 } });
  expect(report).toMatchObject({ reworded: { tried: 1, passed: 1, kept: [tooLong().stem] } });
});

test('one choice far longer than another is reworded too', async () => {
  const long = 'Five refills within six months of the date on which it was issued';
  const { deps, added } = setup({ write: jest.fn(async () => ok([tooLong({ choices: ['No refills', 'One refill', long, 'Two refills'] })])) });
  const report = await runBatch(deps, one);
  expect(deps.reword).toHaveBeenCalledTimes(1);
  expect(added).toHaveLength(1);
  expect(report).toMatchObject({ reworded: { tried: 1, passed: 1 } });
});

test('a draft still too long after its one rewording is dropped, and is not sent a second time', async () => {
  const { deps, added, finished } = setup({
    write: jest.fn(async () => ok([tooLong()])),
    reword: jest.fn(async () => ok(['No refills are allowed', 'One refill', 'Five refills', 'Two refills'])),
  });
  const report = await runBatch(deps, one);
  expect(deps.reword).toHaveBeenCalledTimes(1);
  expect(deps.useful).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0].dropped).toEqual({ longest: 1 });
  expect(report).toMatchObject({ reworded: { tried: 1, passed: 0, kept: [] } });
});

test('reworded choices are held to every code check: a catch-all that comes back is dropped', async () => {
  const { deps, added, finished } = setup({
    write: jest.fn(async () => ok([tooLong()])),
    reword: jest.fn(async () => ok(['No refills', 'One refill', 'Five refills', 'All of the above'])),
  });
  await runBatch(deps, one);
  expect(added).toEqual([]);
  expect(finished[0].dropped).toEqual({ catchAll: 1 });
});

test.each([
  ['refuses', 'refused', 'rewordRefused'],
  ['fails', 'failed', 'rewordFailed'],
  ['answers unreadably', 'unreadable', 'rewordFailed'],
] as const)('a draft whose rewording %s is dropped, never kept as it was', async (_, reason, why) => {
  const { deps, added, finished } = setup({
    write: jest.fn(async () => ok([tooLong()])),
    reword: jest.fn(async () => ({ ok: false, reason, usage }) as ModelResult<string[]>),
  });
  await runBatch(deps, one);
  expect(deps.useful).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0].dropped).toEqual({ [why]: 1 });
  // The writer and the rewording were both paid for.
  expect(finished[0].usage).toEqual({ inputTokens: 200, outputTokens: 20 });
});

test('no rewording starts past the time budget', async () => {
  // The clock passes the budget while the writer works.
  let ms = 0;
  const write = jest.fn(async () => {
    ms = 100_000;
    return ok([tooLong()]);
  });
  const { deps, finished } = setup({ write, budgetMs: 90_000, now: () => new Date(Date.parse('2026-12-01T21:30:00Z') + ms) });
  await runBatch(deps, one);
  expect(write).toHaveBeenCalledTimes(1);
  expect(deps.reword).not.toHaveBeenCalled();
  expect(finished[0].dropped).toEqual({ outOfTime: 1 });
});

test('a draft reworded and then dropped by a later check is not listed as kept', async () => {
  const { deps, added } = setup({ write: jest.fn(async () => ok([tooLong()])), supports: jest.fn(async () => ok(false)) });
  const report = await runBatch(deps, one);
  expect(added).toEqual([]);
  expect(report).toMatchObject({ reworded: { tried: 1, passed: 1, kept: [] }, dropped: { unsupported: 1 } });
});

test('a stem already kept is dropped before its choices are paid for a second time', async () => {
  // The second passage's draft arrives only once the first, with the same stem, is stored.
  let stored = () => {};
  const first = new Promise<void>((resolve) => (stored = resolve));
  const write = jest.fn(async (p: Passage) => {
    if (p.sourceUrl === passage(0).sourceUrl) return ok([draft(tooLong().stem)]);
    await first;
    return ok([tooLong()]);
  });
  const { deps, store, added, finished } = setup({ write });
  const add = store.addQuestion.getMockImplementation()!;
  store.addQuestion.mockImplementation(async (...args) => {
    const kept = await add(...args);
    stored();
    return kept;
  });
  await runBatch(deps, { ...one, passages: 2 });
  expect(deps.reword).not.toHaveBeenCalled();
  expect(added).toHaveLength(1);
  expect(finished[0].dropped).toEqual({ duplicate: 1 });
});

test("a calculation's choices are amounts and are never reworded", async () => {
  const { deps, added, finished } = sums([sum({ choices: ['1,000 mg', '3 mg', '9 mg', '1 mg'], sum: '20 * 15 / (24 / 8) * 10', stem: sum().stem.replace('15 kg', '15 kg, over 10 days') })]);
  await runBatch(deps, sumRequest);
  expect(deps.reword).not.toHaveBeenCalled();
  expect(added).toEqual([]);
  expect(finished[0].dropped).toEqual({ longest: 1 });
});

test('the bank is asked for what a source holds under the batch\'s own domain', async () => {
  const { deps, store } = setup();
  await runBatch(deps, { domain: passage(0).domain, passages: 1, perPassage: 1 });
  for (const [, domain] of store.questionsFrom.mock.calls) expect(domain).toBe(passage(0).domain);
  expect(store.questionsFrom).toHaveBeenCalled();
});

test("a question from a label whose set id changed is compared with what was kept under its old page", async () => {
  const now = 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=de8b0b67-eb25-4684-83b5-7ad785314227';
  const before = 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=01b14603-8f29-4fa3-8d7e-9d523f802e0b';
  const old: Known = { stem: 'What is Plavix used for?', answer: 'Acute coronary syndrome' };
  const { deps, store, added, finished } = setup({
    loadPassages: jest.fn(async () => ({ passages: [{ ...passage(0), sourceUrl: now }], unavailable: 0, failed: [] })),
    sameFact: jest.fn(async () => ok(true)),
  });
  store.questionsFrom.mockImplementation(async (url: string) => (url === before ? [old] : []));
  await runBatch(deps, one);
  expect(store.questionsFrom.mock.calls.map(([url]) => url).sort()).toEqual([before, now].sort());
  expect((deps.sameFact as jest.Mock).mock.calls[0][1]).toEqual([old]);
  expect(added).toEqual([]);
  expect(finished[0].dropped).toEqual({ sameFact: 1 });
});

test('a question from the recall rule is compared with what the recalls page holds under another domain', async () => {
  const rule = 'https://www.ecfr.gov/current/title-21/chapter-I/part-7';
  const page = 'https://www.fda.gov/drugs/drug-recalls/understanding-drug-recalls-what-know-and-what-do';
  const other: Known = { stem: 'Which class of recall is the most serious?', answer: 'Class I' };
  const { deps, store, added, finished } = setup({
    loadPassages: jest.fn(async () => ({ passages: [{ ...passage(0), sourceUrl: rule }], unavailable: 0, failed: [] })),
    sameFact: jest.fn(async () => ok(true)),
  });
  store.questionsFrom.mockImplementation(async (url: string) => (url === page ? [other] : []));
  await runBatch(deps, one);
  expect(store.questionsFrom.mock.calls.map(([url]) => url).sort()).toEqual([rule, page].sort());
  expect((deps.sameFact as jest.Mock).mock.calls[0][1]).toEqual([other]);
  expect(added).toEqual([]);
  expect(finished[0].dropped).toEqual({ sameFact: 1 });
});

test('a source is full by its own questions alone, and a domain only when its own list was cut short', async () => {
  const rule = 'https://www.ecfr.gov/current/title-21/chapter-I/part-7';
  const page = 'https://www.fda.gov/drugs/drug-recalls/understanding-drug-recalls-what-know-and-what-do';
  const listOf = (count: number, from: string) => Array.from({ length: count }, (_, i) => ({ stem: `Held question ${i} from ${from}?`, answer: 'An answer' }));
  // The page of the other domain holds the limit, the rule's own list is one short of it, and the domain's one short of its own.
  const { deps, store, added, finished } = setup(
    { cap: DOMAIN_LIMIT, loadPassages: jest.fn(async () => ({ passages: [{ ...passage(0), sourceUrl: rule }], unavailable: 0, failed: [] })) },
    0,
    [],
    listOf(DOMAIN_LIMIT - 1, 'the domain'),
  );
  store.questionsFrom.mockImplementation(async (url: string) => listOf(url === page ? SOURCE_LIMIT : SOURCE_LIMIT - 1, url));
  await runBatch(deps, one);
  expect((deps.sameFact as jest.Mock).mock.calls[0][1]).toHaveLength(SOURCE_LIMIT - 1 + SOURCE_LIMIT + DOMAIN_LIMIT - 1);
  expect(added).toHaveLength(1);
  expect(finished[0]).toMatchObject({ kept: 1, dropped: {} });
});
