import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { needDate, planSaveFailed, reminderBlocked } from '@/lib/planText';
import { loadProgress, PROGRESS_KEY, resetProgressStoreForTests } from '@/lib/progressStore';
import { askForReminders } from '@/lib/reminder';

import { PlanSetup } from './PlanSetup';

jest.mock('@/lib/reminder', () => ({ askForReminders: jest.fn() }));
// The phone's picker is replaced by a button that picks a fixed date or time.
jest.mock('@/components/WhenField', () => {
  const { Pressable, Text } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    WhenField: ({ mode, text, onChange }: { mode: 'date' | 'time'; text: string; onChange: (d: Date) => void }) => (
      <Pressable accessibilityRole="button" accessibilityLabel={`pick ${mode}`} onPress={() => onChange(mode === 'date' ? new Date(2027, 0, 11) : new Date(2026, 10, 30, 6, 30))}>
        <Text>{text}</Text>
      </Pressable>
    ),
  };
});

// Only the calendar is faked; timers run for real so saves and renders settle as on a phone.
function setToday(year: number, month: number, day: number) {
  jest.useFakeTimers({
    now: new Date(year, month - 1, day, 9),
    doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'nextTick', 'queueMicrotask', 'performance'],
  });
}

async function loadSave(save: object | string | null) {
  resetProgressStoreForTests();
  await AsyncStorage.clear();
  if (save !== null) await AsyncStorage.setItem(PROGRESS_KEY, typeof save === 'string' ? save : JSON.stringify(save));
  await loadProgress();
  jest.clearAllMocks();
}

const baseSave = { version: 1, dailyGoal: 20, xp: 0, days: {} };

async function savedNow(): Promise<unknown> {
  const raw = await AsyncStorage.getItem(PROGRESS_KEY);
  return raw === null ? null : JSON.parse(raw);
}

const ask = jest.mocked(askForReminders);
const onSaved = jest.fn();
const show = () => render(<PlanSetup onBack={jest.fn()} onSaved={onSaved} />);
const saveButton = () => screen.getByRole('button', { name: 'Save my plan' });

beforeEach(async () => {
  setToday(2026, 11, 30);
  await loadSave(null);
  onSaved.mockClear();
});
afterEach(() => jest.useRealTimers());

test('nothing can be saved until a date is chosen or the student says there is none', async () => {
  await show();
  expect(saveButton()).toBeDisabled();
  expect(screen.getByText(needDate)).toBeTruthy();
  await fireEvent.press(screen.getByRole('checkbox', { name: "I don't have a date yet" }));
  expect(saveButton()).toBeEnabled();
  expect(screen.queryByText(needDate)).toBeNull();
  expect(screen.queryByRole('button', { name: 'pick date' })).toBeNull();
});

test('a plan with no date saves the minutes as the daily goal and starts today', async () => {
  await show();
  await fireEvent.press(screen.getByRole('checkbox', { name: "I don't have a date yet" }));
  await fireEvent.press(screen.getByRole('radio', { name: '30 minutes a day' }));
  expect(screen.getByText('30 minutes is about 30 questions. That becomes your daily goal.')).toBeTruthy();
  await fireEvent.press(saveButton());
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(await savedNow()).toEqual({ ...baseSave, dailyGoal: 30, plan: { start: '2026-11-30', minutes: 30 } });
});

test('a chosen date and an allowed reminder are saved with the plan', async () => {
  ask.mockResolvedValue('allowed');
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'pick date' }));
  expect(screen.getByText('Mon, Jan 11, 2027')).toBeTruthy();
  await fireEvent(screen.getByRole('switch', { name: 'Remind me to study' }), 'valueChange', true);
  await waitFor(() => expect(screen.getByText('7:00 PM')).toBeTruthy());
  await fireEvent.press(screen.getByRole('button', { name: 'pick time' }));
  expect(screen.getByText('6:30 AM')).toBeTruthy();
  await fireEvent.press(saveButton());
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(await savedNow()).toEqual({ ...baseSave, plan: { start: '2026-11-30', minutes: 20, exam: '2027-01-11', remind: 390 } });
});

test('the phone is asked about notifications only when the reminder is turned on', async () => {
  ask.mockResolvedValue('allowed');
  await show();
  expect(ask).not.toHaveBeenCalled();
  await fireEvent(screen.getByRole('switch', { name: 'Remind me to study' }), 'valueChange', true);
  expect(ask).toHaveBeenCalledTimes(1);
});

test('when the phone says no, the reminder stays off, the screen says why, and the plan saves without it', async () => {
  ask.mockResolvedValue('blocked');
  await show();
  await fireEvent.press(screen.getByRole('checkbox', { name: "I don't have a date yet" }));
  await fireEvent(screen.getByRole('switch', { name: 'Remind me to study' }), 'valueChange', true);
  await waitFor(() => expect(screen.getByText(reminderBlocked)).toBeTruthy());
  expect(screen.getByRole('button', { name: 'Open settings' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'pick time' })).toBeNull();
  await fireEvent.press(saveButton());
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(await savedNow()).toEqual({ ...baseSave, plan: { start: '2026-11-30', minutes: 20 } });
});

test('an existing plan fills the form, and turning the reminder off saves it off', async () => {
  await loadSave({ ...baseSave, dailyGoal: 45, plan: { start: '2026-11-20', minutes: 45, exam: '2027-01-11', remind: 420 } });
  await show();
  expect(screen.getByText('Mon, Jan 11, 2027')).toBeTruthy();
  expect(screen.getByRole('radio', { name: '45 minutes a day' })).toBeChecked();
  expect(screen.getByText('7:00 AM')).toBeTruthy();
  await fireEvent(screen.getByRole('switch', { name: 'Remind me to study' }), 'valueChange', false);
  await fireEvent.press(saveButton());
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  // The exam date did not change, so the plan keeps the day it began.
  expect(await savedNow()).toEqual({ ...baseSave, dailyGoal: 45, plan: { start: '2026-11-20', minutes: 45, exam: '2027-01-11' } });
});

test("on exam day the form keeps today's exam date, and the minutes save without losing it", async () => {
  await loadSave({ ...baseSave, plan: { start: '2026-11-01', minutes: 20, exam: '2026-11-30' } });
  await show();
  expect(screen.getByText('Mon, Nov 30, 2026')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: '10 minutes a day' }));
  await fireEvent.press(saveButton());
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
  expect(await savedNow()).toEqual({ ...baseSave, dailyGoal: 10, plan: { start: '2026-11-01', minutes: 10, exam: '2026-11-30' } });
});

test('an exam date that has passed is not kept in the form', async () => {
  await loadSave({ ...baseSave, plan: { start: '2026-10-01', minutes: 20, exam: '2026-11-15' } });
  await show();
  expect(screen.getByText('Pick your exam date')).toBeTruthy();
  expect(saveButton()).toBeDisabled();
});

test('a save the phone refuses is said, and the screen stays', async () => {
  await show();
  await fireEvent.press(screen.getByRole('checkbox', { name: "I don't have a date yet" }));
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'));
  await fireEvent.press(saveButton());
  await waitFor(() => expect(screen.getByText(planSaveFailed)).toBeTruthy());
  expect(onSaved).not.toHaveBeenCalled();
  expect(await savedNow()).toBeNull();
});

test('a save that cannot be read shows why, and no form to fill', async () => {
  await loadSave('{not json');
  await show();
  expect(screen.queryByRole('button', { name: 'Save my plan' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Start fresh' })).toBeTruthy();
});
