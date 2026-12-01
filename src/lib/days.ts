const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** The phone's local calendar day, so a streak turns over at the user's midnight. */
export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** True for a real calendar date written YYYY-MM-DD; 2026-02-30 is not one. */
export function isDayKey(key: string): boolean {
  const m = DAY_KEY.exec(key);
  return m !== null && dayKey(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) === key;
}

/** Local midnight at the start of a day key. */
export function dayStart(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** The day `days` after `key`; negative goes back. */
export function addDays(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + days));
}

/** Whole calendar days from `from` to `to`; negative when `to` is earlier. */
export function daysBetween(from: string, to: string): number {
  const utc = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    // UTC has no clock changes, so every day is the same length.
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}
