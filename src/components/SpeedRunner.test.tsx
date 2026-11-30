import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { dayKey } from '@/lib/progress';
import { loadProgress, PROGRESS_KEY, resetProgressStoreForTests } from '@/lib/progressStore';
import type { Statement } from '@/lib/speedRound';

import { SpeedRunner } from './SpeedRunner';

const source = { title: 'Crestor label, DailyMed', url: 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=x' };
const s = (id: string, text: string, truth: boolean, fact: string): Statement => ({ id, kind: 'names', text, truth, fact, source });
const statements = [
  s('a', 'Crestor is atorvastatin.', false, 'Crestor is rosuvastatin.'),
  s('b', 'Lipitor is atorvastatin.', true, 'Lipitor is atorvastatin.'),
  s('c', 'Zoloft is sertraline.', true, 'Zoloft is sertraline.'),
];
const onAgain = jest.fn();
const onLeave = jest.fn();

async function stored(): Promise<{ xp: number; days: Record<string, number>; games?: { speed?: number } } | null> {
  return JSON.parse((await AsyncStorage.getItem(PROGRESS_KEY)) ?? 'null');
}

async function start(save: object | null = null) {
  resetProgressStoreForTests();
  await AsyncStorage.clear();
  if (save !== null) await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(save));
  await loadProgress();
  jest.clearAllMocks();
  await render(<SpeedRunner statements={statements} onAgain={onAgain} onLeave={onLeave} />);
  await press('Start');
}

const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const later = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
});

afterEach(() => {
  jest.useRealTimers();
});

test('the rules show first, with the points and the 2-second correction, and nothing runs until Start', async () => {
  resetProgressStoreForTests();
  await AsyncStorage.clear();
  await loadProgress();
  await render(<SpeedRunner statements={statements} onAgain={onAgain} onLeave={onLeave} />);
  expect(screen.getByText(/as many as you can in 60 seconds/)).toBeTruthy();
  expect(screen.getByText(/Right adds 10 points and wrong takes 5/)).toBeTruthy();
  await press('Back');
  expect(onLeave).toHaveBeenCalled();
});

test('a right answer adds 10 points and counts toward today, and moves straight on', async () => {
  await start();
  expect(screen.getByText('Crestor is atorvastatin.')).toBeTruthy();
  await press('False');
  expect(screen.getByText('Lipitor is atorvastatin.')).toBeTruthy();
  expect(screen.getByText('Right! Streak 1')).toBeTruthy();
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 10, days: { [dayKey(new Date())]: 1 } }));
});

test('a wrong answer shows the fact for 2 seconds with the clock stopped, takes 5 points and counts toward today', async () => {
  await start({ version: 1, dailyGoal: 20, xp: 20, days: {} });
  await later(10_000);
  expect(screen.getByText('0:50')).toBeTruthy();
  await press('True');
  expect(screen.getByText("You said true. It's false.")).toBeTruthy();
  expect(screen.getByText('Crestor is rosuvastatin.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'False' })).toBeDisabled();
  await later(1_900);
  expect(screen.getByText('0:50')).toBeTruthy();
  await later(200);
  expect(screen.getByText('Lipitor is atorvastatin.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'False' })).toBeEnabled();
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 15, days: { [dayKey(new Date())]: 1 } }));
});

test('a swipe right says true and a short drag says nothing', async () => {
  await start();
  const card = screen.getByTestId('statement-card');
  await fireEvent(card, 'touchStart', { nativeEvent: { pageX: 100 } });
  await fireEvent(card, 'responderRelease', { nativeEvent: { pageX: 140 } });
  expect(screen.getByText('Crestor is atorvastatin.')).toBeTruthy();
  await fireEvent(card, 'touchStart', { nativeEvent: { pageX: 100 } });
  await fireEvent(card, 'responderRelease', { nativeEvent: { pageX: 300 } });
  expect(screen.getByText("You said true. It's false.")).toBeTruthy();
});

test('when time runs out the round ends with the score, the misses and their sources, and keeps a new best', async () => {
  await start({ version: 1, dailyGoal: 20, xp: 20, days: {}, games: { speed: 0 } });
  await press('True');
  await later(2_000);
  await press('True');
  await later(60_000);
  expect(screen.getByText("Time's up!")).toBeTruthy();
  expect(screen.getByLabelText('Right, 1')).toBeTruthy();
  expect(screen.getByLabelText('Wrong, 1')).toBeTruthy();
  expect(screen.getByText('The 1 you missed'.toUpperCase())).toBeTruthy();
  expect(screen.getByText('False. Crestor is rosuvastatin.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Source: Crestor label, DailyMed' })).toBeTruthy();
  expect(await screen.findByText('New best score')).toBeTruthy();
  expect((await stored())?.games).toEqual({ speed: 1 });
  expect(screen.getByLabelText('Points, Plus 5 points')).toBeTruthy();
});

