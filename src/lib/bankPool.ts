import type { Question } from '@/content/questions';

import { stemKey } from './bankFetch';

/** The shipped questions, then each downloaded one that asks something not already there, by its stem's letters and digits. */
export function mergePool(shipped: readonly Question[], downloaded: readonly Question[]): Question[] {
  const seen = new Set(shipped.map((q) => stemKey(q.stem)));
  const pool = [...shipped];
  for (const q of downloaded) {
    const key = stemKey(q.stem);
    if (seen.has(key)) continue;
    seen.add(key);
    pool.push(q);
  }
  return pool;
}
