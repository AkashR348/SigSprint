import { addUsage, bankDomains, DOMAIN_LIMIT, noUsage, SOURCE_LIMIT, type BankDomain, type Draft, type Known, type Passage } from './bank.ts';
import { checkDraft, shuffleChoices, stemKey } from './check.ts';
import type { ModelResult, ModelSettings, UsefulVerdict } from './model.ts';
import { alikeUrls, earlierUrls, type Failed, type Loaded } from './sources.ts';
import type { BatchTotals, Dropped, Store } from './store.ts';
import { amount, checkSum, sameNumber } from './sum.ts';

// `id` is the caller's own, so a request sent twice runs once.
// `sums`: calculation questions, written from a label's doses. Order Entry only, where the outline puts them.
export type BatchRequest = { domain: BankDomain; passages: number; perPassage: number; id?: string; sums?: true };

// Every passage runs at once; `budgetMs` is what keeps a call inside the function's time limit.
export const MAX_PASSAGES = 5;
export const MAX_PER_PASSAGE = 3;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function wholeBetween(value: unknown, fallback: number, max: number): number | null {
  if (value === undefined) return fallback;
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max ? value : null;
}

/** The request a body asks for, or null if any part is not allowed. */
export function parseRequest(body: unknown): BatchRequest | null {
  if (typeof body !== 'object' || body === null) return null;
  const { domain, passages, perPassage, id, sums } = body as Record<string, unknown>;
  const known = bankDomains.find((d) => d === domain);
  const p = wholeBetween(passages, 3, MAX_PASSAGES);
  const q = wholeBetween(perPassage, 2, MAX_PER_PASSAGE);
  if (known === undefined || p === null || q === null) return null;
  if (sums !== undefined && typeof sums !== 'boolean') return null;
  if (sums === true && known !== 'orderEntry') return null;
  if (id !== undefined && !(typeof id === 'string' && UUID.test(id))) return null;
  return { domain: known, passages: p, perPassage: q, ...(id === undefined ? {} : { id }), ...(sums === true ? { sums } : {}) };
}

export type Deps = {
  settings: ModelSettings;
  // The most questions a domain may hold; at the cap a batch spends nothing.
  cap: number;
  // The most batches in one UTC day, whatever they kept: the ceiling on spend the cap is not.
  dailyBatches: number;
  // How long a batch may start new model calls for. Past it, what is left is dropped and the batch is still closed.
  budgetMs: number;
  store: Store;
  loadPassages(domain: BankDomain, count: number, sums: boolean): Promise<Loaded>;
  write(passage: Passage, count: number, sums: boolean): Promise<ModelResult<Draft[]>>;
  // The draft's four choices in their order, reworded so their lengths do not point at the answer.
  reword(passage: Passage, draft: Draft): Promise<ModelResult<string[]>>;
  check(passage: Passage, question: Pick<Draft, 'stem' | 'choices'>): Promise<ModelResult<number | null>>;
  // A calculation worked from the passage and the stem alone, with no choices shown; null when it cannot be.
  solve(passage: Passage, stem: string): Promise<ModelResult<number | null>>;
  supports(passage: Passage, question: Draft): Promise<ModelResult<boolean>>;
  useful(domain: BankDomain, question: Draft): Promise<ModelResult<UsefulVerdict>>;
  sameFact(question: Draft, others: readonly Known[]): Promise<ModelResult<boolean>>;
  // Every question that ships in the app: tests draw across domains, so a bank question repeats none.
  shipped: readonly Known[];
  random(): number;
  newId(): string;
  now(): Date;
};

// `kept`: the stems stored with reworded choices, for the person who reads the lot to read first.
export type Reworded = { tried: number; passed: number; kept: string[] };

export type BatchReport =
  // `unavailable`: each source that gave no passage, and why. `reworded`: drafts whose choices were sent back
  // for their lengths, how many then passed the code checks, and which were kept. `sums`: the working code checked for each
  // calculation kept, for the person who reads the lot. None is stored.
  | ({ ran: true; batchId: string; status: 'done' | 'failed'; unavailable: Failed[]; reworded: Reworded; sums?: { stem: string; sum: string }[] } & BatchTotals)
  | { ran: false; why: 'cap'; live: number }
  | { ran: false; why: 'dailyLimit'; today: number }
  | { ran: false; why: 'alreadyRun'; batchId: string };

