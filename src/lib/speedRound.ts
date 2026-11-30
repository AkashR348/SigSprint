import { boxedWarnings, noBoxedWarning } from '@/content/boxedWarnings';
import { drugCards, type DrugCard } from '@/content/drugCards';
import type { Source } from '@/content/questions';
import { sigCodes } from '@/content/sigCodes';

import { capital, classFact } from './matchGame';
import { shuffled, XP_PER_CORRECT, XP_PER_WRONG } from './practice';

export const ROUND_SECONDS = 60;
// How long a correction stays up after a wrong answer, with the clock stopped.
export const CORRECTION_MS = 2000;

export type StatementKind = 'names' | 'classes' | 'boxed' | 'sig';
export const kindName: Record<StatementKind, string> = {
  names: 'Brand and generic',
  classes: 'Drug class',
  boxed: 'Boxed warning',
  sig: 'Sig code',
};

// `fact` is the true sentence, shown after a wrong answer and in the results.
export type Statement = { id: string; kind: StatementKind; text: string; truth: boolean; fact: string; source: Source };

// Drugs a student is likely to mix up, so a false statement swaps in a near neighbour.
const drugGroups: Record<string, readonly string[]> = {
  heart: ['lisinopril', 'losartan', 'amlodipine', 'metoprolol succinate', 'furosemide', 'atorvastatin', 'rosuvastatin', 'clopidogrel', 'apixaban', 'tamsulosin'],
  hormones: ['metformin', 'sitagliptin', 'insulin glargine', 'levothyroxine'],
  mind: ['sertraline', 'escitalopram', 'alprazolam', 'zolpidem'],
  other: ['omeprazole', 'pantoprazole', 'azithromycin', 'montelukast', 'albuterol', 'celecoxib'],
};

/** The other drugs in a drug's group. Empty if it is in none, which a test rules out. */
export function neighbours(card: DrugCard): DrugCard[] {
  const group = Object.values(drugGroups).find((g) => g.includes(card.generic)) ?? [];
  return drugCards.filter((c) => c !== card && group.includes(c.generic));
}

const pickOne = <T,>(items: readonly T[], random: () => number): T | undefined => items[Math.floor(random() * items.length)];

function nameStatement(card: DrugCard, truth: boolean, random: () => number): Statement | null {
  const fact = `${card.brand} is ${card.generic}.`;
  const base = { id: `names:${card.id}:${truth}`, kind: 'names' as const, truth, fact, source: card.source };
  if (truth) return { ...base, text: fact };
  // Another drug of the same class is the closest miss, so it goes first.
  const near = neighbours(card);
  const sameClass = near.filter((c) => c.drugClass === card.drugClass);
  const other = pickOne(sameClass.length > 0 ? sameClass : near, random);
  return other ? { ...base, text: `${card.brand} is ${other.generic}.` } : null;
}

function classStatement(card: DrugCard, truth: boolean, random: () => number): Statement | null {
  const fact = classFact(card.generic, card.drugClass);
  const base = { id: `classes:${card.id}:${truth}`, kind: 'classes' as const, truth, fact, source: card.source };
  if (truth) return { ...base, text: fact };
  const other = pickOne(neighbours(card).filter((c) => c.drugClass !== card.drugClass), random);
  return other ? { ...base, text: classFact(card.generic, other.drugClass) } : null;
}

// Only drugs whose label was read for one: the 12 with a boxed warning and those checked and found to have none.
// Furosemide is left out, because its warning is not coded as boxed.
function boxedStatement(card: DrugCard): Statement | null {
  const warning = boxedWarnings.find((w) => w.id === card.id.replace(/^drug-/, 'boxed-'));
  const text = `${capital(card.generic)}'s label has a boxed warning.`;
  const base = { id: `boxed:${card.id}`, kind: 'boxed' as const, text, source: card.source };
  if (warning && warning.note === undefined) return { ...base, truth: true, fact: `${capital(card.generic)}'s label has a boxed warning: ${warning.heading}.` };
  if (noBoxedWarning.includes(card.id)) return { ...base, truth: false, fact: `${capital(card.generic)}'s label has no boxed warning.` };
  return null;
}

function sigStatement(index: number, truth: boolean, random: () => number): Statement | null {
  const sig = sigCodes[index];
  if (sig.group === null) return null;
  const fact = `${sig.code} means ${sig.meaning}.`;
  const base = { id: `sig:${sig.id}:${truth}`, kind: 'sig' as const, truth, fact, source: sig.source };
  if (truth) return { ...base, text: fact };
  const other = pickOne(sigCodes.filter((s) => s !== sig && s.group === sig.group), random);
  return other ? { ...base, text: `${sig.code} means ${other.meaning}.` } : null;
}

/** One round's statements in a new order, each fact once, true or false at random. */
export function drawRound(random: () => number = Math.random): Statement[] {
  const coin = () => random() < 0.5;
  const made: (Statement | null)[] = [
    ...drugCards.map((c) => nameStatement(c, coin(), random)),
    ...drugCards.map((c) => classStatement(c, coin(), random)),
    ...drugCards.map(boxedStatement),
    ...sigCodes.map((_, i) => sigStatement(i, coin(), random)),
  ];
  return shuffled(made.filter((s): s is Statement => s !== null), random);
}

// `said` is each answer given, in order. `best` is the longest run of right answers.
export type SpeedRun = { statements: readonly Statement[]; said: boolean[]; streak: number; best: number };

export function startSpeed(statements: readonly Statement[]): SpeedRun {
  return { statements, said: [], streak: 0, best: 0 };
}

export function current(run: SpeedRun): Statement | null {
  return run.statements[run.said.length] ?? null;
}

/** Answers the statement on show. */
export function answerSpeed(run: SpeedRun, said: boolean): { run: SpeedRun; right: boolean } {
  const statement = current(run);
  if (statement === null) return { run, right: false };
  const right = statement.truth === said;
  const streak = right ? run.streak + 1 : 0;
  return { run: { ...run, said: [...run.said, said], streak, best: Math.max(run.best, streak) }, right };
}

export function speedPoints(right: boolean): number {
  return right ? XP_PER_CORRECT : -XP_PER_WRONG;
}

/** The statements answered, each with whether it was right. */
export function answered(run: SpeedRun): { statement: Statement; said: boolean; right: boolean }[] {
  return run.said.map((said, i) => ({ statement: run.statements[i], said, right: run.statements[i].truth === said }));
}
