import { parseGames, recordMatchTime, recordSpeedBest } from './gameSave';
import { freshProgress, parseProgress } from './progress';

test('sound bests are read back; anything else makes the save unsound', () => {
  expect(parseGames({})).toEqual({});
  expect(parseGames({ match: { '4': 20, '8': 75 }, speed: 14 })).toEqual({ match: { '4': 20, '8': 75 }, speed: 14 });
  for (const bad of [null, [], { match: { '5': 10 } }, { match: { '6': -1 } }, { match: { '6': 1.5 } }, { speed: '3' }, { other: 1 }, { match: [] }]) {
    expect(parseGames(bad)).toBeNull();
  }
});

test('a save with bests loads, and a save with damaged bests is unsound', () => {
  const base = { version: 1, dailyGoal: 20, xp: 0, days: {} };
  expect(parseProgress({ ...base, games: { speed: 9 } })?.games).toEqual({ speed: 9 });
  expect(parseProgress({ ...base, games: { speed: -9 } })).toBeNull();
  expect(parseProgress(base)?.games).toBeUndefined();
});

test('a match time is kept only when it beats the best for that size', () => {
  const first = recordMatchTime(freshProgress(), '6', 41);
  expect(first?.games).toEqual({ match: { '6': 41 } });
  const slower = recordMatchTime(first!, '6', 50);
  expect(slower).toBe(first);
  expect(recordMatchTime(first!, '6', 38)?.games?.match).toEqual({ '6': 38 });
  expect(recordMatchTime(first!, '4', 60)?.games?.match).toEqual({ '6': 41, '4': 60 });
  expect(recordMatchTime(first!, '6', -1)).toBeNull();
});

test('a speed score is kept only when it beats the best, and keeps the match times', () => {
  const p = recordMatchTime(freshProgress(), '4', 20)!;
  const first = recordSpeedBest(p, 12);
  expect(first?.games).toEqual({ match: { '4': 20 }, speed: 12 });
  expect(recordSpeedBest(first!, 12)).toBe(first);
  expect(recordSpeedBest(first!, 13)?.games?.speed).toBe(13);
  expect(recordSpeedBest(first!, 2.5)).toBeNull();
  // Nothing right is not a best.
  expect(recordSpeedBest(p, 0)).toBe(p);
});
