import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';

import PracticeRunScreen from '@/app/practice/run';
import { bankRow } from '@/lib/bankFixture';
import { bankKey, loadBank, resetBankStoreForTests } from '@/lib/bankStore';
import { loadProgress, resetProgressStoreForTests } from '@/lib/progressStore';

let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), dismissTo: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-router/stack', () => ({ Stack: { Screen: () => null } }));

beforeEach(async () => {
  resetProgressStoreForTests();
  resetBankStoreForTests();
  await AsyncStorage.clear();
  await loadProgress();
});

// Jest finds no tests under src/app, so the route's test lives here.
test('a test is drawn from the starter and the downloaded questions together', async () => {
  await AsyncStorage.setItem(bankKey('federal'), JSON.stringify(Array.from({ length: 30 }, (_, i) => bankRow(i))));
  mockParams = { topics: 'federal', count: '25', timed: '0', show: 'each' };
  await render(<PracticeRunScreen />);
  expect(await screen.findByLabelText('Question 1 of 25')).toBeTruthy();
});

test('nothing is drawn until the phone has been read, so the test is not cut short', async () => {
  await AsyncStorage.setItem(bankKey('federal'), JSON.stringify(Array.from({ length: 30 }, (_, i) => bankRow(i))));
  let finish: (entries: [string, string | null][]) => void = () => {};
  const real = await AsyncStorage.multiGet([bankKey('federal')]);
  jest.mocked(AsyncStorage.multiGet).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  mockParams = { topics: 'federal', count: '25', timed: '0', show: 'each' };
  await render(<PracticeRunScreen />);
  expect(screen.queryByLabelText(/^Question 1 of/)).toBeNull();
  finish([['sigsprint.bank.v1.meta', null], ...real]);
  expect(await screen.findByLabelText('Question 1 of 25')).toBeTruthy();
});

test('params the setup screen never sends show the way back', async () => {
  mockParams = { topics: 'nonsense', count: '25', timed: '0', show: 'each' };
  await loadBank();
  await render(<PracticeRunScreen />);
  expect(screen.getByText("This test couldn't be set up. Go back and choose your topics again.")).toBeTruthy();
});
