# Project conventions

SigSprint is a free iOS and Android study app for the PTCB's PTCE exam, built with Expo and
TypeScript. It has no accounts: progress lives on the phone. Questions come from a pre-generated,
source-checked bank served by a small Supabase backend, downloaded onto the phone; a starter set
also ships in the app (`src/content/starterQuestions.ts`). `AGENTS.md` holds Expo's own rules for
this SDK; read it before touching an Expo or React Native API.

## How to edit this file

- One entry is one rule, its reason, and where it is enforced. A third paragraph belongs in `docs/`.
- Write the rule, not the incident. No dates, no PR numbers. A correction replaces the entry it corrects.
- Re-check a count or a path before trusting it.
- Ceiling: 400 lines. Past it, an older entry is merged, cut, or moved to `docs/`.

## Rules that bind everywhere

1. **The app name is written once.** Screens read `brand.name` from `src/lib/brand.ts`; `app.json`
   mirrors it for the stores. A rename is then two lines.
2. **An absence is never a zero.** "Not loaded", "couldn't load" and "zero" are three states, and a
   screen draws each differently. `useToday()` returns a `status`; `goalProgress()` returns `null`
   when there is nothing to measure. Never write `?? 0` over a failed or missing read.
3. **Colours, fonts and spacing come from `src/theme/tokens.ts`.** A new text and background pair
   is checked for 4.5:1 contrast before it is added. Tap targets are at least `minTouch`.
4. **The exam outline lives in `src/content/domains.ts`.** Topic filters, the question bank and the
   mock exam all read the weights from there. `domains.test.ts` pins them to the outline in force.
   The backend keeps what each domain covers, from the same edition, in `domainAsks`
   (`supabase/functions/_shared/bank.ts`); a new outline changes both.
5. **No secret ships in the app or the repository.** The Claude API key lives only in the backend's
   secrets. The repository is public, so `.env*` files stay ignored and are never committed.
6. **Every model call goes through one backend module**, `supabase/functions/_shared/model.ts`,
   with the provider, models and effort as settings; lint (`no-restricted-imports`) fails any
   other import of the SDK outside a test. A failed or refused generation refuses; it never falls
   back to an unchecked question. `model.test.ts` and `generate.test.ts` assert each.
7. **Every question has one clearly correct answer and a stored source.** A question that cannot be
   confirmed against a primary source (FDA label; FDA, DEA, CPSC, EPA or OSHA rule; the PTCB
   outline), or where two answers could be argued, is dropped. A bank question on Patient Safety may
   also cite the FDA and CDC pages listed in `supabase/functions/_shared/sources.ts` for it, NIOSH's
   among the CDC's, and one on Federal Requirements the FDA pages listed there for it; the CPSC and
   EPA rules are for Federal Requirements alone and the OSHA rule for Patient Safety alone, and
   nothing else from those sites or agencies is used; `sources.test.ts` pins which domain reads
   which.
   Third-party practice questions are never copied or reworded.
   A sig code's meaning may instead cite MedlinePlus or the ISMP error-prone abbreviation list, and
   how a dose is written may cite ISMP; those two are used for nothing else. A sum cites the source
   of the fact it uses.
   `starterQuestions.test.ts` checks that each stores a source on a primary site, that those two
   are cited only for that, that no answer is the longest choice by more than two letters, and
   that no question's text or source pairs a brand and generic another question asks for; only
   reading the source checks the answer itself. A drug card
   (`src/content/drugCards.ts`) is held to the same rule against its FDA label, and carries a memory
   trick only for a name stem in the cited stem list; `drugCards.test.ts` checks both sources. A
   boxed warning card (`src/content/boxedWarnings.ts`) exists only where that label's Highlights
   carry a boxed warning, and takes its drug and label from the drug card. Furosemide is the one
   exception: its label opens with a warning its record does not code as boxed, and the card says so;
   `boxedWarnings.test.ts` checks the link and fails a drug card that has neither a warning card
   nor an entry in its checked-and-none list; only reading the label checks the warning.
