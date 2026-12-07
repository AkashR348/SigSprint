# Security

What protects SigSprint, where each protection lives, and what a person still has to do by hand.
The rules themselves are in `CLAUDE.md` (5, 6, 9, 13, 14 and 15).

## What there is to protect

| Thing | Where it lives | What protects it |
| --- | --- | --- |
| The Claude API key | Supabase function secrets only | Never in the app or the repository (rule 5). A monthly spend limit on its workspace caps what a leak could cost. |
| The function's own key, `GENERATE_KEY` | Supabase function secrets; `.env.local` on the laptop that runs a batch | 32 characters or more, compared by digest (`auth.ts`). `.env*` is git-ignored. |
| The service role key | Inside Supabase only | Given to the function by Supabase; never printed, logged or returned. |
| The question bank | Supabase tables | Row level security and column grants; see below. |
| A student's progress | The phone only | No account and no upload. It holds no personal detail: answers, points, days studied, a plan. |

The app's address for the bank and its publishable key are public by design. GitHub's secret
scanning and push protection are on for the repository.

## The database

The app's key (`anon`, and `authenticated` should an account ever exist) can read the downloaded
columns of `published` questions. It cannot read a pending or retired question, the quote, the
batch record, or any table or column added later without a grant; it cannot write anything.
`supabase/tests/run.sh` proves each of these on an empty database in CI.

New user sign-ups are turned off in the project's dashboard, since the app has no accounts. That
switch is not in a migration, so it is checked by looking.

## The generate function

- It answers only a POST that carries `GENERATE_KEY`; the key is checked before the body is read.
- Its only outside calls go to fixed addresses on DailyMed, the eCFR and the model provider. No
  address comes from a request, and each source fetch has a time limit.
- Text from a source or a model is never trusted as an instruction: every prompt says so, a draft is
  kept only if its quote is in the source word for word, and every stored question waits as
  `pending` for a person. A draft holding a character that cannot be seen on screen is dropped.
- Spend is bounded three ways: the cap per domain, the batches per day, and the time budget per batch.
- An error answers with a fixed sentence; details go to the function's log, which holds no key.

## The app

- Downloaded rows are treated as untrusted: `toQuestion` keeps one only if every field is the
  right kind and size and its source is an `https` address on DailyMed or the eCFR, so the one link
  the app opens cannot be pointed elsewhere.
- Values that arrive in a link into the app (`sigsprint://…`) are matched against known choices
  before use; an unknown one shows the "couldn't set up" screen.
- On Android the app asks for the internet, vibration and, when a reminder is turned on,
  notifications. Storage and draw-over-other-apps, which Expo adds by default, are blocked in
  `app.json`.
- Android's own backup may copy a student's progress to their Google account. That is wanted: it
  carries progress to a new phone, and holds nothing private.

## Packages and CI

- `npm audit` reports nothing. Three `overrides` in `package.json` lift `glob`, `minimatch` and
  `test-exclude`, used only by the test and build tools, past versions with known flaws. When the
  tools that need them catch up, an override that no longer changes anything is removed.
- Every workflow action is pinned to a commit, runs with read-only access, and keeps no credentials
  after checkout. Dependabot proposes new pins for actions and fixes for flawed packages.
- CodeQL scans the TypeScript and the workflows on every pull request and once a week.
- `main` refuses force pushes and deletion, and a pull request merges only after CI passes.

## Accepted and open

- Anyone with the publishable key can download the published questions as often as they like, which
  could use up the free plan's data allowance. The questions are meant to be public; if it happens,
  the answer is a paid plan or a cache in front of the bank.
- The daily batch limit is read, then the batch is started, so two calls sent at the same instant
  could both pass at the limit. Only a holder of `GENERATE_KEY` can call, and the docs say to run
  one batch at a time.
- Not yet checked on a real phone: the Android permission prompt and a store build's final manifest.

## When a key may have leaked

1. Claude API key: revoke it in the Claude Console, make a new one, and put it in the function's
   secrets. Check the workspace's usage for calls that were not yours.
2. `GENERATE_KEY`: replace it in the function's secrets and in `.env.local`.
3. Service role key: rotate it in the dashboard under Project Settings, API Keys.
4. Publishable key: nothing to do; it is public. If the database rules were ever loosened, fix the
   rules, not the key.
