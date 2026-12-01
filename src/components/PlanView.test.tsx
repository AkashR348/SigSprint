import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { domainName } from '@/content/domains';
import { endPlanWarning, planEndFailed, planInvite, planPast, reminderBlocked, reminderUnasked } from '@/lib/planText';
import { loadProgress, PROGRESS_KEY, resetProgressStoreForTests } from '@/lib/progressStore';
import { askForReminders } from '@/lib/reminder';
import { topicAt } from '@/lib/studyPlan';
import { syncRemindersNow, useReminderState } from '@/lib/useReminders';

import { PlanCard } from './PlanCard';
import { PlanView } from './PlanView';

jest.mock('@/lib/useReminders', () => ({ useReminderState: jest.fn(), syncRemindersNow: jest.fn() }));
jest.mock('@/lib/reminder', () => ({ askForReminders: jest.fn() }));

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

const reminder = jest.mocked(useReminderState);
const onEdit = jest.fn();
const onStart = jest.fn();
const show = () => render(<PlanView onBack={jest.fn()} onEdit={onEdit} onStart={onStart} />);
const plan = { start: '2026-11-30', minutes: 20, exam: '2027-01-11', remind: 19 * 60 };
const first = domainName(topicAt(0));

beforeEach(async () => {
  setToday(2026, 11, 30);
  await loadSave(null);
  reminder.mockReturnValue('on');
  onEdit.mockClear();
  onStart.mockClear();
});
afterEach(() => jest.useRealTimers());

test('with no plan the screen invites one, and shows no countdown', async () => {
  await show();
  expect(screen.getByText(planInvite.title)).toBeTruthy();
  expect(screen.queryByText('DAYS LEFT')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Set up my plan' }));
  expect(onEdit).toHaveBeenCalledTimes(1);
});

test('a plan shows the days left, today against the goal, the week ahead and the fixed days', async () => {
  await loadSave({ ...baseSave, days: { '2026-11-30': 8 }, plan });
  await show();
  expect(screen.getByText('42')).toBeTruthy();
  expect(screen.getByText('Exam on Mon, Jan 11, 2027')).toBeTruthy();
  expect(screen.getByText('20 minutes a day · about 20 questions')).toBeTruthy();
  expect(screen.getByText('Reminder at 7:00 PM')).toBeTruthy();
  expect(screen.getByText('8 of 20 done today · 12 left')).toBeTruthy();
  expect(screen.getByRole('progressbar', { name: "Today's goal progress" })).toHaveProp('accessibilityValue', { min: 0, max: 100, now: 40 });
  // Labels say dates in full and carry no middle dot for a screen reader to read out.
  expect(screen.getByLabelText('42 days left. Exam on Monday, January 11, 2027. 20 minutes a day, about 20 questions. Reminder at 7:00 PM')).toBeTruthy();
  expect(screen.getByLabelText(`Today, Monday, November 30: ${first}`)).toBeTruthy();
  expect(screen.getByLabelText(`Sunday, December 6: ${domainName(topicAt(6))}`)).toBeTruthy();
  expect(screen.getByLabelText('Half mock exam. Monday, December 21, halfway there')).toBeTruthy();
  expect(screen.getByLabelText('Full mock exam. Monday, January 4, one week before')).toBeTruthy();
  expect(screen.getByLabelText('Exam day. Monday, January 11')).toBeTruthy();
  expect(screen.getByText('Mon, Dec 21 · halfway there')).toBeTruthy();
});

test("the start button hands over today's topic with the day's count and goal", async () => {
  await loadSave({ ...baseSave, days: { '2026-11-30': 8 }, plan });
  await show();
  await fireEvent.press(screen.getByRole('button', { name: `Practice ${first}` }));
  expect(onStart).toHaveBeenCalledWith({ kind: 'topic', topic: topicAt(0) }, 8, 20);
});

test('a plan with no date shows no countdown and no fixed days, and says how to get them', async () => {
  await loadSave({ ...baseSave, plan: { start: '2026-11-30', minutes: 20 } });
  await show();
  expect(screen.getByText('No exam date yet')).toBeTruthy();
  expect(screen.queryByText('DAYS LEFT')).toBeNull();
  expect(screen.queryByText('COMING UP')).toBeNull();
  expect(screen.getByText('Reminder off')).toBeTruthy();
  expect(screen.getByText(/Add your exam date to get a countdown and mock exam days\./)).toBeTruthy();
});

test('a mock exam day and exam day replace the topic', async () => {
  setToday(2027, 1, 4);
  await loadSave({ ...baseSave, plan });
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Open the mock exam' }));
  expect(onStart).toHaveBeenCalledWith({ kind: 'fullMock' }, 0, 20);

  setToday(2027, 1, 11);
  await loadSave({ ...baseSave, plan });
  await show();
  expect(screen.getAllByText('Exam day').length).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: /^Practice / })).toBeNull();
  expect(screen.queryByRole('progressbar')).toBeNull();
});