8. **Comments are short and say only what the code can't**: an invariant, a unit, a trap, or the
   reason for a surprising choice. One line, two at most. No history; git has it.
9. **Progress is read and written only through `src/lib/progressStore.ts`**; lint
   (`no-restricted-imports`) fails any other import of the storage package. No save is a fresh
   install; a failed read or a damaged save is `unavailable`, and an update is refused unless the
   state is `ready`, so a damaged save is never overwritten. A change shows on screen only after it
   is saved. A damaged save is replaced only by `startFresh`, and only once a copy of it is on the
   phone; `progressStore.test.ts` asserts each. The screen asks before calling it, and waits while
   it runs; `SaveNotice.test.tsx` asserts that. Recovering a backup and the flashcard schedule are in
   `docs/saved-progress.md`. The storage package has one other user, the bank's copy in rule 14.
10. **A mock exam is saved as it goes and counted once.** Every answer is written to saved
    progress as it is tapped; points, the daily count and the result row are added in one write
    when it ends, and a quit exam counts nothing. Its score estimate is always labelled an
    estimate, never a PTCB score. `mockExam.test.ts` and `MockExamRunner.test.tsx` assert each;
    the rest is in `docs/mock-exam.md`.
11. **Games use only checked facts.** Match pairs and speed round statements are built from the
    drug cards, the boxed warning cards and `src/content/sigCodes.ts`, never written for a game. A
    false statement swaps only within a reviewed group of look-alikes, so it is plausible yet
    clearly false, and no board holds two answers that could both fit. `sigCodes.test.ts`,
    `matchGame.test.ts` and `speedRound.test.ts` assert each. Answers score and count like
    practice; `MatchRunner.test.tsx` and `SpeedRunner.test.tsx` assert that. The rest is in
    `docs/games.md`.
12. **The study plan is worked out, never stored day by day.** Saved progress holds only when the
    plan began, its minutes, the exam date and the reminder time (`src/lib/planSave.ts`). A day's
    topic comes from the exam weights in `domains.ts` and the days studied, so a missed day's topic
    is never skipped, and saving a plan sets the daily goal from its minutes. `studyPlan.test.ts`
    asserts each. Reminders are set on the phone alone, through `src/lib/reminder.ts`; lint
    (`no-restricted-imports`) fails any other import of the notifications package. The phone is
    asked for permission only when the reminder is turned on, no reminder is set for a day whose
    goal is met or from exam day on, and a blocked or failed reminder is shown as that, never as on.
    `reminderPlan.test.ts`, `reminder.test.ts` and `PlanSetup.test.tsx` assert each. The rest is in
    `docs/study-plan.md`.

13. **A bank question is written from a source the server fetched, is worth asking, and starts
    unpublished.** The generate function reads a label from DailyMed, a rule from the eCFR or a
    listed FDA or CDC page itself, and the writer sees only that passage, with what the PTCB's
    outline lists under its domain. A draft is stored only if its quote is in the passage word for
    word; it has four distinct choices of like length, none a catch-all, with an answer that is
    not the longest by more than two letters, and a stem that does not ask for the wrong one (a
    draft that fails only on its choices' lengths is sent back once for new choices, which are then
    checked like any others); a model call judges it useful to a technician student in its domain;
    another, not shown the answer, picks the same choice from the passage alone; another finds the
    quote and explanation borne out; and another finds no question held in the same domain from
    any source, retired from its own source in that domain, or shipped in the app under any domain,
    that tests the same fact.
    A calculation question is written from a label's dosing section with its sum: code works the
    sum, which may use only numbers the stem gives, with a figure stated as the quote states it,
    and must come to the answer exactly, and a model call not shown the choices must come to the
    same number. Where the label gives the patient its own figure, as a row of a dosing table
    does, the model checks are told to pass no other answer.
    Every stored question is `pending`; the app's key can read only `published` rows, and no code
    publishes. A batch is always closed with the tokens it spent, even when it fails, and starts no
    new call past its time budget. `check.test.ts`, `generate.test.ts`, `model.test.ts`,
    `sources.test.ts`, `store.test.ts`, `sum.test.ts`, `shipped.test.ts` and `handler.test.ts`
    assert each; `supabase/tests/run.sh` applies the migrations to an empty database in CI and tries
    the database rules as the app's key would, and only a pilot read by a person checks the model's
    judgement. The rest is in `docs/question-bank.md`.

