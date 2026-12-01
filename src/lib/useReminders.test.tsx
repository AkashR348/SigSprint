import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';

import { dayKey, recordAnswer } from './progress';
import { loadProgress, PROGRESS_KEY, resetProgressStoreForTests, updateProgress } from './progressStore';
import { syncReminders } from './reminder';
import { useReminderState, useReminderSync } from './useReminders';

jest.mock('./reminder', () => ({ syncReminders: jest.fn() }));
const sync = jest.mocked(syncReminders);

function Probe() {
  useReminderSync();
  return <Text>{`state: ${useReminderState()}`}</Text>;
}

const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 1100)));

beforeEach(async () => {
  resetProgressStoreForTests();
  await AsyncStorage.clear();
  jest.clearAllMocks();
  sync.mockResolvedValue('on');
});

test('reminders are synced from the save once it is read, and the result is kept for the plan screen', async () => {
  await loadProgress();
  await render(<Probe />);
  // Not synced yet is not the same as off.
  expect(screen.getByText('state: null')).toBeTruthy();
  await settle();
  expect(sync).toHaveBeenCalledTimes(1);
  expect(sync.mock.calls[0][0]).toEqual({ version: 1, dailyGoal: 20, xp: 0, days: {} });
  await waitFor(() => expect(screen.getByText('state: on')).toBeTruthy());
});

test('a run of answers is one sync, made from the last of them', async () => {
  await loadProgress();
  await render(<Probe />);
  await settle();
  sync.mockClear();
  const today = dayKey(new Date());
  await act(async () => {
    await updateProgress((p) => recordAnswer(p, today, 10));
    await updateProgress((p) => recordAnswer(p, today, 10));
  });
  await settle();
  expect(sync).toHaveBeenCalledTimes(1);
  expect(sync.mock.calls[0][0].days).toEqual({ [today]: 2 });
});

test('a save that cannot be read leaves the reminders as they are', async () => {
  await AsyncStorage.setItem(PROGRESS_KEY, '{not json');
  await loadProgress();
  await render(<Probe />);
  await settle();
  expect(sync).not.toHaveBeenCalled();
});
