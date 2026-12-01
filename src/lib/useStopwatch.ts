import { useCallback, useEffect, useRef, useState } from 'react';

// performance.now, not Date.now, so a change to the phone's clock doesn't move the game clock.
/** Milliseconds counted while `running`, redrawn a few times a second. `read` gives the exact count now. */
export function useStopwatch(running: boolean): { ms: number; read: () => number } {
  // Time banked before the current run, and when the current run began.
  const banked = useRef(0);
  const since = useRef<number | null>(null);
  const [ms, setMs] = useState(0);

  const read = useCallback(() => banked.current + (since.current === null ? 0 : performance.now() - since.current), []);

  useEffect(() => {
    if (!running) return;
    since.current = performance.now();
    const timer = setInterval(() => setMs(read()), 250);
    return () => {
      clearInterval(timer);
      banked.current = read();
      since.current = null;
      setMs(banked.current);
    };
  }, [running, read]);

  return { ms, read };
}
