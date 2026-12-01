import type { Progress } from './progress';
import type { ReminderState } from './reminder';

// A browser cannot hold a reminder for later, so the phone's notification module is never loaded here.

export async function askForReminders(): Promise<'allowed' | 'blocked' | 'unsupported' | 'failed'> {
  return 'unsupported';
}

/** `unsupported` when the plan wants a reminder, so the plan screen can say why none will come. */
export async function syncReminders(progress: Progress, _now: Date): Promise<ReminderState> {
  return progress.plan?.remind === undefined ? 'off' : 'unsupported';
}

export function resetRemindersForTests() {}
