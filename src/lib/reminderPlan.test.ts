import { domainName } from '@/content/domains';

import { addDays } from './days';
import { freshProgress, type Progress } from './progress';
import { plannedReminders, REMINDER_DAYS, reminderId } from './reminderPlan';
import { topicAt } from './studyPlan';

const START = '2026-11-30';
const at = (day: string, hour: number, minute = 0) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, hour, minute);
};
const withPlan = (over: Partial<Progress> = {}): Progress => ({
  ...freshProgress(),
  plan: { start: START, minutes: 20, remind: 19 * 60, exam: '2027-01-11' },
  ...over,
});
const noDate: Progress = { ...freshProgress(), plan: { start: START, minutes: 20, remind: 19 * 60 } };

test('no plan, or a plan with the reminder off, sets nothing', () => {
  expect(plannedReminders(freshProgress(), at(START, 9))).toEqual([]);
  expect(plannedReminders({ ...freshProgress(), plan: { start: START, minutes: 20 } }, at(START, 9))).toEqual([]);
});

test('one reminder a day at the chosen time, for the days ahead', () => {
  const set = plannedReminders(withPlan(), at(START, 9));
  expect(set).toHaveLength(REMINDER_DAYS);
  expect(set[0]).toEqual({
    id: reminderId(START),
    at: at(START, 19).getTime(),
    title: 'Time to sprint',
    body: `Today is ${domainName(topicAt(0))}. 20 questions to go, and 42 days to your exam.`,
  });
  expect(set[13].at).toBe(at(addDays(START, 13), 19).getTime());
  expect(set[13].body).toContain('29 days to your exam');
});

test("today's reminder is dropped once the goal is met or its time has gone, and tomorrow's stays", () => {
  const met = plannedReminders(withPlan({ days: { [START]: 20 } }), at(START, 9));
  expect(met[0].id).toBe(reminderId(addDays(START, 1)));
  const late = plannedReminders(withPlan(), at(START, 19));
  expect(late[0].id).toBe(reminderId(addDays(START, 1)));
});

test("part way through the goal, today's reminder says what is left", () => {
  const [today, tomorrow] = plannedReminders(withPlan({ days: { [START]: 8 } }), at(START, 9));
  expect(today).toMatchObject({ title: 'Almost there', body: `12 questions left today. ${domainName(topicAt(0))} is up.` });
  // Today is being studied, so tomorrow moves on to the next topic.
  expect(tomorrow.body).toContain(`Today is ${domainName(topicAt(1))}.`);
});

test('with nothing studied today, later days still name the topic that was missed', () => {
  const [, tomorrow] = plannedReminders(withPlan(), at(START, 9));
  expect(tomorrow.body).toContain(`Today is ${domainName(topicAt(0))}.`);
});

test('the last reminder is the day before the exam, and none comes on exam day or after', () => {
  const set = plannedReminders(withPlan(), at('2027-01-03', 9));
  expect(set.map((r) => r.id)).toEqual(['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10'].map(reminderId));
  expect(set[1].body).toContain('full mock exam');
  expect(set[7]).toMatchObject({ title: 'Exam tomorrow' });
  expect(plannedReminders(withPlan(), at('2027-01-11', 9))).toEqual([]);
  expect(plannedReminders(withPlan(), at('2027-02-01', 9))).toEqual([]);
});

test('a plan with no exam date keeps reminding, with no countdown', () => {
  const set = plannedReminders(noDate, at('2028-03-01', 9));
  expect(set).toHaveLength(REMINDER_DAYS);
  expect(set[0].body).toBe(`Today is ${domainName(topicAt(0))}. 20 questions to go.`);
});

test('a reminder on the night the clocks change still lands at the chosen time', () => {
  // US clocks go forward at 2:00 on 2027-03-14.
  const set = plannedReminders(noDate, at('2027-03-13', 9));
  const sunday = new Date(set[1].at);
  expect([sunday.getDate(), sunday.getHours(), sunday.getMinutes()]).toEqual([14, 19, 0]);
});
