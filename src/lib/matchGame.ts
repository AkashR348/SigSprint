import { drugCards } from '@/content/drugCards';
import type { Source } from '@/content/questions';
import { ismpAdvice, sigCodes } from '@/content/sigCodes';

import { shuffled, XP_PER_CORRECT, XP_PER_WRONG } from './practice';

export type MatchDeck = 'names' | 'classes' | 'sig';
export type PairCount = 4 | 6 | 8;
export const PAIR_COUNTS: readonly PairCount[] = [4, 6, 8];

// `key` is what makes two pairs look alike: a board holds one pair per key, so every tile has one match.
// `fact` says the pair as a sentence, for a miss and for the result list.
// `note` is a line shown with the fact in the results, such as ISMP's advice on a code.
export type Pair = { id: string; a: string; b: string; key: string; fact: string; note?: string; source: Source };

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const classFact = (generic: string, drugClass: string) => `${capital(generic)}'s class is ${drugClass}.`;

/** Every pair a deck can deal, before any is drawn. */
export function deckPairs(deck: MatchDeck): Pair[] {
  if (deck === 'sig') {
    return sigCodes.map((s) => ({
      id: s.id,
      a: s.code,
      b: s.meaning,
      key: s.alike ?? s.meaning,
      fact: `${s.code} means ${s.meaning}.`,
      note: ismpAdvice(s),
      source: s.source,
    }));
  }
  if (deck === 'classes') {
    return drugCards.map((c) => ({
      id: c.id,
      a: c.generic,
      b: c.drugClass,
      key: c.drugClass,
      fact: classFact(c.generic, c.drugClass),
      source: c.source,
    }));
  }
  return drugCards.map((c) => ({ id: c.id, a: c.brand, b: c.generic, key: c.generic, fact: `${c.brand} is ${c.generic}.`, source: c.source }));
}

/** `count` pairs at random, never two with the same key. Fewer only if the deck runs out. */
export function drawPairs(deck: MatchDeck, count: PairCount, random: () => number = Math.random): Pair[] {
  const taken: Pair[] = [];
  for (const pair of shuffled(deckPairs(deck), random)) {
    if (taken.length === count) break;
    if (!taken.some((p) => p.key === pair.key)) taken.push(pair);
  }
  return taken;
}

export type Tile = { id: string; pair: string; label: string };

// `picked` is the tile waiting for its partner. `missed` holds the last wrong two until the next tap.
export type Board = {
  pairs: readonly Pair[];
  tiles: readonly Tile[];
  found: readonly string[];
  picked: string | null;
  missed: readonly [string, string] | null;
  misses: number;
};

export function startBoard(pairs: readonly Pair[], random: () => number = Math.random): Board {
  const tiles = pairs.flatMap((p) => [
    { id: `${p.id}:a`, pair: p.id, label: p.a },
    { id: `${p.id}:b`, pair: p.id, label: p.b },
  ]);
  return { pairs, tiles: shuffled(tiles, random), found: [], picked: null, missed: null, misses: 0 };
}

// What a tap did. `match` and `miss` are answers: each scores and counts toward today.
export type Tap = 'pick' | 'drop' | 'match' | 'miss' | 'none';

export function tapTile(board: Board, id: string): { board: Board; tap: Tap } {
  const tile = board.tiles.find((t) => t.id === id);
  if (!tile || board.found.includes(tile.pair) || isCleared(board)) return { board, tap: 'none' };
  const fresh = { ...board, missed: null };
  if (board.picked === null) return { board: { ...fresh, picked: id }, tap: 'pick' };
  if (board.picked === id) return { board: { ...fresh, picked: null }, tap: 'drop' };
  const first = board.tiles.find((t) => t.id === board.picked);
  if (first?.pair === tile.pair) return { board: { ...fresh, picked: null, found: [...board.found, tile.pair] }, tap: 'match' };
  return { board: { ...fresh, picked: null, missed: [board.picked, id], misses: board.misses + 1 }, tap: 'miss' };
}

export function isCleared(board: Board): boolean {
  return board.found.length === board.pairs.length;
}

/** The points one answer moves the total by, as in practice. */
export function tapPoints(tap: Tap): number {
  if (tap === 'match') return XP_PER_CORRECT;
  return tap === 'miss' ? -XP_PER_WRONG : 0;
}

/** The pair of the first tile in a miss: the one the player was looking for. */
export function missedPair(board: Board): Pair | null {
  if (board.missed === null) return null;
  const first = board.tiles.find((t) => t.id === board.missed?.[0]);
  return board.pairs.find((p) => p.id === first?.pair) ?? null;
}

/** The route's `deck`, or null when it is not one. */
export function toMatchDeck(value: unknown): MatchDeck | null {
  return value === 'names' || value === 'classes' || value === 'sig' ? value : null;
}

/** The route's `pairs`, or null when it is not one. */
export function toPairCount(value: unknown): PairCount | null {
  const n = Number(value);
  return n === 4 || n === 6 || n === 8 ? n : null;
}