/** Writes, checks and stores one batch. Every stored question is pending; nothing here publishes. */
export async function runBatch(deps: Deps, request: BatchRequest): Promise<BatchReport> {
  const live = await deps.store.liveCount(request.domain);
  if (live >= deps.cap) return { ran: false, why: 'cap', live };
  const midnight = new Date(deps.now());
  midnight.setUTCHours(0, 0, 0, 0);
  const today = await deps.store.batchesSince(midnight);
  if (today >= deps.dailyBatches) return { ran: false, why: 'dailyLimit', today };

  const batchId = request.id ?? deps.newId();
  if (!(await deps.store.startBatch(batchId, request.domain, deps.settings))) return { ran: false, why: 'alreadyRun', batchId };

  const totals: BatchTotals = { passages: 0, sourcesUnavailable: 0, drafts: 0, kept: 0, dropped: {}, usage: noUsage };
  const drop = (why: Dropped) => {
    totals.dropped[why] = (totals.dropped[why] ?? 0) + 1;
  };
  const spend = <T,>(result: ModelResult<T>): ModelResult<T> => {
    totals.usage = addUsage(totals.usage, result.usage);
    return result;
  };
  const sums = request.sums === true;
  const stopAt = deps.now().getTime() + deps.budgetMs;
  const late = () => deps.now().getTime() >= stopAt;
  const taken = new Set<string>();
  const worked: { stem: string; sum: string }[] = [];
  const reworded: Reworded = { tried: 0, passed: 0, kept: [] };
  let failed: Failed[] = [];
  // Slots are claimed before the insert is awaited, so questions checked at once cannot pass the cap together.
  let room = deps.cap - live;
  // What the bank holds from each source, read once and added to as this batch keeps questions.
  const held = new Map<string, Promise<{ own: Known[]; alike: Known[] }>>();
  const heldFrom = (url: string, domain: BankDomain) => {
    const from = (urls: string[]) => Promise.all(urls.map((u) => deps.store.questionsFrom(u, domain))).then((lists) => lists.flat());
    // A label whose set id changed is one source: what was kept under its old page is its own too.
    // `alike`: what a source of another domain that states the same facts holds.
    if (!held.has(url)) held.set(url, Promise.all([from([url, ...earlierUrls(url)]), from(alikeUrls(url))]).then(([own, alike]) => ({ own, alike })));
    return held.get(url)!;
  };
  // What the bank holds in the batch's domain from any source: two sources may state one fact.
  // `whole`: the bank gave fewer than it would at most, so none was left out.
  let around: Promise<{ list: Known[]; whole: boolean }> | null = null;
  const heldAround = () => (around ??= deps.store.questionsIn(request.domain).then((list) => ({ list, whole: list.length < DOMAIN_LIMIT })));
  // One question at a time, so two that ask the same fact cannot both pass by being compared at once.
  let turn: Promise<void> = Promise.resolve();
  const inTurn = (url: string, job: () => Promise<void>): Promise<void> => {
    const run = turn.then(job).catch((error: unknown) => {
      // A write that failed may still have landed: the next question reads the bank afresh.
      held.delete(url);
      around = null;
      throw error;
    });
    turn = run.catch(() => {});
    return run;
  };

  async function one(passage: Passage, written: Draft): Promise<void> {
    if (typeof written !== 'object' || written === null) return drop('notAnObject');
    let draft = written;
    let fault = checkDraft(draft, passage.text, taken);
    // Lengths are the one fault a second try mends without touching the fact. Once only, and never a
    // sum: its choices are amounts. Every check below then reads the reworded choices.
    if (!sums && (fault === 'longest' || fault === 'uneven')) {
      // `checkDraft` looks at lengths before the stem: a stem already kept must not pay for new choices.
      if (taken.has(stemKey(draft.stem))) return drop('duplicate');
      if (late()) return drop('outOfTime');
      reworded.tried += 1;
      const again = spend(await deps.reword(passage, draft));
      if (!again.ok) return drop(again.reason === 'refused' ? 'rewordRefused' : 'rewordFailed');
      draft = { ...draft, choices: again.value };
      fault = checkDraft(draft, passage.text, taken);
      if (fault === null) reworded.passed += 1;
    }
    const mended = draft !== written;
    if (fault !== null) return drop(fault);
    const wrongSum = sums ? checkSum(draft, passage.text) : null;
    if (wrongSum !== null) return drop(wrongSum);
    const question = shuffleChoices(draft, deps.random);
    if (late()) return drop('outOfTime');
    // First of the model checks: most drafts that fail, fail here, and the other checks are then not paid for.
    const worth = spend(await deps.useful(passage.domain, question));
    if (!worth.ok) return drop(worth.reason === 'refused' ? 'usefulRefused' : 'usefulFailed');
    if (worth.value !== 'useful') return drop(worth.value);
    if (late()) return drop('outOfTime');
    // Rule 6: a refused or failed check drops the question; it is never kept unchecked.
    if (sums) {
      // A sum is worked again without its choices: picking the nearest of four would hide a wrong method.
      const solved = spend(await deps.solve(passage, question.stem));
      if (!solved.ok) return drop(solved.reason === 'refused' ? 'solverRefused' : 'solverFailed');
      if (solved.value === null) return drop('solverUnclear');
      // `checkSum` passed, so the answer is an amount.
      if (!sameNumber(solved.value, amount(question.choices[question.answer])!.value)) return drop('solverDisagreed');
    } else {
      const verdict = spend(await deps.check(passage, { stem: question.stem, choices: question.choices }));
      if (!verdict.ok) return drop(verdict.reason === 'refused' ? 'checkerRefused' : 'checkerFailed');
      if (verdict.value === null) return drop('checkerUnclear');
      if (verdict.value !== question.answer) return drop('checkerDisagreed');
    }
    if (late()) return drop('outOfTime');
    const support = spend(await deps.supports(passage, question));
    if (!support.ok) return drop(support.reason === 'refused' ? 'supportRefused' : 'supportFailed');
    if (!support.value) return drop('unsupported');
    await inTurn(passage.sourceUrl, async () => {
      // The free checks first, so a draft they drop never pays for the comparison.
      const key = stemKey(question.stem);
      if (taken.has(key)) return drop('duplicate');
      if (room <= 0) return drop('overCap');
      // The slot is held from here, so questions from other sources cannot pass the cap while this one is compared.
      room -= 1;
      const release = (why: Dropped) => {
        room += 1;
        drop(why);
      };
      const { own, alike } = await heldFrom(passage.sourceUrl, passage.domain);
      // Past the limit the bank would hold questions this comparison was never shown.
      if (own.length >= SOURCE_LIMIT) return release('sourceFull');
      const domain = await heldAround();
      // The cap is held under the limit, so the list is whole; one cut short would hide questions from the comparison.
      if (!domain.whole) return release('overCap');
      const known = [...own, ...alike];
      const others = [...known, ...domain.list.filter((q) => !known.some((k) => k.stem === q.stem)), ...deps.shipped];
      if (others.length > 0) {
        if (late()) return release('outOfTime');
        const same = spend(await deps.sameFact(question, others));
        if (!same.ok) return release(same.reason === 'refused' ? 'sameFactRefused' : 'sameFactFailed');
        if (same.value) return release('sameFact');
      }
      // The stem is claimed only now: a draft the checks dropped must not block a sound one with the same stem.
      if (taken.has(key)) return release('duplicate');
      taken.add(key);
      if (await deps.store.addQuestion(batchId, passage, question)) {
        totals.kept += 1;
        if (mended) reworded.kept.push(question.stem);
        if (sums) worked.push({ stem: question.stem, sum: question.sum ?? '' });
        const kept = { stem: question.stem, answer: question.choices[question.answer] };
        own.push(kept);
        domain.list.push(kept);
      } else release('duplicate');
    });
  }

  let status: 'done' | 'failed' = 'failed';
  try {
    const { passages, unavailable, failed: gone } = await deps.loadPassages(request.domain, request.passages, sums);
    failed = gone;
    totals.passages = passages.length;
    totals.sourcesUnavailable = unavailable;
    const settled = await Promise.allSettled(
      passages.map(async (passage) => {
        if (late()) return drop('outOfTime');
        const written = spend(await deps.write(passage, request.perPassage, sums));
        if (!written.ok) return drop(written.reason === 'refused' ? 'writerRefused' : 'writerFailed');
        totals.drafts += written.value.length;
        const each = await Promise.allSettled(written.value.map((draft) => one(passage, draft)));
        const broke = each.find((r) => r.status === 'rejected');
        if (broke !== undefined) throw broke.reason;
      }),
    );
    const broke = settled.find((r) => r.status === 'rejected');
    if (broke !== undefined) throw broke.reason;
    status = 'done';
  } finally {
    // Tokens were spent whether or not the batch got to its end, so the record is always closed.
    await deps.store.finishBatch(batchId, status, totals);
  }
  return { ran: true, batchId, status, ...totals, unavailable: failed, reworded, ...(sums ? { sums: worked } : {}) };
}
