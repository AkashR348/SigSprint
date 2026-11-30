import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, screen } from '@testing-library/react-native';

import MatchRunScreen from '@/app/match/run';
import SpeedRunScreen from '@/app/speed/run';
import { loadProgress, resetProgressStoreForTests } from '@/lib/progressStore';

const mockOptions = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), replace: jest.fn(), dismiss: jest.fn(), dismissTo: jest.fn(), canDismiss: () => true, canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
  Stack: {
    Screen: ({ options }: { options: object }) => {
      mockOptions(options);
      return null;
    },
  },
}));

beforeEach(async () => {
  resetProgressStoreForTests();
  await AsyncStorage.clear();
  await loadProgress();
  mockOptions.mockClear();
});

// Jest finds no tests under src/app, so the routes' tests live here.
test('a match board opens with the pairs asked for and cannot be left by a swipe back', async () => {
  mockParams = { deck: 'sig', pairs: '4' };
  await render(<MatchRunScreen />);
  expect(screen.getByText('MATCH · SIG CODE AND MEANING')).toBeTruthy();
  expect(screen.getByText('0 of 4 pairs')).toBeTruthy();
  expect(mockOptions).toHaveBeenCalledWith({ gestureEnabled: false });
});

test('a match route with values that are not a deck and a size says so', async () => {
  mockParams = { deck: 'drugs', pairs: '5' };
  await render(<MatchRunScreen />);
  expect(screen.getByText("This game couldn't be set up. Go back and choose again.")).toBeTruthy();
});

test('the speed round opens on its rules and cannot be left by a swipe back', async () => {
  await render(<SpeedRunScreen />);
  expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy();
  expect(mockOptions).toHaveBeenCalledWith({ gestureEnabled: false });
});
