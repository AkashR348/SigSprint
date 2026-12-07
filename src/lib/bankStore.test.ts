import AsyncStorage from '@react-native-async-storage/async-storage';

import { bankHolding, bankReply, bankRow } from './bankFixture';
import { BANK_META_KEY, bankKey, getBankState, loadBank, PART, resetBankStoreForTests, syncBank } from './bankStore';

const now = new Date(2026, 11, 7, 9);
const nextDay = new Date(2026, 11, 8, 9);
const id = (n: number) => `bank-${bankRow(n).id}`;
const tools = (rows: Parameters<typeof bankHolding>[0], latest?: string) => bankHolding(rows, latest);
const print = '2026-12-07T01:00:00+00:00';
const noParts = { medications: 0, federal: 0, safety: 0, orderEntry: 0 };

const ids = () => {
  const state = getBankState();
  return state.status === 'ready' ? state.questions.map((q) => q.id) : null;
};

async function stored(key: string): Promise<unknown> {
  return JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
}

const bankKeys = async () => (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith('sigsprint.bank.')).sort();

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
  // The fingerprint, the page, and the empty page that ends it.
  expect(t.fetcher).toHaveBeenCalledTimes(3);
  expect(getBankState()).toMatchObject({ status: 'ready', checkedOn: '2026-12-07', sync: 'idle' });
  expect(ids()).toEqual([id(1), id(2)]);
  expect(await stored(bankKey('federal', 0))).toEqual([bankRow(1)]);
  expect(await stored(bankKey('medications', 0))).toEqual([bankRow(2, { domain: 'medications' })]);
  expect(await stored(BANK_META_KEY)).toEqual({ checkedOn: '2026-12-07', parts: { ...noParts, medications: 1, federal: 1 }, fingerprint: `2:${print}` });
  expect(await bankKeys()).toEqual([bankKey('federal', 0), bankKey('medications', 0), BANK_META_KEY].sort());
});

test('a topic is kept in parts, so no entry outgrows what the phone allows', async () => {
  const rows = Array.from({ length: PART * 2 + 1 }, (_, i) => bankRow(i));
  await syncBank(now, tools(rows));
  expect(await stored(bankKey('federal', 0))).toHaveLength(PART);
  expect(await stored(bankKey('federal', 2))).toEqual([bankRow(PART * 2)]);
  expect(await stored(BANK_META_KEY)).toEqual({ checkedOn: '2026-12-07', parts: { ...noParts, federal: 3 }, fingerprint: `${PART * 2 + 1}:${print}` });
  resetBankStoreForTests();
  await loadBank();
  expect(ids()).toHaveLength(PART * 2 + 1);
});

test('the next launch reads the questions back from the phone', async () => {
  await syncBank(now, tools([bankRow(1)]));
  resetBankStoreForTests();
  await loadBank();
  expect(ids()).toEqual([id(1)]);
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-07', sync: 'idle' });
});

test('a second check on the same day asks the bank nothing', async () => {
  await syncBank(now, tools([bankRow(1)]));
  const again = tools([bankRow(2)]);
  await syncBank(now, again);
  expect(again.fetcher).not.toHaveBeenCalled();
  expect(ids()).toEqual([id(1)]);
});

test('the next day replaces the set, so a retired question leaves the phone and its part is removed', async () => {
  await syncBank(now, tools(Array.from({ length: PART + 1 }, (_, i) => bankRow(i))));
  await syncBank(nextDay, tools([bankRow(2)], 'later'));
  expect(ids()).toEqual([id(2)]);
  expect(await stored(bankKey('federal', 0))).toEqual([bankRow(2)]);
  expect(await bankKeys()).toEqual([bankKey('federal', 0), BANK_META_KEY].sort());
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-08' });
});

test('when nothing changed on the server, the next day notes the check and downloads nothing', async () => {
  await syncBank(now, tools([bankRow(1), bankRow(2)]));
  const same = tools([bankRow(1), bankRow(2)]);
  await syncBank(nextDay, same);
  expect(same.fetcher).toHaveBeenCalledTimes(1);
  expect(same.fetcher.mock.calls[0][0]).toContain('select=updated_at');
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-08', sync: 'idle' });
  expect(ids()).toEqual([id(1), id(2)]);
  expect(await stored(BANK_META_KEY)).toEqual({ checkedOn: '2026-12-08', parts: { ...noParts, federal: 1 }, fingerprint: `2:${print}` });
  resetBankStoreForTests();
  await loadBank();
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-08' });
  expect(ids()).toEqual([id(1), id(2)]);
});

test('an edit to a published question, with the count unchanged, is downloaded', async () => {
  await syncBank(now, tools([bankRow(1)]));
  await syncBank(nextDay, tools([bankRow(1, { explanation: 'Corrected: the forms are kept for 2 years.' })], 'later'));
  const state = getBankState();
  expect(state.status === 'ready' && state.questions[0].explanation).toBe('Corrected: the forms are kept for 2 years.');
});

test('a day noted but not saved is a failed check', async () => {
  await syncBank(now, tools([bankRow(1)]));
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'));
  await syncBank(nextDay, tools([bankRow(1)]));
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-07', sync: 'failed' });
});

