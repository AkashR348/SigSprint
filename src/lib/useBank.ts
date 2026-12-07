import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import type { Question } from '@/content/questions';
import { starterQuestions } from '@/content/starterQuestions';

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
  return useMemo(() => (downloaded === null ? null : [...starterQuestions, ...downloaded]), [downloaded]);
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
