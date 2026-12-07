import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react-native';

import PracticeRunScreen from '@/app/practice/run';
import { starterQuestions } from '@/content/starterQuestions';
import { bankHolding, bankRow } from '@/lib/bankFixture';
import { BANK_META_KEY, loadBank, resetBankStoreForTests, syncBank } from '@/lib/bankStore';
import { loadProgress, resetProgressStoreForTests } from '@/lib/progressStore';
import { usePracticePool } from '@/lib/useBank';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-router/stack', () => ({ Stack: { Screen: () => null } }));

const thirty = Array.from({ length: 30 }, (_, i) => bankRow(i));
const federal = starterQuestions.filter((q) => q.domain === 'federal');

beforeEach(async () => {
  resetProgressStoreForTests();
  resetBankStoreForTests();
  await AsyncStorage.clear();
  await loadProgress();
});

test('the pool a test is drawn from holds every shipped question and every downloaded one', async () => {
  await syncBank(new Date(), bankHolding(thirty));
  const { result } = await renderHook(() => usePracticePool());
  await waitFor(() => expect(result.current).not.toBeNull());
  const ids = result.current!.map((q) => q.id);
  expect(ids).toEqual([...starterQuestions.map((q) => q.id), ...thirty.map((row) => `bank-${String(row.id)}`)]);
});

// Jest finds no tests under src/app, so the route's test lives here.
test('a test longer than the shipped questions allow is filled from the downloaded ones', async () => {
  await syncBank(new Date(), bankHolding(thirty));
  // More than the shipped federal questions, and more than the downloaded ones: only both together fill it.
  expect(federal.length).toBeLessThan(50);
  expect(federal.length + 30).toBeLessThan(50);
  mockParams = { topics: 'federal', count: '50', timed: '0', show: 'each' };
  await render(<PracticeRunScreen />);
  expect(await screen.findByLabelText(`Question 1 of ${federal.length + 30}`)).toBeTruthy();
});

test('it says it is loading, and draws nothing, until the phone has been read', async () => {
  await syncBank(new Date(), bankHolding(thirty));
  const meta = await AsyncStorage.getItem(BANK_META_KEY);
  resetBankStoreForTests();
  let finish: (raw: string | null) => void = () => {};
  jest.mocked(AsyncStorage.getItem).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  mockParams = { topics: 'federal', count: '50', timed: '0', show: 'each' };
  await render(<PracticeRunScreen />);
  expect(screen.getByRole('header', { name: 'Loading questions…' })).toBeTruthy();
  expect(screen.queryByLabelText(/^Question 1 of/)).toBeNull();
  await act(async () => finish(meta));
  expect(await screen.findByLabelText(`Question 1 of ${federal.length + 30}`)).toBeTruthy();
  expect(screen.queryByText('Loading questions…')).toBeNull();
});

test('params the setup screen never sends show the way back', async () => {
  mockParams = { topics: 'nonsense', count: '25', timed: '0', show: 'each' };
  await loadBank();
  await render(<PracticeRunScreen />);
  expect(screen.getByText("This test couldn't be set up. Go back and choose your topics again.")).toBeTruthy();
});
