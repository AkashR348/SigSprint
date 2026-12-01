import { useCallback, useRef, useState } from 'react';

import { dayKey, recordAnswer } from './progress';
import { updateProgress } from './progressStore';

// Once saved, the points the total really moved by: a loss stops at a total of 0.
type Saved = 'saving' | 'failed' | { change: number };

/** Saves each game answer as it is given, as practice does, and keeps count of how the saves went. */
export function useGameSaves() {
  const [saves, setSaves] = useState<Saved[]>([]);
  const count = useRef(0);

  const record = useCallback((xp: number) => {
    const at = count.current++;
    // The day it was answered, even if the save lands after midnight.
    const day = dayKey(new Date());
    setSaves((s) => {
      const next = [...s];
      next[at] = 'saving';
      return next;
    });
    let change = 0;
    void updateProgress((p) => {
      const after = recordAnswer(p, day, xp);
      if (after) change = after.xp - p.xp;
      return after;
    }).then((ok) => {
      setSaves((s) => {
        const next = [...s];
        next[at] = ok ? { change } : 'failed';
        return next;
      });
    });
  }, []);

  const unsaved = saves.filter((s) => s === 'failed').length;
  const saving = saves.some((s) => s === 'saving');
  const net = saves.reduce((sum, s) => sum + (typeof s === 'object' ? s.change : 0), 0);
  return { record, unsaved, saving, net };
}
