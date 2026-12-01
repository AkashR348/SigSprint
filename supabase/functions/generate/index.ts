import { hasKey } from '../_shared/auth.ts';
import { parseRequest, runBatch } from '../_shared/generate.ts';
import { answerFromSource, clientFor, defaultSettings, writeQuestions, type ModelSettings } from '../_shared/model.ts';
import { loadPassages } from '../_shared/sources.ts';
import { supabaseStore } from '../_shared/store.ts';

const DEFAULT_CAP = 400;

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return json(405, { error: 'POST only' });
  if (!(await hasKey(request.headers.get('authorization'), Deno.env.get('GENERATE_KEY')))) return json(401, { error: 'Not allowed' });

  const wanted = parseRequest(await request.json().catch(() => null));
  if (wanted === null) return json(400, { error: 'Send a domain, and optionally passages (1 to 5) and perPassage (1 to 3)' });

  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
  const cap = Number(Deno.env.get('DOMAIN_CAP') ?? DEFAULT_CAP);
  if (url === undefined || serviceKey === undefined || apiKey === undefined || !Number.isInteger(cap)) {
    return json(500, { error: 'The function is missing a setting' });
  }
  const settings: ModelSettings = {
    provider: Deno.env.get('MODEL_PROVIDER') ?? defaultSettings.provider,
    writerModel: Deno.env.get('WRITER_MODEL') ?? defaultSettings.writerModel,
    checkerModel: Deno.env.get('CHECKER_MODEL') ?? defaultSettings.checkerModel,
  };

  try {
    const client = clientFor(settings, apiKey);
    const report = await runBatch(
      {
        settings,
        cap,
        store: supabaseStore(url, serviceKey, fetch),
        loadPassages: (domain, count) => loadPassages(domain, count, fetch, Math.random),
        write: (passage, count) => writeQuestions(client, settings, passage, count),
        check: (passage, question) => answerFromSource(client, settings, passage, question),
        random: Math.random,
        newId: () => crypto.randomUUID(),
      },
      wanted,
    );
    return json(200, report);
  } catch (error) {
    // The message names a table or a provider, never a key.
    console.error(error);
    return json(500, { error: 'The batch could not run' });
  }
});