test('an answer after time is up is not taken', async () => {
  await start();
  await later(60_000);
  expect(screen.getByText("Time's up!")).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'True' })).toBeNull();
  expect((await stored())?.days ?? {}).toEqual({});
});

test('a lower score keeps the old best and says so', async () => {
  await start({ version: 1, dailyGoal: 20, xp: 0, days: {}, games: { speed: 14 } });
  await press('False');
  await press('True');
  await press('True');
  expect(screen.getByText('You answered every statement!')).toBeTruthy();
  expect(await screen.findByText('Your best is still 14 right.')).toBeTruthy();
  expect(screen.queryByText('New best score')).toBeNull();
});

test('pausing hides the statement and stops the clock', async () => {
  await start();
  await later(5_000);
  await press('Pause game');
  expect(screen.queryByText('Crestor is atorvastatin.')).toBeNull();
  await later(30_000);
  await press('Keep playing');
  expect(screen.getByText('0:55')).toBeTruthy();
});

test('two taps before a redraw answer two statements in turn, never the same one twice', async () => {
  await start();
  // The handler as drawn, called twice before React draws again.
  const onPress = screen.getByRole('button', { name: 'False' }).props.onClick as () => void;
  await act(async () => {
    onPress();
    onPress();
  });
  // Right on the first (+10), wrong on the second (-5).
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 5, days: { [dayKey(new Date())]: 2 } }));
  expect(screen.getByText("You said false. It's true.")).toBeTruthy();
  // The statement and, under it, the fact it states.
  expect(screen.getAllByText('Lipitor is atorvastatin.')).toHaveLength(2);
});

test('a pause during a correction keeps it on show for its full 2 seconds after the return', async () => {
  await start();
  await press('True');
  await later(1_000);
  await press('Pause game');
  await later(5_000);
  await press('Keep playing');
  expect(screen.getByText('Crestor is rosuvastatin.')).toBeTruthy();
  await later(1_900);
  expect(screen.getByText('Crestor is rosuvastatin.')).toBeTruthy();
  await later(200);
  expect(screen.getByText('Lipitor is atorvastatin.')).toBeTruthy();
});

test('a wrong last answer still shows its correction before the results', async () => {
  await start();
  await press('False');
  await press('True');
  await press('False');
  expect(screen.getByText("You said false. It's true.")).toBeTruthy();
  await later(2_000);
  expect(screen.getByText('You answered every statement!')).toBeTruthy();
});

test('a best score that could not be saved says only that, not that the answers were lost', async () => {
  await start();
  await press('False');
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 10 }));
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'));
  await later(60_000);
  expect(await screen.findByText("Your answers count, but this game's best score couldn't be saved on this phone.")).toBeTruthy();
  expect(screen.queryByText(/aren't in your streak/)).toBeNull();
});

test('a screen reader hears the next statement after a right answer and after a correction', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  await start();
  await press('False');
  expect(say).toHaveBeenCalledWith('Right. Streak 1. Next: Lipitor is atorvastatin.');
  await press('False');
  await later(2_000);
  expect(say).toHaveBeenCalledWith('Next: Zoloft is sertraline.');
  say.mockRestore();
});

test('a round with nothing right sets no best score', async () => {
  await start();
  await press('True');
  await later(2_000);
  await later(60_000);
  expect(screen.getByText("Time's up!")).toBeTruthy();
  await waitFor(async () => expect(await stored()).toMatchObject({ days: { [dayKey(new Date())]: 1 } }));
  expect(screen.queryByText('New best score')).toBeNull();
  expect((await stored())?.games).toBeUndefined();
});
