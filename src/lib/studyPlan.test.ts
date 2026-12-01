import { domains } from '@/content/domains';

import { addDays } from './days';
import type { StudyPlan } from './planSave';
import { freshProgress } from './progress';
import { rateCard } from './review';
import { comingDays, daysLeft, endPlan, examDayAllowed, fixedOn, goalFor, milestones, savePlan, topicAt, topicPractice, topicsDone } from './studyPlan';

const START = '2026-11-30';
const plan: StudyPlan = { start: START, minutes: 20, exam: '2027-01-11' };

test('the minutes chosen are the daily goal', () => {
  expect(goalFor(20)).toBe(20);
  expect(goalFor(45)).toBe(45);
});

test('the rotation holds each topic in its exam share, and never repeats a topic three days running', () => {
  const run = Array.from({ length: 80 }, (_, i) => topicAt(i));
  for (const d of domains) {
    // 80 days is the exam's 80 scored questions: 28, 15, 19 and 18.
    expect(run.filter((id) => id === d.id)).toHaveLength((d.weight * 80) / 100);
  }
  for (let i = 2; i < run.length; i++) expect(run[i] === run[i - 1] && run[i] === run[i - 2]).toBe(false);
  // Any week on its own stays close to the shares: the largest topic takes two or three days of seven.
  for (let i = 0; i + 7 <= run.length; i++) {
    const meds = run.slice(i, i + 7).filter((id) => id === 'medications').length;
    expect(meds === 2 || meds === 3).toBe(true);
  }
});

test('a 42-day plan fixes the half mock halfway, the full mock a week before, and review the day before', () => {
  expect(milestones(plan)).toEqual({ halfMock: '2026-12-21', fullMock: '2027-01-04', review: '2027-01-10', exam: '2027-01-11' });
  expect(fixedOn(plan, '2026-12-21')).toEqual({ kind: 'halfMock' });
  expect(fixedOn(plan, '2027-01-11')).toEqual({ kind: 'exam' });
  expect(fixedOn(plan, '2026-12-22')).toBeNull();
});

test('a short plan goes without the mock exams it has no room for', () => {
  expect(milestones({ ...plan, exam: addDays(START, 20) }).halfMock).toBeUndefined();
  expect(milestones({ ...plan, exam: addDays(START, 20) }).fullMock).toBe(addDays(START, 13));
  expect(milestones({ ...plan, exam: addDays(START, 7) })).toEqual({ review: addDays(START, 6), exam: addDays(START, 7) });
  expect(milestones({ start: START, minutes: 20 })).toEqual({});
});

test('a missed day keeps its topic for the next day studied, and a studied day moves on', () => {
  expect(comingDays(plan, {}, START, 1)[0].plan).toEqual({ kind: 'topic', topic: topicAt(0) });
  // Nothing answered on the first two days: day three still starts the rotation.
  expect(comingDays(plan, {}, addDays(START, 2), 1)[0].plan).toEqual({ kind: 'topic', topic: topicAt(0) });
  const days = { [START]: 20, [addDays(START, 2)]: 5 };
  expect(topicsDone(plan, days, addDays(START, 3))).toBe(2);
  expect(comingDays(plan, days, addDays(START, 3), 1)[0].plan).toEqual({ kind: 'topic', topic: topicAt(2) });
});

test('a day with only a flashcard rated counts as studied, as it does for the streak', () => {
  const rated = rateCard(freshProgress(), START, 'card-1', 'good');
  expect(rated?.days).toEqual({ [START]: 1 });
  expect(topicsDone(plan, rated?.days ?? {}, addDays(START, 1))).toBe(1);
});

test("answers given today do not change today's topic", () => {
  expect(topicsDone(plan, { [START]: 12 }, START)).toBe(0);
});

test('answers from before the plan began, and on fixed days, do not move the rotation', () => {
  const days = { '2026-11-01': 30, '2026-12-21': 45, [START]: 20 };
  expect(topicsDone(plan, days, '2026-12-22')).toBe(1);
});

