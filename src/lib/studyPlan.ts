import { domains, type DomainId } from '@/content/domains';

import { addDays, daysBetween, isDayKey } from './days';
import { MAX_PLAN_DAYS, PLAN_MINUTES, type PlanMinutes, type StudyPlan } from './planSave';
import { QUESTION_COUNTS, type TestConfig } from './practice';
import type { Progress } from './progress';

// What a day of the plan asks for. A topic day is practice on one exam domain.
export type DayPlan =
  | { kind: 'topic'; topic: DomainId }
  | { kind: 'halfMock' }
  | { kind: 'fullMock' }
  | { kind: 'review' }
  | { kind: 'exam' };

// About one question a minute, so the minutes chosen are the daily goal.
export const QUESTIONS_PER_MINUTE = 1;

export function goalFor(minutes: PlanMinutes): number {
  return minutes * QUESTIONS_PER_MINUTE;
}

// The full mock exam falls this many days before the exam, and a plan this long also gets a half one halfway.
export const FULL_MOCK_DAYS_BEFORE = 7;
export const HALF_MOCK_MIN_DAYS = 21;

export type Milestones = { halfMock?: string; fullMock?: string; review?: string; exam?: string };

/** The fixed days of a plan with an exam date. One too short for a milestone goes without it. */
export function milestones(plan: StudyPlan): Milestones {
  if (plan.exam === undefined) return {};
  const length = daysBetween(plan.start, plan.exam);
  const out: Milestones = { exam: plan.exam, review: addDays(plan.exam, -1) };
  if (length > FULL_MOCK_DAYS_BEFORE) out.fullMock = addDays(plan.exam, -FULL_MOCK_DAYS_BEFORE);
  if (length >= HALF_MOCK_MIN_DAYS) out.halfMock = addDays(plan.start, Math.floor(length / 2));
  return out;
}

/** The fixed thing planned for `day`, or null on a topic day. */
export function fixedOn(plan: StudyPlan, day: string): DayPlan | null {
  const m = milestones(plan);
  if (day === m.exam) return { kind: 'exam' };
  if (day === m.review) return { kind: 'review' };
  if (day === m.fullMock) return { kind: 'fullMock' };
  if (day === m.halfMock) return { kind: 'halfMock' };
  return null;
}

const sequence: DomainId[] = [];
const credit = new Map<DomainId, number>(domains.map((d) => [d.id, 0]));
const WEIGHT_SUM = domains.reduce((sum, d) => sum + d.weight, 0);

/**
 * The topic at a place in the endless rotation. Each step every topic gains its exam weight and the
 * one furthest ahead is taken, so any run of days holds the topics in close to the exam's shares.
 */
export function topicAt(position: number): DomainId {
  const at = Math.max(0, Math.floor(position));
  while (sequence.length <= at) {
    let pick = domains[0];
    for (const d of domains) {
      credit.set(d.id, (credit.get(d.id) ?? 0) + d.weight);
      if ((credit.get(d.id) ?? 0) > (credit.get(pick.id) ?? 0)) pick = d;
    }
    credit.set(pick.id, (credit.get(pick.id) ?? 0) - WEIGHT_SUM);
    sequence.push(pick.id);
  }
  return sequence[at];
}

/**
 * How far through the rotation the plan is: the topic days studied since it began, before `today`.
 * A missed day does not count, so its topic is today's instead of being skipped.
 */
export function topicsDone(plan: StudyPlan, days: Record<string, number>, today: string): number {
  let done = 0;
  for (const [day, count] of Object.entries(days)) {
    if (count > 0 && day >= plan.start && day < today && fixedOn(plan, day) === null) done += 1;
  }
  return done;
}

export type PlannedDay = { day: string; plan: DayPlan };

/**
 * Today and the days after it, up to `count` and never past the exam. Later days assume each day
 * before them is studied. Empty once the exam date has passed.
 */
export function comingDays(plan: StudyPlan, days: Record<string, number>, today: string, count: number): PlannedDay[] {
  const out: PlannedDay[] = [];
  let position = topicsDone(plan, days, today);
  for (let i = 0; i < count; i++) {
    const day = addDays(today, i);
    if (plan.exam !== undefined && day > plan.exam) break;
    const fixed = fixedOn(plan, day);
    out.push({ day, plan: fixed ?? { kind: 'topic', topic: topicAt(position) } });
    if (fixed === null) position += 1;
  }
  return out;
}

/** Days until the exam: 0 on the day, negative after it, null when no date is set. */
export function daysLeft(plan: StudyPlan, today: string): number | null {
  return plan.exam === undefined ? null : daysBetween(today, plan.exam);
}

export type PlanChoice = { minutes: PlanMinutes; exam?: string; remind?: number };

/** True for an exam day the setup screen may offer: after today and within the furthest a plan reaches. */
export function examDayAllowed(exam: string, today: string): boolean {
  if (!isDayKey(exam)) return false;
  const away = daysBetween(today, exam);
  return away >= 1 && away <= MAX_PLAN_DAYS;
}

/**
 * Progress with the plan saved and the daily goal set from its minutes, or null if the choice is unsound.
 * A plan keeps the day it began unless its exam date changes, so an edit to the minutes or the reminder
 * does not restart it.
 */
export function savePlan(progress: Progress, choice: PlanChoice, today: string): Progress | null {
  if (!isDayKey(today) || !PLAN_MINUTES.includes(choice.minutes)) return null;
  const old = progress.plan;
  // The exam date already saved can be kept on exam day itself; a new one must be after today.
  const kept = choice.exam !== undefined && choice.exam === old?.exam && choice.exam >= today;
  if (choice.exam !== undefined && !kept && !examDayAllowed(choice.exam, today)) return null;
  const plan: StudyPlan = { start: old !== undefined && old.exam === choice.exam ? old.start : today, minutes: choice.minutes };
  if (choice.exam !== undefined) plan.exam = choice.exam;
  if (choice.remind !== undefined) plan.remind = choice.remind;
  return { ...progress, dailyGoal: goalFor(choice.minutes), plan };
}

/** Progress with the plan removed. The daily goal stays as the plan left it. */
export function endPlan(progress: Progress): Progress {
  const next = { ...progress };
  delete next.plan;
  return next;
}

/** The practice test a topic day starts: the longest the test offers within the questions still to answer today. */
export function topicPractice(topic: DomainId, answered: number, goal: number): TestConfig {
  const want = answered < goal ? goal - answered : goal;
  // Fewer left than the shortest test still gets the shortest.
  const count = [...QUESTION_COUNTS].reverse().find((n) => n <= want) ?? QUESTION_COUNTS[0];
  return { domains: [topic], count, timed: false, showAnswers: 'each' };
}
