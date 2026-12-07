import { domains } from '@/content/domains';
import type { Question } from '@/content/questions';

export type Fetcher = (
  url: string,
  init: { headers: Record<string, string>; signal: AbortSignal },
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

// A question as the bank serves it, and as the phone keeps it.
export type BankRow = Record<string, unknown>;

// Supabase serves at most this many rows a request.
export const PAGE = 1000;
const MAX_PAGES = 20;
const TIMEOUT_MS = 20000;
const COLUMNS = 'id,domain,stem,choices,answer,explanation,source_title,source_url';
// The only sites the server writes questions from (rule 13).
const SOURCE_HOSTS = ['dailymed.nlm.nih.gov', 'www.ecfr.gov'];
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

const text = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

function primarySource(url: unknown): url is string {
  if (!text(url) || !url.startsWith('https://')) return false;
  const host = url.slice('https://'.length).split(/[/?#]/)[0];
  return SOURCE_HOSTS.includes(host);
}

/** A bank row as a question, or null when any part of it is not what the bank should hold. */
export function toQuestion(row: unknown): Question | null {
  if (typeof row !== 'object' || row === null) return null;
  const { id, domain, stem, choices, answer, explanation, source_title: title, source_url: url } = row as BankRow;
  const known = domains.find((d) => d.id === domain);
  if (!text(id) || !UUID.test(id) || known === undefined || !text(stem) || !text(explanation) || !text(title)) return null;
  if (!Array.isArray(choices) || choices.length !== 4 || !choices.every(text) || new Set(choices).size !== 4) return null;
  if (answer !== 0 && answer !== 1 && answer !== 2 && answer !== 3) return null;
  if (!primarySource(url)) return null;
  const [a, b, c, d] = choices;
  // The prefix keeps a bank id apart from every id that ships in the app.
  return { id: `bank-${id}`, domain: known.id, stem, choices: [a, b, c, d], answer, explanation, source: { title, url } };
}

/** Every published row the bank holds. Throws when any page fails; a row that is not a sound question is left out. */
export async function fetchPublished(fetcher: Fetcher, url: string, publishableKey: string): Promise<BankRow[]> {
  const rows: BankRow[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), TIMEOUT_MS);
    let body: unknown;
    try {
      const query = `select=${COLUMNS}&status=eq.published&order=id&limit=${PAGE}&offset=${page * PAGE}`;
      const response = await fetcher(`${url}/rest/v1/questions?${query}`, { headers: { apikey: publishableKey }, signal: stop.signal });
      if (!response.ok) throw new Error('The bank refused the request.');
      body = await response.json();
    } finally {
      clearTimeout(timer);
    }
    if (!Array.isArray(body)) throw new Error('The bank did not send a list.');
    rows.push(...body.filter((row): row is BankRow => toQuestion(row) !== null));
    if (body.length < PAGE) return rows;
  }
  throw new Error('The bank sent more pages than it should hold.');
}
