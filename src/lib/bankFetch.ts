import { domains } from '@/content/domains';
import type { Question } from '@/content/questions';

export type Fetcher = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ ok: boolean; headers: { get: (name: string) => string | null }; json: () => Promise<unknown> }>;

// A question as the bank serves it, and as the phone keeps it.
export type BankRow = Record<string, unknown>;

// Supabase serves at most this many rows a request.
export const PAGE = 1000;
const MAX_PAGES = 20;
const TIMEOUT_MS = 20000;
const COLUMNS = 'id,domain,stem,choices,answer,explanation,source_title,source_url';
// The only sites the server writes questions from (rule 13).
const SOURCE_HOSTS = ['dailymed.nlm.nih.gov', 'www.ecfr.gov', 'www.fda.gov', 'www.cdc.gov'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

// The bank's own limits on a stem and an explanation, and generous ones where it sets none.
const MAX = { stem: 400, explanation: 600, choice: 300, title: 300, url: 500 };

// Characters that cannot be seen on screen, as the server's `check.ts` refuses them. Written as ranges: Hermes may not know `\p{Cf}`.
const UNSEEN = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u034F\u0600-\u0605\u061C\u06DD\u070F\u08E2\u115F\u1160\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB]|\uD834[\uDD73-\uDD7A]|\uDB40[\uDC00-\uDC7F]/;

const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim() !== '' && value.length <= max && !UNSEEN.test(value);

function primarySource(url: unknown): url is string {
  if (!text(url, MAX.url) || !url.startsWith('https://')) return false;
  const host = url.slice('https://'.length).split(/[/?#]/)[0];
  return SOURCE_HOSTS.includes(host);
}

/** A bank row as a question, or null when any part of it is not what the bank should hold. */
export function toQuestion(row: unknown): Question | null {
  if (typeof row !== 'object' || row === null) return null;
  const { id, domain, stem, choices, answer, explanation, source_title: title, source_url: url } = row as BankRow;
  const known = domains.find((d) => d.id === domain);
  if (typeof id !== 'string' || !UUID.test(id) || known === undefined) return null;
  if (!text(stem, MAX.stem) || !text(explanation, MAX.explanation) || !text(title, MAX.title)) return null;
  if (!Array.isArray(choices) || choices.length !== 4 || !choices.every((c): c is string => text(c, MAX.choice)) || new Set(choices).size !== 4) return null;
  if (answer !== 0 && answer !== 1 && answer !== 2 && answer !== 3) return null;
  if (!primarySource(url)) return null;
  const [a, b, c, d] = choices;
  // The prefix keeps a bank id apart from every id that ships in the app.
  return { id: `bank-${id}`, domain: known.id, stem, choices: [a, b, c, d], answer, explanation, source: { title, url } };
}

/** A stem with only its letters and digits, as the bank's own duplicate check reads it. */
// Stripped before lowercasing, as the server does: the other order would keep a Kelvin sign as a k.
export const stemKey = (stem: string) => stem.replace(/[^a-zA-Z0-9]+/g, '').toLowerCase();

type Reply = Awaited<ReturnType<Fetcher>>;

async function ask(fetcher: Fetcher, address: string, headers: Record<string, string>): Promise<{ reply: Reply; body: unknown[] }> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
  try {
    const reply = await fetcher(address, { headers, signal: stop.signal });
    if (!reply.ok) throw new Error('The bank refused the request.');
    const body = await reply.json();
    if (!Array.isArray(body)) throw new Error('The bank did not send a list.');
    return { reply, body };
  } finally {
    clearTimeout(timer);
  }
}

/** How many questions are published and when one last changed: the same text means the same set. One small request. */
export async function fetchFingerprint(fetcher: Fetcher, url: string, publishableKey: string): Promise<string> {
  const query = 'select=updated_at&status=eq.published&order=updated_at.desc&limit=1';
  const { reply, body } = await ask(fetcher, `${url}/rest/v1/questions?${query}`, { apikey: publishableKey, Prefer: 'count=exact' });
  const count = /\/(\d+)$/.exec(reply.headers.get('content-range') ?? '')?.[1];
  const latest: unknown = body.length === 0 ? '' : (body[0] as BankRow | null)?.updated_at;
  if (count === undefined || typeof latest !== 'string' || (count === '0') !== (latest === '')) throw new Error('The bank did not say what it holds.');
  return `${count}:${latest}`;
}

/** Every published row the bank holds, each once. Throws when any page fails; a row that is not a sound question is left out. */
export async function fetchPublished(fetcher: Fetcher, url: string, publishableKey: string): Promise<BankRow[]> {
  const rows = new Map<unknown, BankRow>();
  // Each page starts after the last id seen, so a row published or retired mid-download shifts nothing.
  let after: string | null = null;
  // Only an empty page ends it: a short one may be the server's own row limit. One request past the cap confirms a full bank.
  for (let page = 0; page <= MAX_PAGES; page++) {
    const query = `select=${COLUMNS}&status=eq.published&order=id&limit=${PAGE}${after === null ? '' : `&id=gt.${after}`}`;
    const { body } = await ask(fetcher, `${url}/rest/v1/questions?${query}`, { apikey: publishableKey });
    if (body.length === 0) return [...rows.values()];
    for (const row of body) if (toQuestion(row) !== null) rows.set((row as BankRow).id, row as BankRow);
    const last: unknown = (body[body.length - 1] as BankRow | null)?.id;
    if (typeof last !== 'string' || !UUID.test(last) || (after !== null && last <= after)) throw new Error('The bank sent a page with no place to go on from.');
    after = last;
  }
  throw new Error('The bank sent more pages than it should hold.');
}
