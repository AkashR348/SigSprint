import { daysBetween, isDayKey } from './days';

export const PLAN_MINUTES = [10, 15, 20, 30, 45, 60] as const;
export type PlanMinutes = (typeof PLAN_MINUTES)[number];

// How far ahead an exam date may be set.
export const MAX_PLAN_DAYS = 730;

// `start` is the day the plan began and `exam` the exam day, absent while no date is set.
// `remind` is the reminder's time in minutes after local midnight, absent when the reminder is off.
export type StudyPlan = { start: string; minutes: PlanMinutes; exam?: string; remind?: number };

/** A stored plan if every field is sound, else null. */
export function parsePlan(value: unknown): StudyPlan | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (Object.keys(v).some((k) => k !== 'start' && k !== 'minutes' && k !== 'exam' && k !== 'remind')) return null;
  if (typeof v.start !== 'string' || !isDayKey(v.start)) return null;
  const minutes = PLAN_MINUTES.find((m) => m === v.minutes);
  if (minutes === undefined) return null;
  const plan: StudyPlan = { start: v.start, minutes };
  if (v.exam !== undefined) {
    if (typeof v.exam !== 'string' || !isDayKey(v.exam)) return null;
    const length = daysBetween(v.start, v.exam);
    // An exam is always after the day its plan began.
    if (length < 1 || length > MAX_PLAN_DAYS) return null;
    plan.exam = v.exam;
  }
  if (v.remind !== undefined) {
    if (typeof v.remind !== 'number' || !Number.isInteger(v.remind) || v.remind < 0 || v.remind >= 24 * 60) return null;
    plan.remind = v.remind;
  }
  return plan;
}
