import { addUsage, bankDomains, noUsage, type BankDomain, type Draft, type Passage } from './bank.ts';
import { checkDraft, shuffleChoices, stemKey } from './check.ts';
import type { ModelResult, ModelSettings } from './model.ts';
import type { Loaded } from './sources.ts';
import type { BatchTotals, Dropped, Store } from './store.ts';

export type BatchRequest = { domain: BankDomain; passages: number; perPassage: number };

// One call stays inside the function's time limit: every passage runs at once.
export const MAX_PASSAGES = 5;
export const MAX_PER_PASSAGE = 3;

function wholeBetween(value: unknown, fallback: number, max: number): number | null {
  if (value === undefined) return fallback;
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= max ? value : null;
}

/** The request a body asks for, or null if any part is not allowed. */
export function parseRequest(body: unknown): BatchRequest | null {
  if (typeof body !== 'object' || body === null) return null;
  const { domain, passages, perPassage } = body as Record<string, unknown>;
  const known = bankDomains.find((d) => d === domain);
  const p = wholeBetween(passages, 3, MAX_PASSAGES);
  const q = wholeBetween(perPassage, 2, MAX_PER_PASSAGE);
  if (known === undefined || p === null || q === null) return null;
  return { domain: known, passages: p, perPassage: q };
}

export type Deps = {
  settings: ModelSettings;
  // The most questions a domain may hold; at the cap a batch spends nothing.
  cap: number;
  store: Store;
  loadPassages(domain: BankDomain, count: number): Promise<Loaded>;
  write(passage: Passage, count: number): Promise<ModelResult<Draft[]>>;
  check(passage: Passage, question: Pick<Draft, 'stem' | 'choices'>): Promise<ModelResult<number | null>>;
  random(): number;
  newId(): string;
};

export type BatchReport = ({ ran: true; batchId: string } & BatchTotals) | { ran: false; why: 'cap'; live: number };

/** Writes, checks and stores one batch. Every stored question is pending; nothing here publishes. */
export async function runBatch(deps: Deps, request: BatchRequest): Promise<BatchReport> {
  const live = await deps.store.liveCount(request.domain);
  if (live >= deps.cap) return { ran: false, why: 'cap', live };

  const batchId = deps.newId();
  await deps.store.startBatch(batchId, request.domain, deps.settings);
  const { passages, unavailable } = await deps.loadPassages(request.domain, request.passages);
  const totals: BatchTotals = { passages: passages.length, sourcesUnavailable: unavailable, drafts: 0, kept: 0, dropped: {}, usage: noUsage };
  const drop = (why: Dropped) => {
    totals.dropped[why] = (totals.dropped[why] ?? 0) + 1;
  };
  const taken = new Set<string>();

  async function one(passage: Passage, draft: Draft): Promise<void> {
    if (typeof draft !== 'object' || draft === null) return drop('notAnObject');
    const fault = checkDraft(draft, passage.text, taken);
    if (fault !== null) return drop(fault);
    taken.add(stemKey(draft.stem));
    const question = shuffleChoices(draft, deps.random);
    const verdict = await deps.check(passage, { stem: question.stem, choices: question.choices });
    totals.usage = addUsage(totals.usage, verdict.usage);
    // Rule 6: a refused or failed check drops the question; it is never kept unchecked.
    if (!verdict.ok) return drop(verdict.reason === 'refused' ? 'checkerRefused' : 'checkerFailed');
    if (verdict.value === null) return drop('checkerUnclear');
    if (verdict.value !== question.answer) return drop('checkerDisagreed');
    if (await deps.store.addQuestion(batchId, passage, question)) totals.kept += 1;
    else drop('duplicate');
  }

  await Promise.all(
    passages.map(async (passage) => {
      const written = await deps.write(passage, request.perPassage);
      totals.usage = addUsage(totals.usage, written.usage);
      if (!written.ok) return drop(written.reason === 'refused' ? 'writerRefused' : 'writerFailed');
      totals.drafts += written.value.length;
      await Promise.all(written.value.map((draft) => one(passage, draft)));
    }),
  );

  await deps.store.finishBatch(batchId, totals);
  return { ran: true, batchId, ...totals };
}
