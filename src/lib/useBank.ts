import { useEffect, useMemo, useReducer, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { Question } from '@/content/questions';
import { starterQuestions } from '@/content/starterQuestions';

import { mergePool } from './bankPool';
import { dayKey } from './progress';
import { msUntilNextDay } from './useToday';
import { getBankState, loadBank, subscribeBank, syncBank, type BankState } from './bankStore';

export function useBank(): BankState {
  const state = useSyncExternalStore(subscribeBank, getBankState, getBankState);
  useEffect(() => {
    void loadBank();
  }, []);
  return state;
}

/** The questions a practice test draws from, or null until the phone's copy of the bank is read. */
export function usePracticePool(): readonly Question[] | null {
  const state = useBank();
  const downloaded = state.status === 'ready' ? state.questions : null;
  return useMemo(() => (downloaded === null ? null : mergePool(starterQuestions, downloaded)), [downloaded]);
}

/** Checks the bank when the app opens and whenever it comes back to the front. */
export function useBankSync() {
  useEffect(() => {
    void syncBank(new Date());
    const resumed = AppState.addEventListener('change', (next) => {
      if (next === 'active') void syncBank(new Date());
    });
    return () => resumed.remove();
  }, []);
}

/** Today's day key, redrawn when the day turns over or the app comes back to the front. */
export function useDayKey(): string {
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    let timer = setTimeout(function tick() {
      redraw();
      timer = setTimeout(tick, msUntilNextDay(new Date()));
    }, msUntilNextDay(new Date()));
    const resumed = AppState.addEventListener('change', (next) => {
      if (next === 'active') redraw();
    });
    return () => {
      clearTimeout(timer);
      resumed.remove();
    };
  }, []);
  return dayKey(new Date());
}
