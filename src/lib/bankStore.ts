import AsyncStorage from '@react-native-async-storage/async-storage';

import { domains } from '@/content/domains';
import type { Question } from '@/content/questions';

import { bankConfig } from './bankConfig';
import { fetchFingerprint, fetchPublished, toQuestion, type BankRow, type Fetcher } from './bankFetch';
import { dayKey } from './progress';

export const BANK_META_KEY = 'sigsprint.bank.v1.meta';
// Android refuses a single entry much past 2 MB, so a topic is kept in parts of this many questions.
export const PART = 200;
export const bankKey = (domain: string, part: number) => `sigsprint.bank.v1.${domain}.${part}`;

// What the last finished check wrote: its day, how many parts each topic has, and the bank's fingerprint then.
type Meta = { checkedOn: string; parts: Record<string, number>; fingerprint: string };

function parseMeta(raw: string | null): Meta | null {
  if (raw === null) return null;
  const meta = JSON.parse(raw) as Partial<Meta> | null;
  if (typeof meta !== 'object' || meta === null || typeof meta.checkedOn !== 'string' || typeof meta.fingerprint !== 'string') return null;
  const parts = meta.parts;
  if (typeof parts !== 'object' || parts === null) return null;
  const sound = domains.every((d) => Number.isInteger(parts[d.id]) && parts[d.id] >= 0 && parts[d.id] <= 1000);
  return sound ? { checkedOn: meta.checkedOn, parts, fingerprint: meta.fingerprint } : null;
}

const partKeys = (parts: Record<string, number>) => domains.flatMap((d) => Array.from({ length: parts[d.id] }, (_, i) => bankKey(d.id, i)));

// `off`: the app has no key for the bank. `failed`: the last check did not finish; what was on the phone is kept.
export type BankState =
  | { status: 'loading' }
  | { status: 'ready'; questions: readonly Question[]; checkedOn: string | null; sync: 'idle' | 'checking' | 'failed' | 'off' };

export type BankTools = { fetcher: Fetcher; url: string; publishableKey: string | null };

let state: BankState = { status: 'loading' };
let loading: Promise<void> | null = null;
let syncing: Promise<void> | null = null;
// The note of the copy on the phone, or null when the copy is not all there.
let saved: Meta | null = null;
const listeners = new Set<() => void>();

function set(next: BankState) {
  state = next;
  listeners.forEach((listener) => listener());
}

export function getBankState(): BankState {
  return state;
}

export function subscribeBank(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function questionsIn(rows: readonly unknown[]): Question[] {
  return rows.map(toQuestion).filter((q): q is Question => q !== null);
}

function parsePart(raw: string | null): unknown[] | null {
  try {
    const list: unknown = raw === null ? null : JSON.parse(raw);
    return Array.isArray(list) ? list : null;
  } catch {
    return null;
  }
}

async function read(): Promise<void> {
  // The phone's copy is only a copy of the server's: one that can't be read whole is downloaded again, not repaired.
  let questions: Question[] = [];
  saved = null;
  try {
    const meta = parseMeta(await AsyncStorage.getItem(BANK_META_KEY));
    if (meta !== null) {
      const keys = partKeys(meta.parts);
      const lists = (keys.length === 0 ? [] : await AsyncStorage.multiGet(keys)).map(([, raw]) => parsePart(raw));
      // The parts that can be read are still used; one that can't means the copy is not whole, so it is not called checked.
      questions = questionsIn(lists.flatMap((list) => list ?? []));
      if (!lists.includes(null)) saved = meta;
    }
  } catch {
    questions = [];
  }
  set({ status: 'ready', questions, checkedOn: saved?.checkedOn ?? null, sync: 'idle' });
}

/** Reads the questions already on the phone, once per launch. */
export function loadBank(): Promise<void> {
  loading ??= read();
  return loading;
}

// Parts a smaller download no longer uses. Left behind they are only wasted space, so a failure here is not one of the check.
async function removeStale(kept: readonly string[]): Promise<void> {
  try {
    const stale = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('sigsprint.bank.v1.') && k !== BANK_META_KEY && !kept.includes(k));
    if (stale.length > 0) await AsyncStorage.multiRemove(stale);
  } catch {
    // Nothing reads a part the meta does not count.
  }
}

async function sync(now: Date, tools: BankTools): Promise<void> {
  await loadBank();
  const before = getBankState();
  if (before.status !== 'ready') return;
  if (tools.publishableKey === null) return set({ ...before, sync: 'off' });
  const today = dayKey(now);
  // At most one download a day; a check that failed is tried again at the next open.
  if (before.checkedOn === today) return;
  set({ ...before, sync: 'checking' });
  try {
    const fingerprint = await fetchFingerprint(tools.fetcher, tools.url, tools.publishableKey);
    if (saved !== null && saved.fingerprint === fingerprint) {
      // Nothing changed on the server, so only the day is noted and nothing is downloaded.
      const meta: Meta = { ...saved, checkedOn: today };
      await AsyncStorage.setItem(BANK_META_KEY, JSON.stringify(meta));
      saved = meta;
      return set({ ...before, checkedOn: today, sync: 'idle' });
    }
    const rows = await fetchPublished(tools.fetcher, tools.url, tools.publishableKey);
    const parts: Record<string, number> = {};
    const entries: [string, string][] = [];
    for (const d of domains) {
      const mine = rows.filter((r: BankRow) => r.domain === d.id);
      parts[d.id] = Math.ceil(mine.length / PART);
      for (let i = 0; i < parts[d.id]; i++) entries.push([bankKey(d.id, i), JSON.stringify(mine.slice(i * PART, (i + 1) * PART))]);
    }
    // The fingerprint is from before the download: a change made during it is seen at the next check.
    const meta: Meta = { checkedOn: today, parts, fingerprint };
    // The whole set replaces the last, so a question retired on the server leaves the phone.
    await AsyncStorage.multiSet([...entries, [BANK_META_KEY, JSON.stringify(meta)]]);
    saved = meta;
    await removeStale(entries.map(([key]) => key));
    set({ status: 'ready', questions: questionsIn(rows), checkedOn: today, sync: 'idle' });
  } catch {
    set({ ...before, sync: 'failed' });
  }
}

const defaults = (): BankTools => ({ fetcher: (url, init) => fetch(url, init), ...bankConfig });

/** Makes today's check if it has not been made, and downloads the published questions if they changed. Never throws. */
export function syncBank(now: Date, tools: BankTools = defaults()): Promise<void> {
  syncing ??= sync(now, tools).finally(() => {
    syncing = null;
  });
  return syncing;
}

/** Test seam: forget what was loaded. */
export function resetBankStoreForTests() {
  state = { status: 'loading' };
  loading = null;
  syncing = null;
  saved = null;
  listeners.clear();
}
