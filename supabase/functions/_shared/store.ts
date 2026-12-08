import { DOMAIN_LIMIT, SOURCE_LIMIT, type BankDomain, type Draft, type Known, type Passage, type Usage } from './bank.ts';
import type { DropReason } from './check.ts';
import type { SumDropReason } from './sum.ts';
import type { ModelSettings, UsefulVerdict } from './model.ts';

export type BatchTotals = {
  passages: number;
  sourcesUnavailable: number;
  drafts: number;
  kept: number;
  dropped: Partial<Record<Dropped, number>>;
  usage: Usage;
};

// Every way a draft or a passage's writing can end without a stored question.
export type Dropped =
  | DropReason
  | SumDropReason
  | 'solverRefused'
  | 'solverFailed'
  | 'solverUnclear'
  | 'solverDisagreed'
  | 'notAnObject'
  | 'checkerDisagreed'
  | 'checkerUnclear'
  | 'unsupported'
  | 'overCap'
  | 'writerRefused'
  | 'writerFailed'
  | 'rewordRefused'
  | 'rewordFailed'
  | 'checkerRefused'
  | 'checkerFailed'
  | 'supportRefused'
  | 'supportFailed'
  | Exclude<UsefulVerdict, 'useful'>
  | 'usefulRefused'
  | 'usefulFailed'
  | 'sameFact'
  | 'sameFactRefused'
  | 'sameFactFailed'
  | 'sourceFull'
  | 'outOfTime';

export type Store = {
  /** Questions a domain holds that are not retired. */
  liveCount(domain: BankDomain): Promise<number>;
  /** Batches started at or after `since`, whatever became of them. */
  batchesSince(since: Date): Promise<number>;
  /** False when a batch with this id already exists: the request was sent twice. */
  startBatch(id: string, domain: BankDomain, settings: ModelSettings): Promise<boolean>;
  /** What one source holds, with what was retired from it in this domain, newest first, up to `SOURCE_LIMIT`. */
  questionsFrom(sourceUrl: string, domain: BankDomain): Promise<Known[]>;
  /** What a domain holds that is not retired, from any source, newest first, up to `DOMAIN_LIMIT`. */
  questionsIn(domain: BankDomain): Promise<Known[]>;
  /** Stores a checked question as pending. False when the bank already holds the same stem. */
  addQuestion(batchId: string, passage: Passage, question: Draft): Promise<boolean>;
  /** `failed`: the batch stopped on an error; its totals are what it reached. */
  finishBatch(id: string, status: 'done' | 'failed', totals: BatchTotals): Promise<void>;
};

/** The bank over Supabase's REST API, with the service role key. That key never leaves the function. */
export function supabaseStore(url: string, serviceKey: string, fetcher: typeof fetch): Store {
  const rest = `${url.replace(/\/+$/, '')}/rest/v1`;
  const headers = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };

  async function send(path: string, init: RequestInit, allow: readonly number[] = []): Promise<Response> {
    const response = await fetcher(`${rest}${path}`, { ...init, headers: { ...headers, ...init.headers } });
    if (!response.ok && !allow.includes(response.status)) throw new Error(`The bank answered ${response.status} to ${init.method} ${path.split('?')[0]}`);
    return response;
  }

  async function count(path: string): Promise<number> {
    const response = await send(`${path}&limit=1`, { method: 'GET', headers: { Prefer: 'count=exact' } });
    // "0-0/57", or "*/0" when there are none. A missing header is NaN, never zero.
    const total = Number(response.headers.get('content-range')?.split('/')[1] ?? 'none');
    if (!Number.isInteger(total)) throw new Error('The bank gave no count');
    return total;
  }

  async function listed(filter: string): Promise<Known[]> {
    const rows: unknown = await (await send(`/questions?select=stem,choices,answer&${filter}`, { method: 'GET' })).json();
    // A reply that is not the rows asked for is a failure, never "none held".
    if (!Array.isArray(rows)) throw new Error('The bank did not list the questions held');
    return rows.map((row: { stem?: unknown; choices?: unknown; answer?: unknown }) => {
      const answer = Array.isArray(row.choices) && typeof row.answer === 'number' ? (row.choices[row.answer] as unknown) : undefined;
      if (typeof row.stem !== 'string' || typeof answer !== 'string') throw new Error('The bank listed a question it cannot hold');
      return { stem: row.stem, answer };
    });
  }

  return {
    liveCount: (domain) => count(`/questions?select=id&domain=eq.${domain}&status=neq.retired`),
    batchesSince: (since) => count(`/generation_batches?select=id&created_at=gte.${encodeURIComponent(since.toISOString())}`),
    async startBatch(id, domain, settings) {
      const row = { id, domain, provider: settings.provider, writer_model: settings.writerModel, checker_model: settings.checkerModel };
      const response = await send('/generation_batches', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) }, [409]);
      return response.status !== 409;
    },
    // A question retired under another domain was judged for that domain, so its fact may be asked here.
    questionsFrom: (sourceUrl, domain) =>
      listed(`source_url=eq.${encodeURIComponent(sourceUrl)}&or=(status.neq.retired,domain.eq.${domain})&order=created_at.desc&limit=${SOURCE_LIMIT}`),
    questionsIn: (domain) => listed(`domain=eq.${domain}&status=neq.retired&order=created_at.desc&limit=${DOMAIN_LIMIT}`),
    async addQuestion(batchId, passage, question) {
      const row = {
        domain: passage.domain,
        stem: question.stem,
        choices: question.choices,
        answer: question.answer,
        explanation: question.explanation,
        source_title: passage.sourceTitle,
        source_url: passage.sourceUrl,
        source_version: passage.sourceVersion,
        quote: question.quote,
        batch_id: batchId,
      };
      // 409: the unique stem key already exists.
      const response = await send('/questions', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) }, [409]);
      return response.status !== 409;
    },
    async finishBatch(id, status, totals) {
      const patch = {
        status,
        passages: totals.passages,
        sources_unavailable: totals.sourcesUnavailable,
        drafts: totals.drafts,
        kept: totals.kept,
        dropped: totals.dropped,
        input_tokens: totals.usage.inputTokens,
        output_tokens: totals.usage.outputTokens,
        finished_at: new Date().toISOString(),
      };
      await send(`/generation_batches?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(patch) });
    },
  };
}
