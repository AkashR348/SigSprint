import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { domainName } from '@/content/domains';

import { freshProgress, type Progress } from './progress';
import { askForReminders, resetRemindersForTests, syncReminders } from './reminder';
import * as web from './reminder.web';
import { REMINDER_DAYS } from './reminderPlan';
import { topicAt } from './studyPlan';

jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
}));

const phone = jest.mocked(Notifications);
const START = '2026-11-30';
const morning = new Date(2026, 10, 30, 9);
const planned = (over: Partial<Progress> = {}): Progress => ({
  ...freshProgress(),
  plan: { start: START, minutes: 20, exam: '2027-01-11', remind: 19 * 60 },
  ...over,
});
const permission = (granted: boolean, canAskAgain = false) => ({ granted, canAskAgain }) as Awaited<ReturnType<typeof Notifications.getPermissionsAsync>>;

beforeEach(() => {
  jest.clearAllMocks();
  resetRemindersForTests();
  phone.getPermissionsAsync.mockResolvedValue(permission(true));
  phone.scheduleNotificationAsync.mockResolvedValue('id');
});

test('the first sync clears the phone, then sets one dated reminder per day', async () => {
  expect(await syncReminders(planned(), morning)).toBe('on');
  expect(phone.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  expect(phone.scheduleNotificationAsync).toHaveBeenCalledTimes(REMINDER_DAYS);
  expect(phone.scheduleNotificationAsync).toHaveBeenNthCalledWith(1, {
    identifier: `study-${START}`,
    content: { title: 'Time to sprint', body: `Today is ${domainName(topicAt(0))}. 20 questions to go, and 42 days to your exam.`, sound: 'default' },
    trigger: { type: 'date', date: new Date(2026, 10, 30, 19).getTime(), channelId: 'study-reminder' },
  });
  // The phone is never asked for permission by a sync; only the setup screen asks.
  expect(phone.requestPermissionsAsync).not.toHaveBeenCalled();
});

test("an answer replaces only today's reminder, and meeting the goal removes it", async () => {
  await syncReminders(planned({ days: { [START]: 1 } }), morning);
  jest.clearAllMocks();
  phone.getPermissionsAsync.mockResolvedValue(permission(true));

  await syncReminders(planned({ days: { [START]: 2 } }), morning);
  expect(phone.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  expect(phone.cancelScheduledNotificationAsync.mock.calls).toEqual([[`study-${START}`]]);
  expect(phone.scheduleNotificationAsync).toHaveBeenCalledTimes(1);
  expect(phone.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({ identifier: `study-${START}`, content: expect.objectContaining({ body: `18 questions left today. ${domainName(topicAt(0))} is up.` }) }),
  );

  jest.clearAllMocks();
  phone.getPermissionsAsync.mockResolvedValue(permission(true));
  await syncReminders(planned({ days: { [START]: 20 } }), morning);
  expect(phone.cancelScheduledNotificationAsync.mock.calls).toEqual([[`study-${START}`]]);
  expect(phone.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('a sync with nothing changed touches nothing', async () => {
  await syncReminders(planned(), morning);
  jest.clearAllMocks();
  phone.getPermissionsAsync.mockResolvedValue(permission(true));
  expect(await syncReminders(planned(), morning)).toBe('on');
  expect(phone.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  expect(phone.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('turning the reminder off, or ending the plan, clears what was set', async () => {
  await syncReminders(planned(), morning);
  jest.clearAllMocks();
  expect(await syncReminders(freshProgress(), morning)).toBe('off');
  expect(phone.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  expect(phone.scheduleNotificationAsync).not.toHaveBeenCalled();
  // Off needs no permission, so the phone is not asked about it.
  expect(phone.getPermissionsAsync).not.toHaveBeenCalled();
});

test('with notifications turned off in settings the reminder is blocked, not on', async () => {
  phone.getPermissionsAsync.mockResolvedValue(permission(false));
  expect(await syncReminders(planned(), morning)).toBe('blocked');
  expect(phone.scheduleNotificationAsync).not.toHaveBeenCalled();
});

test('a phone that was never asked, as after a restore, is unasked and not blocked', async () => {
  phone.getPermissionsAsync.mockResolvedValue(permission(false, true));
  expect(await syncReminders(planned(), morning)).toBe('unasked');
  expect(phone.scheduleNotificationAsync).not.toHaveBeenCalled();
  expect(phone.requestPermissionsAsync).not.toHaveBeenCalled();
});

test('a sync that throws does not stop the ones after it', async () => {
  phone.getPermissionsAsync.mockImplementationOnce(() => {
    throw new Error('broken');
  });
  expect(await syncReminders(planned(), morning)).toBe('failed');
  expect(await syncReminders(planned(), morning)).toBe('on');
});

test('a refusal from the phone is a failure, and the next sync starts again from a cleared list', async () => {
  phone.scheduleNotificationAsync.mockRejectedValueOnce(new Error('refused'));
  expect(await syncReminders(planned(), morning)).toBe('failed');
  jest.clearAllMocks();
  phone.getPermissionsAsync.mockResolvedValue(permission(true));
  phone.scheduleNotificationAsync.mockResolvedValue('id');
  expect(await syncReminders(planned(), morning)).toBe('on');
  expect(phone.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
  expect(phone.scheduleNotificationAsync).toHaveBeenCalledTimes(REMINDER_DAYS);
});

test('Android gets its channel before a reminder is set, and before the phone is asked for permission', async () => {
  const os = jest.replaceProperty(Platform, 'OS', 'android');
  await syncReminders(planned(), morning);
  expect(phone.setNotificationChannelAsync).toHaveBeenCalledWith('study-reminder', { name: 'Study reminder', importance: 3 });
  expect(phone.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(phone.scheduleNotificationAsync.mock.invocationCallOrder[0]);

  jest.clearAllMocks();
  phone.getPermissionsAsync.mockResolvedValue(permission(false, true));
  phone.requestPermissionsAsync.mockResolvedValue(permission(true));
  expect(await askForReminders()).toBe('allowed');
  expect(phone.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(phone.requestPermissionsAsync.mock.invocationCallOrder[0]);
  os.restore();
});

test('a browser has no reminders, says so only when one is wanted, and never loads the phone module', async () => {
  expect(await web.syncReminders(planned(), morning)).toBe('unsupported');
  expect(await web.syncReminders(freshProgress(), morning)).toBe('off');
  expect(await web.askForReminders()).toBe('unsupported');
  expect(phone.getPermissionsAsync).not.toHaveBeenCalled();
});

test('turning the reminder on asks the phone only when it has not already agreed', async () => {
  expect(await askForReminders()).toBe('allowed');
  expect(phone.requestPermissionsAsync).not.toHaveBeenCalled();
  phone.getPermissionsAsync.mockResolvedValue(permission(false));
  phone.requestPermissionsAsync.mockResolvedValue(permission(false));
  expect(await askForReminders()).toBe('blocked');
  // Alerts and sound only: the app never sets a badge.
  expect(phone.requestPermissionsAsync.mock.calls).toEqual([[{ ios: { allowAlert: true, allowSound: true, allowBadge: false } }]]);
  // iOS has no channel to make.
  expect(phone.setNotificationChannelAsync).not.toHaveBeenCalled();
  phone.requestPermissionsAsync.mockRejectedValue(new Error('no'));
  expect(await askForReminders()).toBe('failed');
});