14. **The phone's copy of the bank is only a copy, and never stands in for a check that failed.**
    It is read and written only through `src/lib/bankStore.ts`; lint (`no-restricted-imports`)
    fails an import of the storage package anywhere but the two stores, outside a test. The app
    carries only the publishable key (`src/lib/bankConfig.ts`); `bankConfig.test.ts` fails any
    other kind. A downloaded row is shown only if `toQuestion` accepts it, with a source on
    DailyMed, the eCFR, www.fda.gov or www.cdc.gov, and only if no shipped question has its stem.
    One finished check a day: a small request asks whether the bank changed, and only then is the
    whole set downloaded and replaced. A failed check keeps what was there and is shown as failed,
    never as checked, and a copy with a part missing is not called checked. A practice test starts
    and is drawn only once the copy is read. `bankFetch.test.ts`, `bankStore.test.ts`, `bankPool.test.ts`,
    `bankText.test.ts`, `PracticeSetupScreen.test.tsx` and `PracticeRunScreen.test.tsx` assert
    each. The rest is in `docs/question-bank.md`.

15. **A workflow trusts no action by name.** Each is pinned to a commit, since a tag can be moved to
    other code, and a workflow asks for no permission past reading the code unless a comment says
    why. Code scanning reads the workflows on every pull request; nothing but review checks the pins.
16. **`npm audit` stays clean.** A flaw in a package is fixed by an update or an `overrides` entry
    in `package.json`, and one with no fix is written down in `docs/security.md`. The `Package
    audit` workflow checks weekly and on any change to the packages.
17. **The app asks the phone for no permission it does not use.** What Expo adds by default and the
    app never needs is listed under `blockedPermissions` in `app.json`; nothing but generating the
    Android manifest checks it. The rest of how the project is kept safe is in `docs/security.md`.

## Layout

| Path | What it is |
| --- | --- |
| `src/app` | Expo Router screens, one file per route. `_layout.tsx` is the root stack and `(tabs)/_layout.tsx` the tab bar; a test runs outside the tabs. Jest does not look for tests here (`testPathIgnorePatterns`), so a route's name is never taken for one. |
| `src/components` | Shared UI in the Capsule Pop style. |
| `docs` | Notes that need more than a rule: one file per subject. |
| `src/content` | Exam facts: domains, weights, mock exam shape, and the starter questions, drug cards, boxed warning cards and sig codes that ship in the app. |
| `src/lib` | Pure logic and hooks. Logic that can be a pure function is one, with a test beside it. |
| `src/theme` | Design tokens. |
| `supabase` | The question bank's backend: `migrations` for its tables, `tests` for the check of their access rules, `functions/generate` for the function Supabase runs, and `functions/_shared` for its logic, each with a test beside it. Relative imports there end in `.ts`, as Deno needs, and `functions/tsconfig.json` keeps `Deno` known only there; `npm run typecheck` checks both projects. |

## Checks

All three run in CI on every pull request and must pass with no warnings.

```bash
npm run lint
```

```bash
npm run typecheck
```

```bash
npm test
```

App source takes no `eslint-disable`; fix the cause. Dependencies are added with versions that
match the Expo SDK in `node_modules/expo/bundledNativeModules.json`.

## Testing

- A test fixture is built from what the code under test really returns, and asserts on the request
  made as well as the result.
- A new rule in this file names the test or check that enforces it, or says that nothing does.
