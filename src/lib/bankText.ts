import type { BankState } from './bankStore';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type BankLine = { tone: 'ok' | 'busy' | 'warn'; text: string };

/** The one line the practice setup screen says about the bank, or null while the phone's copy is being read. `downloaded` counts those a test can draw. */
export function bankLine(state: BankState, starter: number, downloaded: number, today: string): BankLine | null {
  if (state.status === 'loading') return null;
  const total = starter + downloaded;
  const have = `${plural(total, 'question', 'questions')} on this phone.`;
  if (state.sync === 'checking') return { tone: 'busy', text: 'Getting new questions…' };
  if (state.sync === 'failed') {
    return downloaded === 0
      ? { tone: 'warn', text: `${plural(starter, 'starter question', 'starter questions')} on this phone. More arrive when you are online.` }
      : { tone: 'warn', text: `Couldn't check for new questions. You still have ${total} on this phone.` };
  }
  // Only a check that finished today is called one.
  return { tone: 'ok', text: state.sync === 'idle' && state.checkedOn === today ? `${have} Checked today.` : have };
}
