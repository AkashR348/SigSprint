import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { getProgressState, subscribeProgress } from './progressStore';
import { syncReminders, type ReminderState } from './reminder';

// A run of answers is one sync, not one each.
const SETTLE_MS = 1000;

// null: not yet synced, which is not the same as off.
let state: ReminderState | null = null;
const listeners = new Set<() => void>();

function set(next: ReminderState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const get = () => state;

/** How the last sync of the reminders went, or null before the first. */
export function useReminderState(): ReminderState | null {
  return useSyncExternalStore(subscribe, get, get);
}

/** Syncs at once, after the phone's answer about notifications may have changed. */
export function syncRemindersNow(): Promise<void> {
  const current = getProgressState();
  if (current.status !== 'ready') return Promise.resolve();
  return syncReminders(current.progress, new Date()).then(set);
}

/** Keeps the phone's reminders in step with saved progress. Mounted once, at the root. */
export function useReminderSync() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Reminders are left as they are while the save can't be read.
    const run = () => void syncRemindersNow();
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(run, SETTLE_MS);
    };
    soon();
    const unsubscribe = subscribeProgress(soon);
    // Coming back to the app sets the days ahead again, and notices a change in the phone's settings.
    const resumed = AppState.addEventListener('change', (next) => {
      if (next === 'active') soon();
    });
    return () => {
      clearTimeout(timer);
      unsubscribe();
      resumed.remove();
    };
  }, []);
}
