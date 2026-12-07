import AsyncStorage from '@react-native-async-storage/async-storage';

import { domains } from '@/content/domains';

import type { Fetcher } from './bankFetch';
import { bankRow } from './bankFixture';
import { BANK_META_KEY, bankKey, getBankState, loadBank, resetBankStoreForTests, syncBank, type BankTools } from './bankStore';

const now = new Date(2026, 11, 7, 9);
const nextDay = new Date(2026, 11, 8, 9);

function tools(...pages: unknown[]): BankTools & { fetcher: jest.MockedFunction<Fetcher> } {
  const fetcher: jest.MockedFunction<Fetcher> = jest.fn();
  pages.forEach((page) => fetcher.mockResolvedValueOnce({ ok: true, json: async () => page }));
  return { fetcher, url: 'https://example.supabase.co', publishableKey: 'sb_publishable_test' };
}

const ids = () => {
  const state = getBankState();
  return state.status === 'ready' ? state.questions.map((q) => q.id) : null;
};

async function stored(key: string): Promise<unknown> {
  return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
}

beforeEach(async () => {
  resetBankStoreForTests();
  await AsyncStorage.clear();
  jest.clearAllMocks();
});

test('nothing on the phone is no downloaded questions and no check yet', async () => {
  expect(getBankState()).toEqual({ status: 'loading' });
  await loadBank();
  expect(getBankState()).toEqual({ status: 'ready', questions: [], checkedOn: null, sync: 'idle' });
});

test('a check downloads the questions, keeps them by topic and notes the day', async () => {
  const t = tools([bankRow(1), bankRow(2, { domain: 'medications' })]);
  await syncBank(now, t);
  expect(t.fetcher).toHaveBeenCalledTimes(1);
  expect(getBankState()).toMatchObject({ status: 'ready', checkedOn: '2026-12-07', sync: 'idle' });
  expect(ids()).toEqual(['bank-00000000-0000-4000-8000-000000000001', 'bank-00000000-0000-4000-8000-000000000002']);
  expect(await stored(bankKey('federal'))).toEqual([bankRow(1)]);
  expect(await stored(bankKey('medications'))).toEqual([bankRow(2, { domain: 'medications' })]);
  expect(await stored(bankKey('safety'))).toEqual([]);
  expect(await stored(BANK_META_KEY)).toEqual({ checkedOn: '2026-12-07' });
});

test('the next launch reads the questions back from the phone', async () => {
  await syncBank(now, tools([bankRow(1)]));
  resetBankStoreForTests();
  await loadBank();
  expect(ids()).toEqual(['bank-00000000-0000-4000-8000-000000000001']);
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-07', sync: 'idle' });
});

test('a second check on the same day asks the bank nothing', async () => {
  await syncBank(now, tools([bankRow(1)]));
  const again = tools([bankRow(2)]);
  await syncBank(now, again);
  expect(again.fetcher).not.toHaveBeenCalled();
  expect(ids()).toEqual(['bank-00000000-0000-4000-8000-000000000001']);
});

test('the next day replaces the set, so a retired question leaves the phone', async () => {
  await syncBank(now, tools([bankRow(1), bankRow(2)]));
  await syncBank(nextDay, tools([bankRow(2)]));
  expect(ids()).toEqual(['bank-00000000-0000-4000-8000-000000000002']);
  expect(await stored(bankKey('federal'))).toEqual([bankRow(2)]);
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-08' });
});

test('it says it is checking while the download runs', async () => {
  let finish: (response: { ok: boolean; json: () => Promise<unknown> }) => void = () => {};
  const t = tools();
  t.fetcher.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  const running = syncBank(now, t);
  await loadBank();
  await Promise.resolve();
  expect(getBankState()).toMatchObject({ sync: 'checking' });
  finish({ ok: true, json: async () => [] });
  await running;
  expect(getBankState()).toMatchObject({ sync: 'idle', checkedOn: '2026-12-07' });
});

test('a failed check keeps what was on the phone, says so, and is tried again', async () => {
  await syncBank(now, tools([bankRow(1)]));
  const offline = tools();
  offline.fetcher.mockRejectedValueOnce(new Error('offline'));
  await syncBank(nextDay, offline);
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-07', sync: 'failed' });
  expect(ids()).toEqual(['bank-00000000-0000-4000-8000-000000000001']);
  expect(await stored(bankKey('federal'))).toEqual([bankRow(1)]);
  const back = tools([bankRow(1), bankRow(2)]);
  await syncBank(nextDay, back);
  expect(back.fetcher).toHaveBeenCalledTimes(1);
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-08', sync: 'idle' });
});

test('a download that cannot be saved is a failed check, and shows nothing new', async () => {
  jest.mocked(AsyncStorage.multiSet).mockRejectedValueOnce(new Error('full'));
  await syncBank(now, tools([bankRow(1)]));
  expect(getBankState()).toEqual({ status: 'ready', questions: [], checkedOn: null, sync: 'failed' });
});

test('without a key the bank is never asked', async () => {
  const t = { ...tools([bankRow(1)]), publishableKey: null };
  await syncBank(now, t);
  expect(t.fetcher).not.toHaveBeenCalled();
  expect(getBankState()).toEqual({ status: 'ready', questions: [], checkedOn: null, sync: 'off' });
});

test('a copy that cannot be read counts as none, and is downloaded again', async () => {
  await AsyncStorage.setItem(BANK_META_KEY, JSON.stringify({ checkedOn: '2026-12-07' }));
  await AsyncStorage.setItem(bankKey('federal'), '{not json');
  await syncBank(now, tools([bankRow(3)]));
  expect(ids()).toEqual(['bank-00000000-0000-4000-8000-000000000003']);
});

test('a kept row that is no longer a sound question is not shown', async () => {
  await AsyncStorage.setItem(bankKey('federal'), JSON.stringify([bankRow(1), bankRow(2, { answer: 7 })]));
  await loadBank();
  expect(ids()).toEqual(['bank-00000000-0000-4000-8000-000000000001']);
});

test('each topic of the exam has its own entry', () => {
  expect(new Set(domains.map((d) => bankKey(d.id))).size).toBe(domains.length);
});
