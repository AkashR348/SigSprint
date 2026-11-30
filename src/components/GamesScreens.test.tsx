import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen } from '@testing-library/react-native';

import GamesScreen from '@/app/(tabs)/games';
import MatchSetupScreen from '@/app/match/setup';
import { loadProgress, PROGRESS_KEY, resetProgressStoreForTests } from '@/lib/progressStore';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ push: mockPush, back: jest.fn() }) }));

async function load(save: object | string | null) {
  resetProgressStoreForTests();
  await AsyncStorage.clear();
  if (save !== null) await AsyncStorage.setItem(PROGRESS_KEY, typeof save === 'string' ? save : JSON.stringify(save));
  await loadProgress();
  mockPush.mockClear();
}

const base = { version: 1, dailyGoal: 20, xp: 0, days: {} };

// Jest finds no tests under src/app, so the routes' tests live here.
test('the Games tab opens Match setup and the Speed round, and states the points rule', async () => {
  await load(null);
  await render(<GamesScreen />);
  expect(screen.getByText(/Right adds 10 points and wrong takes 5, as in practice/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /^Match\./ }));
  expect(mockPush).toHaveBeenCalledWith('/match/setup');
  await fireEvent.press(screen.getByRole('button', { name: /^Speed round\./ }));
  expect(mockPush).toHaveBeenCalledWith('/speed/run');
});

test('the Games tab shows the best scores kept on the phone, and none from a save it could not read', async () => {
  await load({ ...base, games: { match: { '6': 41 }, speed: 14 } });
  await render(<GamesScreen />);
  expect(screen.getByText('6 pairs: 0:41')).toBeTruthy();
  expect(screen.getByText('Best 14 right')).toBeTruthy();
  await load('not a save');
  await render(<GamesScreen />);
  expect(screen.queryByText(/6 pairs:/)).toBeNull();
  expect(screen.queryByText(/Best \d+ right/)).toBeNull();
});

test('Match setup offers the three decks and 4, 6 or 8 pairs, and starts the choice', async () => {
  await load({ ...base, games: { match: { '8': 95 } } });
  await render(<MatchSetupScreen />);
  expect(screen.getByRole('radio', { name: /What to match, Brand and generic/ })).toBeChecked();
  expect(screen.getByText('No best time for 6 pairs yet.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: /What to match, Sig code and meaning/ }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Pairs on the board, 8' }));
  expect(screen.getByText('Your best for 8 pairs: 1:35')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Start match' }));
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/match/run', params: { deck: 'sig', pairs: '8' } });
});
