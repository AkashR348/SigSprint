import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { deckPairs } from '@/lib/matchGame';
import { dayKey } from '@/lib/progress';
import { loadProgress, PROGRESS_KEY, resetProgressStoreForTests } from '@/lib/progressStore';

import { MatchRunner } from './MatchRunner';

const pairs = deckPairs('names').filter((p) => ['Lipitor', 'Zoloft', 'Norvasc', 'Lasix'].includes(p.a));
const onAgain = jest.fn();
const onLeave = jest.fn();

async function stored(): Promise<{ xp: number; days: Record<string, number>; games?: object } | null> {
  return JSON.parse((await AsyncStorage.getItem(PROGRESS_KEY)) ?? 'null');
}

async function start(save: object | null = null) {
  resetProgressStoreForTests();
  await AsyncStorage.clear();
  if (save !== null) await AsyncStorage.setItem(PROGRESS_KEY, JSON.stringify(save));
  await loadProgress();
  jest.clearAllMocks();
  await render(<MatchRunner pairs={pairs} deckLabel="Brand and generic" onAgain={onAgain} onLeave={onLeave} />);
}

const tap = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

afterEach(() => {
  jest.useRealTimers();
});

test('a pair found adds 10 points and counts toward today once saved', async () => {
  await start();
  expect(screen.getByText('MATCH · BRAND AND GENERIC')).toBeTruthy();
  expect(screen.getByText('0 of 4 pairs')).toBeTruthy();
  await tap('Lipitor');
  expect(screen.getByRole('button', { name: 'Lipitor' })).toBeSelected();
  await tap('atorvastatin');
  expect(screen.getByText('1 of 4 pairs')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Lipitor, matched' })).toBeDisabled();
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 10, days: { [dayKey(new Date())]: 1 } }));
  expect(await screen.findByText('+10 points')).toBeTruthy();
});

test('a miss names the pair that was wanted, takes 5 points and still counts toward today', async () => {
  await start({ version: 1, dailyGoal: 20, xp: 30, days: {} });
  await tap('Zoloft');
  await tap('amlodipine');
  expect(screen.getByText('Not a pair. Zoloft is sertraline.')).toBeTruthy();
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 25, days: { [dayKey(new Date())]: 1 } }));
  expect(await screen.findByText('−5 points')).toBeTruthy();
});

test('clearing the board shows the time, misses, points and every pair with its source, and keeps the best time', async () => {
  jest.useFakeTimers({ now: new Date(2026, 10, 20, 10, 0, 0), doNotFake: ['nextTick', 'setImmediate'] });
  await start({ version: 1, dailyGoal: 20, xp: 10, days: {}, games: { match: { '4': 60 } } });
  expect(screen.getByText(/Best/)).toBeTruthy();
  await tap('Lipitor');
  await tap('sertraline');
  for (const [a, b] of [
    ['Lipitor', 'atorvastatin'],
    ['Zoloft', 'sertraline'],
    ['Norvasc', 'amlodipine'],
  ]) {
    await tap(a);
    await tap(b);
  }
  await act(async () => {
    jest.advanceTimersByTime(23_000);
  });
  await tap('Lasix');
  await tap('furosemide');
  expect(screen.getByText('Board cleared!')).toBeTruthy();
  expect(screen.getByLabelText('Time, 23 seconds')).toBeTruthy();
  expect(screen.getByLabelText('Misses, 1')).toBeTruthy();
  expect(screen.getByText('Lipitor is atorvastatin.')).toBeTruthy();
  expect(screen.getAllByRole('link')).toHaveLength(4);
  expect(await screen.findByText('New best time')).toBeTruthy();
  expect(await stored()).toMatchObject({ xp: 45, games: { match: { '4': 23 } } });
  expect(screen.getByLabelText('Points, Plus 35 points')).toBeTruthy();
  expect(screen.getByText('4 × 10, minus 1 × 5.')).toBeTruthy();
  await tap('Play again');
  expect(onAgain).toHaveBeenCalled();
});

test('a slower clear keeps the old best and says nothing new', async () => {
  await start({ version: 1, dailyGoal: 20, xp: 0, days: {}, games: { match: { '4': 0 } } });
  for (const [a, b] of [
    ['Lipitor', 'atorvastatin'],
    ['Zoloft', 'sertraline'],
    ['Norvasc', 'amlodipine'],
    ['Lasix', 'furosemide'],
  ]) {
    await tap(a);
    await tap(b);
  }
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 40 }));
  expect(screen.queryByText('New best time')).toBeNull();
  expect((await stored())?.games).toEqual({ match: { '4': 0 } });
});

test('pausing hides the board and stops the clock; leaving the app pauses too', async () => {
  jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
  const listeners: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, fn) => {
    listeners.push(fn as (s: string) => void);
    return { remove: jest.fn() } as never;
  });
  await start();
  await act(async () => {
    jest.advanceTimersByTime(5_000);
  });
  expect(screen.getByText('0:05')).toBeTruthy();
  await tap('Pause game');
  expect(screen.getByText('Paused')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Lipitor' })).toBeNull();
  await act(async () => {
    jest.advanceTimersByTime(30_000);
  });
  await tap('Keep playing');
  expect(screen.getByText('0:05')).toBeTruthy();
  await act(async () => listeners.forEach((fn) => fn('background')));
  expect(screen.getByText('Paused')).toBeTruthy();
  await tap('Leave game');
  expect(onLeave).toHaveBeenCalled();
});

test('an answer that could not be saved says so and adds no points', async () => {
  await start();
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'));
  await tap('Lipitor');
  await tap('atorvastatin');
  expect(await screen.findByText(/couldn't be saved on this phone/)).toBeTruthy();
  expect(screen.getByText('+0 points')).toBeTruthy();
});

test('two taps on a pair before a redraw count it once', async () => {
  await start();
  await tap('Lipitor');
  // The handler as drawn, called twice before React draws again.
  const onPress = screen.getByRole('button', { name: 'atorvastatin' }).props.onClick as () => void;
  await act(async () => {
    onPress();
    onPress();
  });
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 10, days: { [dayKey(new Date())]: 1 } }));
});

test('a best time that could not be saved says only that, not that the answers were lost', async () => {
  await start();
  for (const [a, b] of [
    ['Lipitor', 'atorvastatin'],
    ['Zoloft', 'sertraline'],
    ['Norvasc', 'amlodipine'],
  ]) {
    await tap(a);
    await tap(b);
  }
  await waitFor(async () => expect(await stored()).toMatchObject({ xp: 30 }));
  await tap('Lasix');
  // The last answer saves; the best time written after it does not.
  const set = jest.mocked(AsyncStorage.setItem);
  const real = set.getMockImplementation();
  if (real) set.mockImplementationOnce(real);
  set.mockRejectedValueOnce(new Error('full'));
  await tap('furosemide');
  expect(await screen.findByText("Your answers count, but this game's best score couldn't be saved on this phone.")).toBeTruthy();
  expect(screen.queryByText(/aren't in your streak/)).toBeNull();
});
