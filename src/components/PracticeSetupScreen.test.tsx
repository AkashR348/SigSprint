import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';

import PracticeSetupScreen from '@/app/practice/setup';
import { starterQuestions } from '@/content/starterQuestions';
import { bankRow } from '@/lib/bankFixture';
import { BANK_META_KEY, bankKey, loadBank, resetBankStoreForTests, syncBank } from '@/lib/bankStore';
import { dayKey } from '@/lib/progress';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));

const starter = starterQuestions.length;
const federal = starterQuestions.filter((q) => q.domain === 'federal').length;
const thirty = Array.from({ length: 30 }, (_, i) => bankRow(i));

beforeEach(async () => {
  resetBankStoreForTests();
  await AsyncStorage.clear();
  mockPush.mockClear();
});

// Jest finds no tests under src/app, so the route's test lives here.
test('the setup screen states the points rule before a test starts', async () => {
  await render(<PracticeSetupScreen />);
  expect(screen.getByText('Correct adds 10 points. Wrong takes 5.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start test' }));
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/practice/run' }));
});

test('downloaded questions are counted in the status line and can fill a longer test', async () => {
  await AsyncStorage.setItem(bankKey('federal'), JSON.stringify(thirty));
  await AsyncStorage.setItem(BANK_META_KEY, JSON.stringify({ checkedOn: dayKey(new Date()) }));
  await loadBank();
  await render(<PracticeSetupScreen />);
  expect(screen.getByText(`${starter + 30} questions on this phone. Checked today.`)).toBeTruthy();
  for (const topic of ['Medications', 'Patient Safety', 'Order Entry']) await fireEvent.press(screen.getByRole('checkbox', { name: new RegExp(`^${topic}`) }));
  await fireEvent.press(screen.getByRole('radio', { name: '50 questions' }));
  expect(screen.getByText(`${federal + 30} questions · 1 topic · no timer`)).toBeTruthy();
});

test('with only the starter questions, a failed check names them', async () => {
  await syncBank(new Date(), { fetcher: jest.fn().mockRejectedValue(new Error('offline')), url: 'https://example.supabase.co', publishableKey: 'sb_publishable_test' });
  await render(<PracticeSetupScreen />);
  expect(screen.getByText(`${starter} starter questions on this phone. More arrive when you are online.`)).toBeTruthy();
});
