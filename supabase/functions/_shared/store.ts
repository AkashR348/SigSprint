import type { BankDomain, Draft, Passage, Usage } from './bank.ts';
import type { DropReason } from './check.ts';
import type { ModelSettings } from './model.ts';

export type BatchTotals = {
  passages: number;
  sourcesUnavailable: number;
  drafts: number;
  kept: number;
  dropped: Partial<Record<Dropped, number>>;
  usage: Usage;
};

// Every way a draft or a passage's writing can end without a stored question.
export type Dropped = DropReason | 'notAnObject' | 'checkerDisagreed' | 'checkerUnclear' | 'writerRefused' | 'writerFailed' | 'checkerRefused' | 'checkerFailed';

export type Store = {
  /** Questions a domain holds that are not retired. */
  liveCount(domain: BankDomain): Promise<number>;
  startBatch(id: string, domain: BankDomain, settings: ModelSettings): Promise<void>;
  /** Stores a checked question as pending. False when the bank already holds the same stem. */
  addQuestion(batchId: string, passage: Passage, question: Draft): Promise<boolean>;
  finishBatch(id: string, totals: BatchTotals): Promise<void>;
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

  return {
    async liveCount(domain) {
      const response = await send(`/questions?select=id&domain=eq.${domain}&status=neq.retired&limit=1`, {
        method: 'GET',
        headers: { Prefer: 'count=exact' },
      });
      // "0-0/57", or "*/0" when there are none.
      const total = Number(response.headers.get('content-range')?.split('/')[1]);
      if (!Number.isInteger(total)) throw new Error('The bank gave no count');
      return total;
    },
    async startBatch(id, domain, settings) {
      const row = { id, domain, provider: settings.provider, writer_model: settings.writerModel, checker_model: settings.checkerModel };
      await send('/generation_batches', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) });
    },
    async addQuestion(batchId, passage, question) {
      const row = {
        domain: passage.domain,
        stem: question.stem,
        choices: question.choices,
        answer: question.answer,
        explanation: question.explanation,
        source_title: passage.sourceTitle,
        source_url: passage.sourceUrl,
        quote: question.quote,
        batch_id: batchId,
      };
      // 409: the unique stem key already exists.
      const response = await send('/questions', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row) }, [409]);
      return response.status !== 409;
    },
    async finishBatch(id, totals) {
      const patch = {
        status: 'done',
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
