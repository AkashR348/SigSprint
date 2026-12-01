import { awayText, cardDetail, countdownText, dateText, dayDetail, dayTitle, minutesNote, reminderText, shortDateText, spokenDate, startLabel, timeText, todayLine } from './planText';

test('dates are written the same on every phone', () => {
  expect(dateText('2027-01-11')).toBe('Mon, Jan 11, 2027');
  expect(shortDateText('2027-01-11')).toBe('Mon, Jan 11');
  expect(spokenDate('2027-01-11')).toBe('Monday, January 11, 2027');
});

test.each([
  [0, '12:00 AM'],
  [7 * 60 + 5, '7:05 AM'],
  [12 * 60, '12:00 PM'],
  [19 * 60, '7:00 PM'],
  [23 * 60 + 59, '11:59 PM'],
])('%i minutes after midnight is %s', (minutes, text) => {
  expect(timeText(minutes)).toBe(text);
});

test('counts are singular for one', () => {
  expect(awayText(1)).toBe('Tomorrow');
  expect(awayText(42)).toBe('42 days from today');
  expect(countdownText(0)).toBe('Exam day');
  expect(countdownText(1)).toBe('Exam tomorrow');
  expect(countdownText(42)).toBe('42 days left');
  expect(minutesNote(20)).toBe('20 minutes is about 20 questions. That becomes your daily goal.');
});

test("today's line and the Home card say when the goal is met", () => {
  expect(todayLine(8, 20)).toBe('8 of 20 done today · 12 left');
  expect(todayLine(23, 20)).toBe('23 done today · goal met');
  expect(cardDetail(8, 20, { start: '2026-11-30', minutes: 20, remind: 19 * 60 })).toBe('12 questions left · Reminder 7:00 PM');
  expect(cardDetail(19, 20, { start: '2026-11-30', minutes: 20 })).toBe('1 question left · Reminder off');
  expect(cardDetail(20, 20, { start: '2026-11-30', minutes: 20 })).toBe('Goal met · Reminder off');
});

test('each kind of day has a name, a line and a way in, except exam day, which starts nothing', () => {
  expect(dayTitle({ kind: 'topic', topic: 'federal' })).toBe('Federal Requirements');
  expect(startLabel({ kind: 'topic', topic: 'federal' })).toBe('Practice Federal Requirements');
  expect(dayDetail({ kind: 'halfMock' })).toBe('45 questions in 55 minutes');
  expect(dayDetail({ kind: 'fullMock' })).toBe('90 questions in 110 minutes');
  expect(startLabel({ kind: 'review' })).toBe('Open flashcards');
  expect(startLabel({ kind: 'exam' })).toBeNull();
});

test('the reminder names the topic, what is left and the days to the exam', () => {
  expect(reminderText({ kind: 'topic', topic: 'medications' }, 20, 20, 42)).toEqual({
    title: 'Time to sprint',
    body: 'Today is Medications. 20 questions to go, and 42 days to your exam.',
  });
  expect(reminderText({ kind: 'topic', topic: 'medications' }, 20, 20, null).body).toBe('Today is Medications. 20 questions to go.');
  expect(reminderText({ kind: 'topic', topic: 'medications' }, 1, 20, 42)).toEqual({ title: 'Almost there', body: '1 question left today. Medications is up.' });
  expect(reminderText({ kind: 'halfMock' }, 20, 20, 21).body).toBe('Your half mock exam is planned for today: 45 questions in 55 minutes.');
  expect(reminderText({ kind: 'review' }, 20, 20, 1).title).toBe('Exam tomorrow');
});
