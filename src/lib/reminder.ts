import {
  AndroidImportance,
  cancelAllScheduledNotificationsAsync,
  cancelScheduledNotificationAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  SchedulableTriggerInputTypes,
  scheduleNotificationAsync,
  setNotificationChannelAsync,
} from 'expo-notifications';
import { Platform } from 'react-native';

import type { Progress } from './progress';
import { plannedReminders } from './reminderPlan';

// `off`: no reminder is wanted. `unasked`: wanted, but this phone has not been asked to allow notifications.
// `blocked`: wanted, but the phone's settings forbid them.
// `unsupported`: this is a browser, which reminder.web.ts answers for. `failed`: the phone refused; the next sync tries again.
export type ReminderState = 'off' | 'on' | 'unasked' | 'blocked' | 'unsupported' | 'failed';

const CHANNEL = 'study-reminder';

// What this launch has set on the phone, by reminder id; null until the first sync clears the phone's list.
let waiting: Map<string, string> | null = null;
let queue: Promise<unknown> = Promise.resolve();

// Android 13 and later show the permission prompt only once the app has a channel.
async function channel() {
  if (Platform.OS === 'android') await setNotificationChannelAsync(CHANNEL, { name: 'Study reminder', importance: AndroidImportance.DEFAULT });
}

/** Asks the phone to allow notifications, when the student turns the reminder on. */
export async function askForReminders(): Promise<'allowed' | 'blocked' | 'unsupported' | 'failed'> {
  try {
    if ((await getPermissionsAsync()).granted) return 'allowed';
    await channel();
    // Only what a reminder uses: no badge is ever set.
    const answer = await requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
    return answer.granted ? 'allowed' : 'blocked';
  } catch {
    return 'failed';
  }
}

async function sync(progress: Progress, now: Date): Promise<ReminderState> {
  const on = progress.plan?.remind !== undefined;
  try {
    const wanted = plannedReminders(progress, now);
    const permission = on ? await getPermissionsAsync() : null;
    const permitted = permission?.granted === true;
    if (waiting === null || !permitted) {
      // Nothing else in the app sets notifications, so the whole list is this module's.
      if (waiting === null || waiting.size > 0) await cancelAllScheduledNotificationsAsync();
      waiting = new Map();
    }
    if (!on) return 'off';
    // Never asked, as after a restore, or turned down once on Android: either way it can be asked.
    if (!permitted) return permission?.canAskAgain === true ? 'unasked' : 'blocked';
    await channel();
    const next = new Map(wanted.map((r) => [r.id, `${r.at}|${r.title}|${r.body}`]));
    for (const id of [...waiting.keys()]) {
      if (waiting.get(id) === next.get(id)) continue;
      await cancelScheduledNotificationAsync(id);
      waiting.delete(id);
    }
    for (const r of wanted) {
      if (waiting.has(r.id)) continue;
      await scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, sound: 'default' },
        trigger: { type: SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
      });
      waiting.set(r.id, next.get(r.id) ?? '');
    }
    return 'on';
  } catch {
    // What is on the phone is no longer known, so the next sync starts from a cleared list.
    waiting = null;
    return 'failed';
  }
}

/** Makes the reminders waiting on the phone match the plan. Runs one at a time. */
export function syncReminders(progress: Progress, now: Date): Promise<ReminderState> {
  // A sync that somehow threw must not stop the ones after it.
  const run = queue.catch(() => {}).then(() => sync(progress, now));
  queue = run;
  return run;
}

/** Test seam: forget what was set. */
export function resetRemindersForTests() {
  waiting = null;
  queue = Promise.resolve();
}