test('once the exam date has passed the screen says so, with no countdown and no topic for today', async () => {
  setToday(2027, 1, 12);
  await loadSave({ ...baseSave, plan });
  await show();
  expect(screen.getByText(planPast.title)).toBeTruthy();
  expect(screen.queryByText('DAYS LEFT')).toBeNull();
  expect(screen.queryByText('TODAY')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Set a new date' }));
  expect(onEdit).toHaveBeenCalledTimes(1);
});

test('a reminder the phone is blocking is said on the plan, and one that is off is not', async () => {
  reminder.mockReturnValue('blocked');
  await loadSave({ ...baseSave, plan });
  await show();
  expect(screen.getByText(reminderBlocked)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Open settings' })).toBeTruthy();

  await loadSave({ ...baseSave, plan: { start: '2026-11-30', minutes: 20 } });
  await show();
  expect(screen.queryByText(reminderBlocked)).toBeNull();
});

test('a reminder the phone was never asked about offers to ask, then syncs with whatever it answers', async () => {
  reminder.mockReturnValue('unasked');
  jest.mocked(askForReminders).mockResolvedValue('allowed');
  await loadSave({ ...baseSave, plan });
  reminder.mockReturnValue('unasked');
  jest.mocked(askForReminders).mockResolvedValue('allowed');
  await show();
  expect(screen.getByText(reminderUnasked)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Open settings' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Turn on reminders' }));
  expect(askForReminders).toHaveBeenCalledTimes(1);
  await waitFor(() => expect(syncRemindersNow).toHaveBeenCalledTimes(1));
});

test('ending the plan asks first, and only agreeing removes it', async () => {
  await loadSave({ ...baseSave, xp: 30, plan });
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'End this plan' }));
  expect(screen.getByText(endPlanWarning)).toBeTruthy();
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Keep my plan' }));
  expect(screen.getByRole('button', { name: 'End this plan' })).toBeTruthy();
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'End this plan' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Yes, end the plan' }));
  await waitFor(() => expect(screen.getByText(planInvite.title)).toBeTruthy());
  expect(await savedNow()).toEqual({ ...baseSave, xp: 30 });
});

test('a plan the phone would not remove stays, and the screen says so', async () => {
  await loadSave({ ...baseSave, plan });
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'End this plan' }));
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'));
  await fireEvent.press(screen.getByRole('button', { name: 'Yes, end the plan' }));
  await waitFor(() => expect(screen.getByText(planEndFailed)).toBeTruthy());
  expect(await savedNow()).toEqual({ ...baseSave, plan });
});

test('a save that cannot be read shows why, not an invitation to make a plan', async () => {
  await loadSave('{not json');
  await show();
  expect(screen.queryByText(planInvite.title)).toBeNull();
  expect(screen.getByRole('button', { name: 'Start fresh' })).toBeTruthy();
});

describe('the Home card', () => {
  const onOpen = jest.fn();
  beforeEach(() => onOpen.mockClear());

  test('invites a plan when there is none, and opens setup', async () => {
    await render(<PlanCard onOpen={onOpen} />);
    await fireEvent.press(screen.getByRole('button', { name: /Set up your study plan/ }));
    expect(onOpen).toHaveBeenCalledWith(false);
  });

  test("shows the days left, today's topic, what is left and the reminder, and opens the plan", async () => {
    await loadSave({ ...baseSave, days: { '2026-11-30': 8 }, plan });
    await render(<PlanCard onOpen={onOpen} />);
    expect(screen.getByText('42')).toBeTruthy();
    expect(screen.getByText('STUDY PLAN · EXAM MON, JAN 11')).toBeTruthy();
    expect(screen.getByText(`Today: ${first}`)).toBeTruthy();
    expect(screen.getByText('12 questions left · Reminder 7:00 PM')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: `Study plan. Exam on Monday, January 11. 42 days left. Today: ${first}. 12 questions left, Reminder 7:00 PM` }));
    expect(onOpen).toHaveBeenCalledWith(true);
  });

  test('says when the exam date has passed, with no day count', async () => {
    setToday(2027, 1, 12);
    await loadSave({ ...baseSave, plan });
    await render(<PlanCard onOpen={onOpen} />);
    expect(screen.getByText(planPast.title)).toBeTruthy();
    expect(screen.queryByText('DAYS')).toBeNull();
  });

  test('draws nothing while the save cannot be read, since no plan is not what that means', async () => {
    await loadSave('{not json');
    await render(<PlanCard onOpen={onOpen} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
