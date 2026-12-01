import { addUsage, bankDomains, noUsage, type BankDomain, type Draft, type Passage } from './bank.ts';
import { checkDraft, shuffleChoices, stemKey } from './check.ts';
import type { ModelResult, ModelSettings } from './model.ts';
import type { Loaded } from './sources.ts';
import type { BatchTotals, Dropped, Store } from './store.ts';

// `id` is the caller's own, so a request sent twice runs once.
export type BatchRequest = { domain: BankDomain; passages: number; perPassage: number; id?: string };

// One call stays inside the function's time limit: every passage runs at once.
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
  const { domain, passages, perPassage, id } = body as Record<string, unknown>;
  const known = bankDomains.find((d) => d === domain);
  const p = wholeBetween(passages, 3, MAX_PASSAGES);
  const q = wholeBetween(perPassage, 2, MAX_PER_PASSAGE);
  if (known === undefined || p === null || q === null) return null;
  if (id === undefined) return { domain: known, passages: p, perPassage: q };
  return typeof id === 'string' && UUID.test(id) ? { domain: known, passages: p, perPassage: q, id } : null;
}

export type Deps = {
  settings: ModelSettings;
  // The most questions a domain may hold; at the cap a batch spends nothing.
  cap: number;
  // The most batches in one UTC day, whatever they kept: the ceiling on spend the cap is not.
  dailyBatches: number;
  store: Store;
  loadPassages(domain: BankDomain, count: number): Promise<Loaded>;
  write(passage: Passage, count: number): Promise<ModelResult<Draft[]>>;
  check(passage: Passage, question: Pick<Draft, 'stem' | 'choices'>): Promise<ModelResult<number | null>>;
  supports(passage: Passage, question: Draft): Promise<ModelResult<boolean>>;
  random(): number;
  newId(): string;
  now(): Date;
};

export type BatchReport =
  | ({ ran: true; batchId: string; status: 'done' | 'failed' } & BatchTotals)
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
  const failure = (result: { reason: string }) => (result.reason === 'refused' ? 'checkerRefused' : 'checkerFailed');
  const taken = new Set<string>();
  // Slots are claimed before the insert is awaited, so questions checked at once cannot pass the cap together.
  let room = deps.cap - live;

  async function one(passage: Passage, draft: Draft): Promise<void> {
    if (typeof draft !== 'object' || draft === null) return drop('notAnObject');
    const fault = checkDraft(draft, passage.text, taken);
    if (fault !== null) return drop(fault);
    const question = shuffleChoices(draft, deps.random);
    // Rule 6: a refused or failed check drops the question; it is never kept unchecked.
    const verdict = spend(await deps.check(passage, { stem: question.stem, choices: question.choices }));
    if (!verdict.ok) return drop(failure(verdict));
    if (verdict.value === null) return drop('checkerUnclear');
    if (verdict.value !== question.answer) return drop('checkerDisagreed');
    const support = spend(await deps.supports(passage, question));
    if (!support.ok) return drop(failure(support));
    if (!support.value) return drop('unsupported');
    // Claimed only now: a draft the checks dropped must not block a sound one with the same stem.
    const key = stemKey(question.stem);
    if (taken.has(key)) return drop('duplicate');
    if (room <= 0) return drop('overCap');
    taken.add(key);
    room -= 1;
    if (await deps.store.addQuestion(batchId, passage, question)) totals.kept += 1;
    else {
      room += 1;
      drop('duplicate');
    }
  }

  let status: 'done' | 'failed' = 'failed';
  try {
    const { passages, unavailable } = await deps.loadPassages(request.domain, request.passages);
    totals.passages = passages.length;
    totals.sourcesUnavailable = unavailable;
    const settled = await Promise.allSettled(
      passages.map(async (passage) => {
        const written = spend(await deps.write(passage, request.perPassage));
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
  return { ran: true, batchId, status, ...totals };
}