test('the days ahead stop at the exam, keep fixed days on their dates, and are empty once it has passed', () => {
  const last = comingDays(plan, {}, '2027-01-08', 7);
  expect(last.map((d) => d.plan.kind)).toEqual(['topic', 'topic', 'review', 'exam']);
  expect(last[1].plan).toEqual({ kind: 'topic', topic: topicAt(1) });
  expect(comingDays(plan, {}, '2027-01-12', 7)).toEqual([]);
  expect(comingDays({ start: START, minutes: 20 }, {}, '2028-06-01', 7)).toHaveLength(7);
});

test('days left is null without a date, never zero', () => {
  expect(daysLeft(plan, START)).toBe(42);
  expect(daysLeft(plan, '2027-01-12')).toBe(-1);
  expect(daysLeft({ start: START, minutes: 20 }, START)).toBeNull();
});

test('an exam day must be after today and within two years', () => {
  expect(examDayAllowed(addDays(START, 1), START)).toBe(true);
  expect(examDayAllowed(START, START)).toBe(false);
  expect(examDayAllowed(addDays(START, 731), START)).toBe(false);
  expect(examDayAllowed('2027-02-30', START)).toBe(false);
});

test('saving a plan sets the daily goal from its minutes and starts it today', () => {
  const saved = savePlan(freshProgress(), { minutes: 30, exam: '2027-01-11', remind: 420 }, START);
  expect(saved).toEqual({ ...freshProgress(), dailyGoal: 30, plan: { start: START, minutes: 30, exam: '2027-01-11', remind: 420 } });
});

test('editing the minutes or the reminder keeps the day the plan began; a new exam date restarts it', () => {
  const first = savePlan(freshProgress(), { minutes: 20, exam: '2027-01-11' }, START);
  const later = addDays(START, 10);
  const edited = first && savePlan(first, { minutes: 45, exam: '2027-01-11', remind: 600 }, later);
  expect(edited?.plan).toEqual({ start: START, minutes: 45, exam: '2027-01-11', remind: 600 });
  expect(edited?.dailyGoal).toBe(45);
  const moved = first && savePlan(first, { minutes: 20, exam: '2027-02-01' }, later);
  expect(moved?.plan?.start).toBe(later);
});

test('on exam day the minutes and the reminder can still be edited without losing the date', () => {
  const first = savePlan(freshProgress(), { minutes: 20, exam: '2027-01-11' }, START);
  const edited = first && savePlan(first, { minutes: 30, exam: '2027-01-11', remind: 420 }, '2027-01-11');
  expect(edited?.plan).toEqual({ start: START, minutes: 30, exam: '2027-01-11', remind: 420 });
  // Once the date has passed it cannot be kept.
  expect(first && savePlan(first, { minutes: 30, exam: '2027-01-11' }, '2027-01-12')).toBeNull();
});

test('a plan with an exam date that is not allowed is refused', () => {
  expect(savePlan(freshProgress(), { minutes: 20, exam: START }, START)).toBeNull();
});

test('ending a plan removes it and leaves the goal, points and days alone', () => {
  const saved = savePlan({ ...freshProgress(), xp: 50, days: { [START]: 3 } }, { minutes: 30 }, START);
  expect(saved && endPlan(saved)).toEqual({ ...freshProgress(), xp: 50, days: { [START]: 3 }, dailyGoal: 30 });
});

test("a topic day's practice test is the longest the test offers within the questions left today", () => {
  expect(topicPractice('federal', 8, 20)).toEqual({ domains: ['federal'], count: 10, timed: false, showAnswers: 'each' });
  expect(topicPractice('federal', 0, 30).count).toBe(25);
  expect(topicPractice('federal', 0, 60).count).toBe(50);
  expect(topicPractice('federal', 18, 20).count).toBe(5);
  // With the goal met, a full day's worth again.
  expect(topicPractice('federal', 25, 20).count).toBe(20);
});
