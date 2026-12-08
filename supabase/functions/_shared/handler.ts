import { hasKey } from './auth.ts';
import { DOMAIN_LIMIT } from './bank.ts';
import { parseRequest, runBatch } from './generate.ts';
import { answerFromSource, asksSameFact, clientFor, defaultSettings, efforts, judgeUseful, rewordChoices, solveFromSource, supportsAnswer, writeQuestions, type ModelClient, type ModelSettings } from './model.ts';
import { shipped } from './shipped.ts';
import { loadPassages } from './sources.ts';
import { supabaseStore } from './store.ts';

const DEFAULT_CAP = 400;
const DEFAULT_DAILY_BATCHES = 40;
// Seconds a batch may start new model calls for. A call already started still has to end inside the platform's own limit.
const DEFAULT_BATCH_SECONDS = 90;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** A setting that must be a whole number of 1 or more; unset takes the default, anything else is null. */
function atLeastOne(value: string | undefined, fallback: number): number | null {
  if (value === undefined) return fallback;
  const n = Number(value);
  return value.trim() !== '' && Number.isInteger(n) && n >= 1 ? n : null;
}

export type Env = (name: string) => string | undefined;
type Tools = { fetcher: typeof fetch; client?: (settings: ModelSettings, apiKey: string) => ModelClient };

/** The generate function: the key first, then the request, then the settings, then one batch. */
export async function handle(request: Request, env: Env, tools: Tools): Promise<Response> {
  if (request.method !== 'POST') return json(405, { error: 'POST only' });
  if (!(await hasKey(request.headers.get('authorization'), env('GENERATE_KEY')))) return json(401, { error: 'Not allowed' });

  const wanted = parseRequest(await request.json().catch(() => null));
  if (wanted === null) return json(400, { error: 'Send a domain, and optionally passages (1 to 5), perPassage (1 to 3), an id (a UUID) and, for orderEntry alone, sums (true)' });

  const url = env('SUPABASE_URL');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = env('ANTHROPIC_API_KEY');
  const asked = atLeastOne(env('DOMAIN_CAP'), DEFAULT_CAP);
  const cap = asked === null ? null : Math.min(asked, DOMAIN_LIMIT);
  const dailyBatches = atLeastOne(env('DAILY_BATCHES'), DEFAULT_DAILY_BATCHES);
  const seconds = atLeastOne(env('BATCH_SECONDS'), DEFAULT_BATCH_SECONDS);
  const effort = efforts.find((e) => e === (env('MODEL_EFFORT') ?? defaultSettings.effort));
  if (!url || !serviceKey || !apiKey || cap === null || dailyBatches === null || seconds === null || effort === undefined) {
    return json(500, { error: 'The function is missing a setting, or one is not valid' });
  }
  const settings: ModelSettings = {
    provider: env('MODEL_PROVIDER') ?? defaultSettings.provider,
    writerModel: env('WRITER_MODEL') ?? defaultSettings.writerModel,
    checkerModel: env('CHECKER_MODEL') ?? defaultSettings.checkerModel,
    effort,
  };

  try {
    const client = (tools.client ?? clientFor)(settings, apiKey);
    const report = await runBatch(
      {
        settings,
        cap,
        dailyBatches,
        budgetMs: seconds * 1000,
        store: supabaseStore(url, serviceKey, tools.fetcher),
        loadPassages: (domain, count, sums) => loadPassages(domain, count, tools.fetcher, Math.random, sums),
        write: (passage, count, sums) => writeQuestions(client, settings, passage, count, sums),
        reword: (passage, draft) => rewordChoices(client, settings, passage, draft),
        solve: (passage, stem) => solveFromSource(client, settings, passage, stem),
        check: (passage, question) => answerFromSource(client, settings, passage, question),
        supports: (passage, question) => supportsAnswer(client, settings, passage, question),
        useful: (domain, question) => judgeUseful(client, settings, domain, question),
        sameFact: (question, others) => asksSameFact(client, settings, question, others),
        shipped,
        random: Math.random,
        newId: () => crypto.randomUUID(),
        now: () => new Date(),
      },
      wanted,
    );
    return json(200, report);
  } catch (error) {
    // The message names a table or a provider, never a key.
    console.error(error);
    return json(500, { error: 'The batch could not run' });
  }
}
