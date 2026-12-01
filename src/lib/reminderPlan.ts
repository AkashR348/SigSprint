import { addDays, dayKey, dayStart } from './days';
import { reminderText } from './planText';
import { answeredOn, type Progress } from './progress';
import { daysLeft, fixedOn, topicAt, topicsDone, type DayPlan } from './studyPlan';

// One reminder per day is set this many days ahead, and set again each time the app opens.
export const REMINDER_DAYS = 14;

// `id` names the day, so a day's reminder can be replaced. `at` is when it shows, in ms.
export type Reminder = { id: string; at: number; title: string; body: string };

export const reminderId = (day: string) => `study-${day}`;

/**
 * The reminders that should be waiting on the phone as of `now`: none without a plan with a reminder
 * time, none for today once the goal is met or the time has gone, and none on or after exam day.
 */
export function plannedReminders(progress: Progress, now: Date): Reminder[] {
  const plan = progress.plan;
  if (plan === undefined || plan.remind === undefined) return [];
  const today = dayKey(now);
  const answered = answeredOn(progress.days, today);
  const goal = progress.dailyGoal;
  const todayTopic: DayPlan = { kind: 'topic', topic: topicAt(topicsDone(plan, progress.days, today)) };
  // The app can't know of study between now and a later reminder, so every later topic day
  // names the next topic not yet studied as things stand.
  const laterTopic: DayPlan = { kind: 'topic', topic: topicAt(topicsDone(plan, progress.days, addDays(today, 1))) };
  const out: Reminder[] = [];
  for (let i = 0; i < REMINDER_DAYS; i++) {
    const day = addDays(today, i);
    if (plan.exam !== undefined && day >= plan.exam) break;
    const at = dayStart(day);
    at.setHours(Math.floor(plan.remind / 60), plan.remind % 60, 0, 0);
    if (at.getTime() <= now.getTime()) continue;
    const left = i === 0 ? goal - answered : goal;
    if (left <= 0) continue;
    const planned = fixedOn(plan, day) ?? (i === 0 ? todayTopic : laterTopic);
    out.push({ id: reminderId(day), at: at.getTime(), ...reminderText(planned, left, goal, daysLeft(plan, day)) });
  }
  return out;
}
