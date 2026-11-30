import { drugCards } from '@/content/drugCards';
import { sigCodes } from '@/content/sigCodes';

import { deckPairs, drawPairs, isCleared, missedPair, startBoard, tapPoints, tapTile, toMatchDeck, toPairCount, type Board } from './matchGame';

// A steady sequence, so a draw can be checked; any order is a fair test of the rules.
function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

test('each deck deals one pair per drug card or sig code, citing where the pair was read', () => {
  expect(deckPairs('names')).toHaveLength(drugCards.length);
  expect(deckPairs('classes')).toHaveLength(drugCards.length);
  expect(deckPairs('sig')).toHaveLength(sigCodes.length);
  const lipitor = deckPairs('names').find((p) => p.a === 'Lipitor');
  expect(lipitor).toMatchObject({ b: 'atorvastatin', fact: 'Lipitor is atorvastatin.' });
  expect(lipitor?.source).toEqual(drugCards.find((c) => c.brand === 'Lipitor')?.source);
  expect(deckPairs('classes').find((p) => p.a === 'lisinopril')?.fact).toBe("Lisinopril's class is ACE inhibitor.");
  expect(deckPairs('sig').find((p) => p.a === 'OS')?.fact).toBe('OS means left eye.');
});

test.each([4, 6, 8] as const)('a board of %i pairs never holds two pairs alike, so every tile has one match', (count) => {
  for (let seed = 1; seed <= 40; seed++) {
    for (const deck of ['names', 'classes', 'sig'] as const) {
      const pairs = drawPairs(deck, count, seeded(seed));
      expect(pairs).toHaveLength(count);
      expect(new Set(pairs.map((p) => p.key)).size).toBe(count);
      const labels = pairs.flatMap((p) => [p.a, p.b]);
      expect(new Set(labels).size).toBe(labels.length);
    }
  }
});

test('a drug-and-class board never puts two statins on the board together', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const classes = drawPairs('classes', 8, seeded(seed)).map((p) => p.b);
    expect(classes.filter((c) => c.startsWith('Statin'))).not.toHaveLength(2);
  }
});

test('OD and QD never share a sig board, because ISMP also reads OD as once daily', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const codes = drawPairs('sig', 8, seeded(seed)).map((p) => p.a);
    expect(codes.includes('OD') && codes.includes('QD')).toBe(false);
  }
});

test("a pair for an ISMP code carries ISMP's advice, and a MedlinePlus code carries none", () => {
  const sig = deckPairs('sig');
  expect(sig.find((p) => p.a === 'U')?.note).toBe('ISMP: "Use unit(s)".');
  expect(sig.find((p) => p.a === 'OS')?.note).toBe('ISMP: "Use right eye, left eye, or each eye".');
  expect(sig.find((p) => p.a === 'BID')?.note).toBeUndefined();
});

function board(): Board {
  return startBoard(deckPairs('names').filter((p) => ['Lipitor', 'Zoloft'].includes(p.a)), seeded(3));
}
const tile = (b: Board, label: string) => b.tiles.find((t) => t.label === label)?.id ?? '';

test('a board deals both tiles of each pair, in a shuffled order', () => {
  const b = board();
  expect(b.tiles.map((t) => t.label).sort()).toEqual(['Lipitor', 'Zoloft', 'atorvastatin', 'sertraline']);
  expect(b.found).toEqual([]);
});

test('two tiles of one pair are a match; tapping a picked tile again puts it down', () => {
  let b = board();
  let r = tapTile(b, tile(b, 'Lipitor'));
  expect(r.tap).toBe('pick');
  r = tapTile(r.board, tile(b, 'Lipitor'));
  expect(r.tap).toBe('drop');
  expect(r.board.picked).toBeNull();
  r = tapTile(r.board, tile(b, 'atorvastatin'));
  r = tapTile(r.board, tile(b, 'Lipitor'));
  expect(r.tap).toBe('match');
  expect(r.board.found).toEqual([deckPairs('names').find((p) => p.a === 'Lipitor')?.id]);
  b = r.board;
  // A found tile does nothing.
  expect(tapTile(b, tile(b, 'Lipitor')).tap).toBe('none');
});

test('two tiles of different pairs are a miss, named by the pair of the first tile', () => {
  const b = board();
  let r = tapTile(b, tile(b, 'Zoloft'));
  r = tapTile(r.board, tile(b, 'atorvastatin'));
  expect(r.tap).toBe('miss');
  expect(r.board.misses).toBe(1);
  expect(missedPair(r.board)?.fact).toBe('Zoloft is sertraline.');
  // The next tap clears the miss.
  r = tapTile(r.board, tile(b, 'Zoloft'));
  expect(r.board.missed).toBeNull();
  expect(missedPair(r.board)).toBeNull();
});

test('the board is cleared once every pair is found, and then takes no taps', () => {
  let b = board();
  for (const [x, y] of [
    ['Lipitor', 'atorvastatin'],
    ['sertraline', 'Zoloft'],
  ]) {
    b = tapTile(b, tile(b, x)).board;
    b = tapTile(b, tile(b, y)).board;
  }
  expect(isCleared(b)).toBe(true);
  expect(tapTile(b, tile(b, 'Lipitor')).tap).toBe('none');
});

test('a match adds 10 and a miss takes 5, as in practice; other taps score nothing', () => {
  expect(tapPoints('match')).toBe(10);
  expect(tapPoints('miss')).toBe(-5);
  expect(tapPoints('pick')).toBe(0);
  expect(tapPoints('drop')).toBe(0);
});

test('the route values are read strictly', () => {
  expect(toMatchDeck('sig')).toBe('sig');
  expect(toMatchDeck('drugs')).toBeNull();
  expect(toPairCount('8')).toBe(8);
  expect(toPairCount('5')).toBeNull();
  expect(toPairCount(undefined)).toBeNull();
});
