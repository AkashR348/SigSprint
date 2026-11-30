import { boxedWarnings, noBoxedWarning } from '@/content/boxedWarnings';
import { drugCards } from '@/content/drugCards';
import { sigCodes } from '@/content/sigCodes';

import { answered, answerSpeed, current, drawRound, neighbours, speedPoints, startSpeed, type Statement } from './speedRound';

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const rounds = Array.from({ length: 40 }, (_, i) => drawRound(seeded(i + 1)));
const all: Statement[] = rounds.flat();

test('a round states each fact once: names and class for every drug, boxed warnings for those checked, sig codes with a neighbour', () => {
  // 24 names, 24 classes, 23 boxed (furosemide left out), 15 sig codes (U left out).
  for (const round of rounds) {
    expect(round).toHaveLength(24 + 24 + 23 + 15);
    expect(new Set(round.map((s) => s.id.replace(/:(true|false)$/, ''))).size).toBe(round.length);
  }
});

test('every drug is in a group with at least one neighbour of another class, so a false statement is a near miss', () => {
  for (const card of drugCards) {
    const near = neighbours(card);
    expect(near.length).toBeGreaterThan(0);
    expect(near.some((c) => c.drugClass !== card.drugClass)).toBe(true);
  }
});

test('a true statement is the fact itself; a false one differs from it', () => {
  for (const s of all) {
    if (s.truth && s.kind !== 'boxed') expect(s.text).toBe(s.fact);
    if (!s.truth) expect(s.text).not.toBe(s.fact);
  }
});

test('a false brand statement names the generic of a same-class drug where there is one', () => {
  const crestor = all.filter((s) => s.kind === 'names' && !s.truth && s.text.startsWith('Crestor is'));
  expect(crestor.length).toBeGreaterThan(0);
  for (const s of crestor) expect(s.text).toBe('Crestor is atorvastatin.');
  for (const s of all.filter((x) => x.kind === 'names' && !x.truth)) {
    const card = drugCards.find((c) => s.text.startsWith(`${c.brand} is `));
    const named = s.text.slice(`${card?.brand} is `.length, -1);
    expect(card && neighbours(card).map((c) => c.generic)).toContain(named);
  }
});

test("a false class statement gives a neighbour's class, never the drug's own", () => {
  for (const s of all.filter((x) => x.kind === 'classes' && !x.truth)) {
    const card = drugCards.find((c) => s.id === `classes:${c.id}:false`);
    expect(card).toBeDefined();
    expect(s.text).not.toContain(card?.drugClass);
    expect(neighbours(card!).some((c) => s.text.endsWith(`class is ${c.drugClass}.`))).toBe(true);
  }
});

test('a boxed warning statement is true only for a drug with a warning card, false only for one checked and found to have none', () => {
  const boxed = rounds[0].filter((s) => s.kind === 'boxed');
  for (const s of boxed) {
    const id = s.id.replace(/^boxed:/, '');
    if (s.truth) {
      const warning = boxedWarnings.find((w) => w.id === id.replace(/^drug-/, 'boxed-'));
      expect(s.fact).toContain(warning?.heading);
    } else {
      expect(noBoxedWarning).toContain(id);
    }
  }
  expect(boxed.some((s) => s.id === 'boxed:drug-furosemide')).toBe(false);
});

test('a false sig code statement gives the meaning of a code in the same group', () => {
  for (const s of all.filter((x) => x.kind === 'sig' && !x.truth)) {
    const sig = sigCodes.find((c) => s.id === `sig:${c.id}:false`);
    const other = sigCodes.find((c) => c !== sig && s.text === `${sig?.code} means ${c.meaning}.`);
    expect(other?.group).toBe(sig?.group);
  }
});

test('every statement cites the source its fact was read in', () => {
  for (const s of all) {
    const host = new URL(s.source.url).hostname;
    if (s.kind === 'sig') expect(['medlineplus.gov', 'online.ecri.org']).toContain(host);
    else expect(host).toBe('dailymed.nlm.nih.gov');
  }
});

test('over many rounds both true and false statements come up for every kind', () => {
  for (const kind of ['names', 'classes', 'boxed', 'sig'] as const) {
    const of = all.filter((s) => s.kind === kind);
    expect(of.some((s) => s.truth)).toBe(true);
    expect(of.some((s) => !s.truth)).toBe(true);
  }
});

const t = (id: string, truth: boolean): Statement => ({
  id,
  kind: 'sig',
  text: id,
  truth,
  fact: `fact ${id}`,
  source: { title: 'x', url: 'https://medlineplus.gov/appendixb.html' },
});

test('answers move through the round, keeping the streak and the longest streak', () => {
  let run = startSpeed([t('a', true), t('b', false), t('c', true), t('d', true)]);
  expect(current(run)?.id).toBe('a');
  let r = answerSpeed(run, true);
  expect(r.right).toBe(true);
  r = answerSpeed(r.run, false);
  expect(r.run.streak).toBe(2);
  r = answerSpeed(r.run, false);
  expect(r.right).toBe(false);
  expect(r.run.streak).toBe(0);
  r = answerSpeed(r.run, true);
  run = r.run;
  expect(run.best).toBe(2);
  expect(current(run)).toBeNull();
  expect(answerSpeed(run, true).run).toBe(run);
  expect(answered(run).map((a) => a.right)).toEqual([true, true, false, true]);
});

test('right adds 10 and wrong takes 5', () => {
  expect(speedPoints(true)).toBe(10);
  expect(speedPoints(false)).toBe(-5);
});
