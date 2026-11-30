import { boxedWarnings, noBoxedWarning } from '@/content/boxedWarnings';
import { drugCards } from '@/content/drugCards';
import { sigCodes } from '@/content/sigCodes';

import { answered, answerSpeed, current, drawRound, drugGroups, neighbours, speedPoints, startSpeed, type Statement } from './speedRound';

function seeded(seed: number): () => number {
  // Spread the seeds out, so low seeds don't all start with the same few draws.
  let s = (seed * 2654435761) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const rounds = Array.from({ length: 40 }, (_, i) => drawRound(seeded(i + 1)));
const all: Statement[] = rounds.flat();

test('a round states each fact once, and only facts that have a near neighbour to be confused with', () => {
  // 21 names and 17 classes (drugs with a neighbour), 23 boxed (furosemide left out), 15 sig codes (U left out).
  for (const round of rounds) {
    expect(round).toHaveLength(21 + 17 + 23 + 15);
    expect(new Set(round.map((s) => s.id.replace(/:(true|false)$/, ''))).size).toBe(round.length);
  }
});

test('the groups name only drugs in the deck, and each holds drugs treated for the same thing or named alike', () => {
  const generics = drugCards.map((c) => c.generic);
  expect(drugGroups.flat().filter((g) => !generics.includes(g))).toEqual([]);
  expect(drugGroups.every((g) => g.length >= 2)).toBe(true);
  // Reviewed pairings: a change here is a content change and needs the same care as a question.
  expect(drugGroups).toEqual([
    ['lisinopril', 'losartan', 'amlodipine', 'metoprolol succinate', 'furosemide'],
    ['metoprolol succinate', 'tamsulosin'],
    ['atorvastatin', 'rosuvastatin'],
    ['clopidogrel', 'apixaban'],
    ['metformin', 'sitagliptin', 'insulin glargine'],
    ['omeprazole', 'pantoprazole'],
    ['sertraline', 'escitalopram', 'alprazolam', 'zolpidem'],
    ['montelukast', 'albuterol'],
  ]);
});

test('a drug with no near neighbour is never stated, true or false, so nothing is only ever true', () => {
  for (const generic of ['levothyroxine', 'azithromycin', 'celecoxib']) {
    const card = drugCards.find((c) => c.generic === generic)!;
    expect(neighbours(card)).toEqual([]);
    expect(all.some((s) => s.id.startsWith(`names:${card.id}:`) || s.id.startsWith(`classes:${card.id}:`))).toBe(false);
  }
  // Two statins share a class, so neither has a false class to offer.
  expect(all.some((s) => s.id.startsWith('classes:drug-atorvastatin:'))).toBe(false);
  for (const kind of ['names', 'classes'] as const) {
    const ids = new Set(all.filter((s) => s.kind === kind).map((s) => s.id.replace(/:(true|false)$/, '')));
    for (const id of ids) {
      expect(all.some((s) => s.id === `${id}:true`)).toBe(true);
      expect(all.some((s) => s.id === `${id}:false`)).toBe(true);
    }
  }
});

test('a statement about an ISMP code carries ISMP\'s own advice for the results', () => {
  expect(all.find((s) => s.id.startsWith('sig:sig-qd:'))?.note).toBe('ISMP: "Use daily".');
  expect(all.find((s) => s.id.startsWith('sig:sig-qhs:'))?.note).toBe('ISMP: "Use QHS or qhs for bedtime".');
  expect(all.find((s) => s.id.startsWith('sig:sig-prn:'))?.note).toBeUndefined();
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
