import AsyncStorage from '@react-native-async-storage/async-storage';

import { domains } from '@/content/domains';
import type { Question } from '@/content/questions';

import { bankConfig } from './bankConfig';
import { fetchPublished, toQuestion, type BankRow, type Fetcher } from './bankFetch';
import { dayKey } from './progress';

export const BANK_META_KEY = 'sigsprint.bank.v1.meta';
// One entry per topic: Android refuses a single entry much past 2 MB.
export const bankKey = (domain: string) => `sigsprint.bank.v1.${domain}`;

// `off`: the app has no key for the bank. `failed`: the last check did not finish; what was on the phone is kept.
export type BankState =
  | { status: 'loading' }
  | { status: 'ready'; questions: readonly Question[]; checkedOn: string | null; sync: 'idle' | 'checking' | 'failed' | 'off' };

export type BankTools = { fetcher: Fetcher; url: string; publishableKey: string | null };

let state: BankState = { status: 'loading' };
let loading: Promise<void> | null = null;
let syncing: Promise<void> | null = null;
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

async function read(): Promise<void> {
  // The phone's copy is only a copy of the server's: one that can't be read is downloaded again, not repaired.
  let questions: Question[] = [];
  let checkedOn: string | null = null;
  try {
    const entries = await AsyncStorage.multiGet([BANK_META_KEY, ...domains.map((d) => bankKey(d.id))]);
    const [meta, ...lists] = entries.map(([, raw]) => (raw === null ? null : (JSON.parse(raw) as unknown)));
    const day = typeof meta === 'object' && meta !== null ? (meta as { checkedOn?: unknown }).checkedOn : null;
    questions = questionsIn(lists.flatMap((list) => (Array.isArray(list) ? list : [])));
    if (typeof day === 'string') checkedOn = day;
  } catch {
    questions = [];
    checkedOn = null;
  }
  set({ status: 'ready', questions, checkedOn, sync: 'idle' });
}

/** Reads the questions already on the phone, once per launch. */
export function loadBank(): Promise<void> {
  loading ??= read();
  return loading;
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
    const rows = await fetchPublished(tools.fetcher, tools.url, tools.publishableKey);
    const byTopic = domains.map((d): [string, string] => [bankKey(d.id), JSON.stringify(rows.filter((r: BankRow) => r.domain === d.id))]);
    // The whole set replaces the last, so a question retired on the server leaves the phone.
    await AsyncStorage.multiSet([...byTopic, [BANK_META_KEY, JSON.stringify({ checkedOn: today })]]);
    set({ status: 'ready', questions: questionsIn(rows), checkedOn: today, sync: 'idle' });
  } catch {
    set({ ...before, sync: 'failed' });
  }
}

const defaults = (): BankTools => ({ fetcher: (url, init) => fetch(url, init), ...bankConfig });

/** Downloads the published questions if today's check has not been made. Never throws. */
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
  listeners.clear();
}