test('a readable part is still used when another has gone', async () => {
  await syncBank(now, tools([bankRow(1), bankRow(2, { domain: 'medications' })]));
  await AsyncStorage.setItem(bankKey('medications', 0), '{not json');
  resetBankStoreForTests();
  await loadBank();
  expect(ids()).toEqual([id(1)]);
  expect(getBankState()).toMatchObject({ checkedOn: null });
});

test('a bank with nothing published is still a finished check', async () => {
  await syncBank(now, tools([]));
  expect(getBankState()).toEqual({ status: 'ready', questions: [], checkedOn: '2026-12-07', sync: 'idle' });
  resetBankStoreForTests();
  await loadBank();
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-07' });
});

test('it says it is checking while the download runs', async () => {
  let finish: (response: ReturnType<typeof bankReply>) => void = () => {};
  const t = tools([]);
  t.fetcher.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  const running = syncBank(now, t);
  await loadBank();
  await Promise.resolve();
  expect(getBankState()).toMatchObject({ sync: 'checking' });
  finish(bankReply([], '*/0'));
  await running;
  expect(getBankState()).toMatchObject({ sync: 'idle', checkedOn: '2026-12-07' });
});

test('a failed check keeps what was on the phone, says so, and is tried again', async () => {
  await syncBank(now, tools([bankRow(1)]));
  const offline = tools([bankRow(1)], 'later');
  offline.fetcher.mockRejectedValueOnce(new Error('offline'));
  await syncBank(nextDay, offline);
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-07', sync: 'failed' });
  expect(ids()).toEqual([id(1)]);
  expect(await stored(bankKey('federal', 0))).toEqual([bankRow(1)]);
  const back = tools([bankRow(1), bankRow(2)], 'later');
  await syncBank(nextDay, back);
  expect(back.fetcher).toHaveBeenCalledTimes(3);
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-08', sync: 'idle' });
});

test('a download that cannot be saved is a failed check, and shows nothing new', async () => {
  jest.mocked(AsyncStorage.multiSet).mockRejectedValueOnce(new Error('full'));
  await syncBank(now, tools([bankRow(1)]));
  expect(getBankState()).toEqual({ status: 'ready', questions: [], checkedOn: null, sync: 'failed' });
});

test('a leftover part that cannot be removed does not fail the check', async () => {
  jest.mocked(AsyncStorage.getAllKeys).mockRejectedValueOnce(new Error('busy'));
  await syncBank(now, tools([bankRow(1)]));
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-07', sync: 'idle' });
});

test('without a key the bank is never asked', async () => {
  const t = { ...tools([bankRow(1)]), publishableKey: null };
  await syncBank(now, t);
  expect(t.fetcher).not.toHaveBeenCalled();
  expect(getBankState()).toEqual({ status: 'ready', questions: [], checkedOn: null, sync: 'off' });
});

test.each([
  ['has gone', async () => AsyncStorage.removeItem(bankKey('federal', 0))],
  ['cannot be read', async () => AsyncStorage.setItem(bankKey('federal', 0), '{not json')],
  ['is not a list', async () => AsyncStorage.setItem(bankKey('federal', 0), '{"rows":1}')],
])("a part that %s means today's check is not counted, and the bank is downloaded again", async (_what, damage) => {
  await syncBank(now, tools([bankRow(1), bankRow(2, { domain: 'medications' })]));
  await damage();
  resetBankStoreForTests();
  await loadBank();
  expect(getBankState()).toMatchObject({ checkedOn: null });
  const again = tools([bankRow(1), bankRow(2, { domain: 'medications' })]);
  await syncBank(now, again);
  // The fingerprint has not changed, yet the rows are asked for: the copy on the phone is not whole.
  expect(again.fetcher).toHaveBeenCalledTimes(3);
  expect(ids()).toEqual([id(1), id(2)]);
  expect(getBankState()).toMatchObject({ checkedOn: '2026-12-07', sync: 'idle' });
});

test.each([
  ['not json', '{not json'],
  ['without its parts', JSON.stringify({ checkedOn: '2026-12-07', fingerprint: '0:' })],
  ['without its fingerprint', JSON.stringify({ checkedOn: '2026-12-07', parts: noParts })],
  ['with a part count that is not a number', JSON.stringify({ checkedOn: '2026-12-07', parts: { ...noParts, federal: 'many' }, fingerprint: '1:x' })],
  ['with an absurd part count', JSON.stringify({ checkedOn: '2026-12-07', parts: { ...noParts, federal: 1e9 }, fingerprint: '1:x' })],
])('a note of the last check that is %s counts as no check', async (_what, raw) => {
  await AsyncStorage.setItem(BANK_META_KEY, raw);
  await loadBank();
  expect(getBankState()).toEqual({ status: 'ready', questions: [], checkedOn: null, sync: 'idle' });
});

test('a kept row that is no longer a sound question is not shown', async () => {
  await syncBank(now, tools([bankRow(1), bankRow(2)]));
  await AsyncStorage.setItem(bankKey('federal', 0), JSON.stringify([bankRow(1), bankRow(2, { answer: 7 })]));
  resetBankStoreForTests();
  await loadBank();
  expect(ids()).toEqual([id(1)]);
});
