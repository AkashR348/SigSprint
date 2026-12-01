# Study plan and reminder

The rule is CLAUDE.md rule 12. This file holds what does not fit there.

## What is saved

`Progress.plan` (`src/lib/planSave.ts`) holds four things: `start`, the day the plan began; `minutes`,
one of 10, 15, 20, 30, 45 or 60; `exam`, the exam day, absent while the student has no date; and
`remind`, the reminder time in minutes after local midnight, absent while the reminder is off.
Nothing else about the plan is stored. A plan that does not parse makes the whole save damaged, like
any other unsound field.

Saving a plan sets `dailyGoal` to its minutes, at about one question a minute
(`QUESTIONS_PER_MINUTE`). Ending a plan leaves the goal where the plan put it. Editing the minutes or
the reminder keeps `start`; a new exam date restarts the plan from today.

## How a day gets its topic

`topicAt(position)` is an endless rotation of the four domains. At each step every domain gains its
exam weight and the one furthest ahead is taken, so any run of days holds the domains in close to
the exam's shares and no domain sits in one block.

The plan's place in the rotation is the number of topic days studied since `start`, before today
(`topicsDone`). A day counts as studied when anything was counted toward its daily goal: a practice, mock exam or
game answer, or a flashcard rated. That is the same count the streak uses, so a day with only
flashcards moves the rotation on. A missed day
adds nothing, so the topic it would have had is the next day's: this is what "the plan reshuffles
from today" means, and it needs no stored calendar. Today's own answers do not move today's topic.
The days ahead on the plan screen assume each day before them is studied.

## Fixed days

A plan with an exam date fixes these days (`milestones`), and they keep their dates if missed:

| Day | When | Needs |
| --- | --- | --- |
| Half mock exam | Halfway from `start` to the exam | A plan of 21 days or more |
| Full mock exam | 7 days before the exam | A plan longer than 7 days |
| Light review | The day before the exam | Any plan |
| Exam day | The exam date | Any plan |

A fixed day opens the flashcards, or the mock exam setup with the planned length already chosen; it
does not check that the exam was taken.
After the exam date the plan screen and the Home card say the date has passed and offer a new date
or ending the plan. An exam date can be from tomorrow to 730 days ahead.

## The reminder

`plannedReminders` (`src/lib/reminderPlan.ts`) lists what should be waiting on the phone: one
notification a day at the chosen time for the next 14 days, each with that day's words. It leaves
out today once the goal is met or the time has gone, and every day from exam day on.
`syncReminders` (`src/lib/reminder.ts`) makes the phone match that list. `useReminderSync`, mounted
in the root layout, runs it a second after saved progress changes and each time the app comes back
to the front, so a run of answers is one sync.

Because the reminders are set ahead and not sent by a server:

- A student who does not open the app for 14 days stops getting reminders until they open it again.
- A later day's reminder names the next topic not yet studied as things stood at the last sync.
- A reminder is not shown while the app is open in front.
- On Android 14 and later a reminder arrives at about the chosen time, not on the minute. The exact
  alarm permission is not asked for; a study nudge does not need it.

The first sync of a launch clears every notification the app has waiting, since nothing else sets
any. After that only a day whose time or words changed is replaced. If the phone refuses, the state
is `failed` and the next sync starts again from a cleared list. With notifications turned off in the
phone's settings the state is `blocked`, and the plan screen says so with a way to the settings. A
phone that can still be asked is `unasked`: one never asked, as after a restore from a backup, or an
Android phone after a first "Don't allow". The plan screen then offers to ask. Permission is asked for alerts and sound only, never a badge. In
a browser there are no reminders: `reminder.web.ts` answers `unsupported` and the notifications
package is never loaded.

Android shows the reminder on its own channel, "Study reminder", made before permission is asked so
the phone's prompt shows. Each reminder asks for the default sound, so iOS matches Android. `app.json` turns remote
notifications off: the app has no server and asks for no push token.

## Pickers

`WhenField` opens the phone's own date or time picker: a dialog on Android, in the page on iOS. In a
browser `WhenField.web.tsx` uses the browser's date and time inputs instead.
