import type { Progress } from './progress';

// Best scores, kept on the phone. `match` is the fastest clear in whole seconds, by pairs on the board.
// `speed` is the most right answers in one speed round.
export type MatchSize = '4' | '6' | '8';
export type GameBests = { match?: Partial<Record<MatchSize, number>>; speed?: number };

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const SIZES: readonly MatchSize[] = ['4', '6', '8'];

/** Stored bests if every field is sound, else null. */
export function parseGames(value: unknown): GameBests | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some((k) => k !== 'match' && k !== 'speed')) return null;
  const games: GameBests = {};
  if (v.match !== undefined) {
    if (typeof v.match !== 'object' || v.match === null || Array.isArray(v.match)) return null;
    const match: Partial<Record<MatchSize, number>> = {};
    for (const [size, seconds] of Object.entries(v.match)) {
      if (!SIZES.includes(size as MatchSize) || !isCount(seconds)) return null;
      match[size as MatchSize] = seconds;
    }
    games.match = match;
  }
  if (v.speed !== undefined) {
    if (!isCount(v.speed)) return null;
    games.speed = v.speed;
  }
  return games;
}

/** Progress with a cleared board's time kept if it beats the best for that size. */
export function recordMatchTime(progress: Progress, size: MatchSize, seconds: number): Progress | null {
  if (!isCount(seconds)) return null;
  const best = progress.games?.match?.[size];
  if (best !== undefined && best <= seconds) return progress;
  return { ...progress, games: { ...progress.games, match: { ...progress.games?.match, [size]: seconds } } };
}

/** Progress with a speed round's right answers kept if they beat the best. */
export function recordSpeedBest(progress: Progress, right: number): Progress | null {
  if (!isCount(right)) return null;
  const best = progress.games?.speed;
  // A round with nothing right sets no best.
  if (right === 0 || (best !== undefined && best >= right)) return progress;
  return { ...progress, games: { ...progress.games, speed: right } };
}
