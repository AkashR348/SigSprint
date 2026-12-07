import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import PracticeSetupScreen from '@/app/practice/setup';
import { starterQuestions } from '@/content/starterQuestions';
import { bankHolding, bankReply, bankRow } from '@/lib/bankFixture';
import { BANK_META_KEY, loadBank, resetBankStoreForTests, syncBank } from '@/lib/bankStore';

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
  await loadBank();
  await render(<PracticeSetupScreen />);
  expect(screen.getByText('Correct adds 10 points. Wrong takes 5.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start test' }));
  expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/practice/run' }));
});

test('downloaded questions are counted in the status line and can fill a longer test', async () => {
  await syncBank(new Date(), bankHolding(thirty));
  await render(<PracticeSetupScreen />);
  expect(screen.getByText(`${starter + 30} questions on this phone. Checked today.`)).toBeTruthy();
  for (const topic of ['Medications', 'Patient Safety', 'Order Entry']) await fireEvent.press(screen.getByRole('checkbox', { name: new RegExp(`^${topic}`) }));
  await fireEvent.press(screen.getByRole('radio', { name: '50 questions' }));
  expect(screen.getByText(`${federal + 30} questions · 1 topic · no timer`)).toBeTruthy();
});

test('a downloaded question that repeats a shipped one is not counted', async () => {
  await syncBank(new Date(), bankHolding([bankRow(1), bankRow(2, { stem: starterQuestions[0].stem })]));
  await render(<PracticeSetupScreen />);
  expect(screen.getByText(`${starter + 1} questions on this phone. Checked today.`)).toBeTruthy();
});

test('with only the starter questions, a failed check names them', async () => {
  const offline = bankHolding([]);
  offline.fetcher.mockRejectedValueOnce(new Error('offline'));
  await syncBank(new Date(), offline);
  await render(<PracticeSetupScreen />);
  expect(screen.getByText(`${starter} starter questions on this phone. More arrive when you are online.`)).toBeTruthy();
});

test('no test starts, and no length is claimed, until the phone has been read', async () => {
  await syncBank(new Date(), bankHolding(thirty));
  const meta = await AsyncStorage.getItem(BANK_META_KEY);
  resetBankStoreForTests();
  let finish: (raw: string | null) => void = () => {};
  jest.mocked(AsyncStorage.getItem).mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  await render(<PracticeSetupScreen />);
  expect(screen.queryByText(/questions · 4 topics/)).toBeNull();
  expect(screen.queryByText(/on this phone/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Start test' }));
  expect(mockPush).not.toHaveBeenCalled();
  await act(async () => finish(meta));
  expect(await screen.findByText('10 questions · 4 topics · no timer')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start test' }));
  expect(mockPush).toHaveBeenCalledTimes(1);
});

test('on iOS the line is not read out when the screen opens, only when it changes', async () => {
  const os = Platform.OS;
  Platform.OS = 'ios';
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  // Only the status line's own words: another notice on the screen is said by its own rule.
  const said = () => say.mock.calls.map(([text]) => text).filter((text) => /on this phone|new questions/.test(text));
  try {
    await loadBank();
    await render(<PracticeSetupScreen />);
    expect(screen.getByText(`${starter} questions on this phone.`)).toBeTruthy();
    expect(said()).toEqual([]);
    let finish: (reply: ReturnType<typeof bankReply>) => void = () => {};
    const slow = bankHolding([]);
    slow.fetcher.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    let running: Promise<void> = Promise.resolve();
    await act(async () => {
      running = syncBank(new Date(), slow);
      await Promise.resolve();
    });
    expect(await screen.findByText('Getting new questions…')).toBeTruthy();
    expect(said()).toEqual(['Getting new questions…']);
    await act(async () => {
      finish(bankReply([], '*/0'));
      await running;
    });
    expect(said()).toEqual(['Getting new questions…', `${starter} questions on this phone. Checked today.`]);
  } finally {
    Platform.OS = os;
    say.mockRestore();
  }
});
