import { domainName, mockExam } from '@/content/domains';

import { dayStart } from './days';
import type { StudyPlan } from './planSave';
import { QUESTIONS_PER_MINUTE, type DayPlan } from './studyPlan';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Mon, Jan 11, 2027" */
export function dateText(day: string): string {
  const d = dayStart(day);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** "Mon, Jan 11" */
export function shortDateText(day: string): string {
  const d = dayStart(day);
  return `${WEEKDAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
}

/** The date as a screen reader should say it: "Monday, January 11, 2027". */
export function spokenDate(day: string): string {
  const d = dayStart(day);
  return `${WEEKDAYS_LONG[d.getDay()]}, ${MONTHS_LONG[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}

/** A day as a screen reader should say it where the year is plain: "Monday, January 11". */
export function spokenDay(day: string): string {
  const d = dayStart(day);
  return `${WEEKDAYS_LONG[d.getDay()]}, ${MONTHS_LONG[d.getMonth()]} ${d.getDate()}`;
}

export function weekdayText(day: string): string {
  return WEEKDAYS[dayStart(day).getDay()].toUpperCase();
}

export function dayNumber(day: string): number {
  return dayStart(day).getDate();
}

/** Minutes after midnight as "7:00 PM". */
export function timeText(minutes: number): string {
  const hour = Math.floor(minutes / 60);
  const minute = String(minutes % 60).padStart(2, '0');
  return `${hour % 12 === 0 ? 12 : hour % 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** "42 days from today", for an exam date on the setup screen. */
export function awayText(days: number): string {
  return days === 1 ? 'Tomorrow' : `${plural(days, 'day')} from today`;
}

/** "20 minutes is about 20 questions. That becomes your daily goal." */
export function minutesNote(minutes: number): string {
  return `${minutes} minutes is about ${plural(minutes * QUESTIONS_PER_MINUTE, 'question')}. That becomes your daily goal.`;
}

export function paceLine(plan: StudyPlan): string {
  return `${plan.minutes} minutes a day · about ${plural(plan.minutes * QUESTIONS_PER_MINUTE, 'question')}`;
}

/** `paceLine` without its dot, which a screen reader may say aloud. */
export function spokenPace(plan: StudyPlan): string {
  return `${plan.minutes} minutes a day, about ${plural(plan.minutes * QUESTIONS_PER_MINUTE, 'question')}`;
}

export function reminderLine(plan: StudyPlan): string {
  return plan.remind === undefined ? 'Reminder off' : `Reminder at ${timeText(plan.remind)}`;
}

const half = { questions: mockExam.questions / 2, minutes: mockExam.minutes / 2 };

/** A planned day's name. */
export function dayTitle(plan: DayPlan): string {
  switch (plan.kind) {
    case 'topic':
      return domainName(plan.topic);
    case 'halfMock':
      return 'Half mock exam';
    case 'fullMock':
      return 'Full mock exam';
    case 'review':
      return 'Light review';
    case 'exam':
      return 'Exam day';
  }
}

/** What a planned day involves, under its name. */
export function dayDetail(plan: DayPlan): string {
  switch (plan.kind) {
    case 'topic':
      return 'Practice questions on this topic';
    case 'halfMock':
      return `${half.questions} questions in ${half.minutes} minutes`;
    case 'fullMock':
      return `${mockExam.questions} questions in ${mockExam.minutes} minutes`;
    case 'review':
      return 'Flashcards only, the day before your exam';
    case 'exam':
      return 'Good luck. You have put in the work.';
  }
}

/** The button that starts a planned day, or null on exam day, when there is nothing to start. */
export function startLabel(plan: DayPlan): string | null {
  switch (plan.kind) {
    case 'topic':
      return `Practice ${domainName(plan.topic)}`;
    case 'halfMock':
    case 'fullMock':
      return 'Open the mock exam';
    case 'review':
      return 'Open flashcards';
    case 'exam':
      return null;
  }
}

/** Where a fixed day sits in the plan, for the list of what is coming up. */
export function milestoneNote(kind: 'halfMock' | 'fullMock' | 'review' | 'exam'): string | null {
  if (kind === 'halfMock') return 'halfway there';
  if (kind === 'fullMock') return 'one week before';
  if (kind === 'review') return 'flashcards only, the day before';
  return null;
}

/** "42 days left", "Exam tomorrow", "Exam day". Only for a date that has not passed. */
export function countdownText(left: number): string {
  if (left === 0) return 'Exam day';
  if (left === 1) return 'Exam tomorrow';
  return `${left} days left`;
}

/** Today's count against the goal, on the plan screen. */
export function todayLine(answered: number, goal: number): string {
  const left = Math.max(0, goal - answered);
  return left === 0 ? `${answered} done today · goal met` : `${answered} of ${goal} done today · ${left} left`;
}

/** The Home card's last line. */
export function cardDetail(answered: number, goal: number, plan: StudyPlan): string {
  const left = Math.max(0, goal - answered);
  return `${left === 0 ? 'Goal met' : `${plural(left, 'question')} left`} · ${plan.remind === undefined ? 'Reminder off' : `Reminder ${timeText(plan.remind)}`}`;
}

export const planInvite = { title: 'Set up your study plan', detail: 'Pick your exam date and minutes a day' };
export const planPast = { title: 'Your exam date has passed', detail: 'Set a new date or end the plan' };

export const planNote = 'Topics are shared out by their weight on the exam. Miss a day and the plan picks up where you left off.';
export const noDateNote = 'Add your exam date to get a countdown and mock exam days.';
export const reminderRule = "One reminder a day, and none once you've met your goal.";
export const needDate = "Pick a date, or tick the box if you don't have one yet.";
export const planSaveFailed = "Your plan couldn't be saved, and nothing was changed. You can try again.";
export const planEndFailed = "The plan couldn't be ended, and nothing was changed. You can try again.";
export const endPlanWarning = 'Ending the plan removes the exam date, the daily topics and the reminder. Your streak, points and daily goal stay.';
export const reminderBlocked = `Notifications are turned off for this app in your phone's settings, so the reminder can't be shown.`;
// True whether the phone was never asked or the first ask was turned down but can be made again.
export const reminderUnasked = "Notifications aren't allowed for this app yet, so the reminder can't be shown.";
export const reminderUnsupported = 'Reminders work in the phone app, not in a browser.';
export const reminderFailed = "The reminder couldn't be set just now. It will be tried again the next time you open the app.";

export type ReminderText = { title: string; body: string };

/**
 * What a day's reminder says. `left` is the questions still to answer and `goal` the day's goal;
 * `examIn` is the days from that day to the exam, null when no date is set.
 */
export function reminderText(plan: DayPlan, left: number, goal: number, examIn: number | null): ReminderText {
  switch (plan.kind) {
    case 'topic': {
      const name = domainName(plan.topic);
      if (left < goal) return { title: 'Almost there', body: `${plural(left, 'question')} left today. ${name} is up.` };
      const countdown = examIn === null ? '' : `, and ${plural(examIn, 'day')} to your exam`;
      return { title: 'Time to sprint', body: `Today is ${name}. ${plural(left, 'question')} to go${countdown}.` };
    }
    case 'halfMock':
      return { title: 'Mock exam day', body: `Your half mock exam is planned for today: ${half.questions} questions in ${half.minutes} minutes.` };
    case 'fullMock':
      return { title: 'Mock exam day', body: `Your full mock exam is planned for today: ${mockExam.questions} questions in ${mockExam.minutes} minutes.` };
    case 'review':
      return { title: 'Exam tomorrow', body: 'A light flashcard review today, then rest. You have put in the work.' };
    case 'exam':
      return { title: 'Exam day', body: 'Good luck today.' };
  }
}
