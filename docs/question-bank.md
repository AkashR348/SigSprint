# Question bank

The rules are CLAUDE.md rules 6, 7 and 13. This file holds what does not fit there.

## What it is

A Supabase project holds two tables (`supabase/migrations`). `questions` is the bank: each row has
its domain, stem, four choices, answer, explanation, source title and link, the quote the answer
rests on, and a `status`. `generation_batches` is the record of each run: what was written, what was
dropped and why, and the tokens it used. The app never sees that table.

A question is `pending` when it is stored, `published` once it has been read against its source, and
`retired` if it is later found wrong. Row level security lets the app's publishable key read
`published` rows and nothing else. Only the generate function writes, with the service role key,
which exists only inside Supabase.

## How a batch runs

`supabase/functions/generate` takes `{ "domain": "federal", "passages": 3, "perPassage": 2 }`.
`passages` is 1 to 5 and `perPassage` 1 to 3, so one call makes at most 15 drafts and stays inside
the function's time limit. For each passage:

1. The function fetches a source itself (`sources.ts`): a drug label's XML from DailyMed, cut to the
   sections its domain is written from, or a part of title 21 from the eCFR at the date the eCFR
   says is current. A long section is cut into stretches of 8,000 characters; one stretch is used.
2. The writer model is shown only that passage and returns drafts, each with a quote.
3. Code drops a draft whose shape is wrong, whose quote is not in the passage word for word, that
   has an "all of the above" choice, whose answer is the longest choice by more than two letters, or
   whose stem is already in the batch (`check.ts`).
4. The choices are shuffled. The checker model is shown the passage and the question without the
   answer, and must pick the same choice. "Unclear", a different choice, a refusal or a failed call
   all drop the question.
5. What is left is stored as `pending`. The database refuses a stem it already holds.

A source that cannot be fetched is counted in the batch and nothing replaces it. A domain at its cap
(`DOMAIN_CAP`, 400 unless set) runs nothing and spends nothing.

The source list is in `sources.ts`: the 24 labels the drug cards cite, and parts 1304, 1305, 1306
and 1317 of 21 CFR. A new source is added there, and `sources.test.ts` holds it to a primary site.

## Settings

Set as function secrets, never in the repository:

| Name | What it is |
| --- | --- |
| `ANTHROPIC_API_KEY` | The Claude API key. |
| `GENERATE_KEY` | A random string of 32 characters or more. A call must send it as `Authorization: Bearer …`. |
| `MODEL_PROVIDER` | `anthropic`, the default and the only one known. Anything else refuses. |
| `WRITER_MODEL`, `CHECKER_MODEL` | Both default to `claude-haiku-5-5`. |
| `DOMAIN_CAP` | The most questions a domain may hold. |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are given to every function by Supabase.

## Setting it up

Done once, from a computer with the repository, after creating a free project at supabase.com:

```bash
npx supabase login
npx supabase link --project-ref <the project's ref>
npx supabase db push
npx supabase secrets set ANTHROPIC_API_KEY=<key> GENERATE_KEY=<random string>
npx supabase functions deploy generate
```

## The pilot

About 50 questions, in the exam's shares: run the call below with `passages` 5 and `perPassage` 2
twice each for `medications`, `safety` and `orderEntry` and once for `federal`, then top up whichever
domain came out short. Each call answers with its batch's totals.

```bash
curl -X POST https://<ref>.supabase.co/functions/v1/generate \
  -H "Authorization: Bearer <GENERATE_KEY>" -H "Content-Type: application/json" \
  -d '{"domain":"medications","passages":5,"perPassage":2}'
```

The cost, in the SQL editor. Multiply the token sums by the model's current price per token:

```sql
select count(*) as batches, sum(drafts) as drafts, sum(kept) as kept,
       sum(input_tokens) as input_tokens, sum(output_tokens) as output_tokens
from generation_batches;
```

Every pilot question is then read against its source by hand. One that passes is published, and one
that fails is retired, never deleted, so its stem is not written again:

```sql
update questions set status = 'published' where id = '<id>';
```

## Not built yet

- The app does not read the bank; that is the next change.
- The weekly top-up is not scheduled. It waits for the pilot's cost and pass rate, because it spends
  money with nobody watching. It will be a `pg_cron` job that calls the function once per domain.
- Whether later batches publish on their own is decided from the pilot's pass rate. Until then
  nothing publishes without a person.
- Drug cards are not in the bank.
