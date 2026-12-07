# Question bank

The rules are CLAUDE.md rules 6, 7 and 13. This file holds what does not fit there.

## What it is

A Supabase project holds two tables (`supabase/migrations`). `questions` is the bank: each row has
its domain, stem, four choices, answer, explanation, source title, link and version, the quote the
answer rests on, and a `status`. `generation_batches` is the record of each run: what was written,
what was dropped and why, and the tokens it used. The app never sees that table.

A question is `pending` when it is stored, `published` once it has been read against its source, and
`retired` if it is found wrong. Row level security lets the app's publishable key read `published`
rows and nothing else. Only the generate function writes, with the service role key, which exists
only inside Supabase.

## How a batch runs

`supabase/functions/generate` takes `{ "domain": "federal", "passages": 3, "perPassage": 2 }`.
`passages` is 1 to 5 and `perPassage` 1 to 3, so one call makes at most 15 drafts and stays inside
the function's time limit. For each passage:

1. The function fetches a source itself (`sources.ts`): a drug label's XML from DailyMed, cut to the
   sections its domain is written from, or a part of title 21 from the eCFR at the date the eCFR
   says is current. A long section is cut into stretches of at most 8,000 characters; one is used.
2. The writer model is shown only that passage and returns drafts, each with a quote.
3. Code drops a draft whose shape is wrong, whose quote is not in the passage word for word, that
   has a catch-all choice ("all of the above", "A and C"), that names a choice by letter or place,
   whose answer is the longest choice by more than two letters, or that has one choice far longer
   than another (`check.ts`).
4. The choices are shuffled. The checker model is shown the passage and the question without the
   answer, and must pick the same choice.
5. The checker model is then shown the answer, the quote and the explanation, and must find that
   the passage bears them out.
6. What is left is stored as `pending`, with the version of the source that was fetched: a label's
   version and date, or the date the eCFR was current to. The link is to the source's current page,
   so the version says which edition to look for if the page has changed since.

"Unclear", a different choice, a "no", a refusal or a failed call each drop the question. A stem the
bank or the batch already holds is dropped as a duplicate. A source that cannot be fetched is counted
in the batch and nothing replaces it.

Three limits, each checked before anything is spent or stored:

- A domain at its cap (`DOMAIN_CAP`) runs nothing, and a batch stores no more than the cap has room
  for. Two batches for one domain at the same moment could still pass it by a few; run one at a time.
- After `DAILY_BATCHES` batches in one UTC day, nothing runs. The cap counts only stored questions,
  so this, with the spend limit on the API key, is what bounds the cost of a leaked key or a loop.
- A request may carry its own `id` (a UUID). Sent again with the same `id`, it does not run twice.

A batch that breaks partway is closed as `failed` with the tokens it had spent, so the cost report
stays whole.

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
| `MODEL_EFFORT` | How hard the models think: `low`, `medium` (the default), `high`, `xhigh` or `max`. Thinking is billed as output. |
| `DOMAIN_CAP` | The most questions a domain may hold. 400 unless set. |
| `DAILY_BATCHES` | The most batches in one UTC day. 40 unless set. |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are given to every function by Supabase.

## Setting it up

Done once, after creating a free project at supabase.com.

1. In the Claude Console, set a monthly spend limit on the API key's workspace before anything runs.
2. In the Supabase dashboard, under Edge Functions, Secrets, add `ANTHROPIC_API_KEY` and
   `GENERATE_KEY`. Typed into a terminal instead, a key is kept in the shell's history file.
3. From a computer with the repository:

```bash
npx supabase login
npx supabase link --project-ref <the project's ref>
npx supabase db push --remote
npx supabase functions deploy generate --project-ref <the project's ref>
```

Without `--remote`, `db push` looks for a database on the computer itself and fails to connect.

If `functions deploy` asks for a `project_id`, add it to `supabase/config.toml`. `link` writes the
project's details to `supabase/.temp`, which git ignores.

## The pilot

About 50 questions in the exam's shares (35, 18.75, 23.75 and 22.5 percent). Federal has four
parts, so its calls ask for 4 passages; the others ask for 5. With `perPassage` 2:

| Domain | Calls | Drafts asked for |
| --- | --- | --- |
| `medications` | 3 | 30 |
| `federal` | 2 | 16 |
| `safety` | 2 | 20 |
| `orderEntry` | 2 | 20 |

That is 86 drafts in close to the exam's shares. The checks drop some, so the pilot is the first 50
or so that survive; a domain that comes out short gets one more call. Each call answers with its
batch's totals.

```bash
curl -X POST https://<ref>.supabase.co/functions/v1/generate \
  -H "Authorization: Bearer <GENERATE_KEY>" -H "Content-Type: application/json" \
  -d '{"domain":"medications","passages":5,"perPassage":2}'
```

The cost, in the SQL editor. Failed batches are counted too. Multiply the token sums by the model's
current price per token:

```sql
select count(*) as batches, sum(drafts) as drafts, sum(kept) as kept,
       sum(input_tokens) as input_tokens, sum(output_tokens) as output_tokens
from generation_batches;
```

Every pilot question is then read against its source by hand, and its domain is checked too: a
label's warnings hold adverse effects the exam outline puts under Medications, not Patient Safety.
One that passes is published. One that fails is retired, never deleted, so its stem is not written
again. Each update changes a row only while it is still `pending`; an answer of zero rows means
someone else has already judged it, and the two reviews are compared before anything else is done.

```sql
update questions set status = 'published' where id = '<id>' and status = 'pending';
update questions set status = 'retired' where id = '<id>' and status = 'pending';
```

A published question later found wrong is retired by its id alone:

```sql
update questions set status = 'retired' where id = '<id>';
```

## How the app reads it

The app carries the project's address and its publishable key in `src/lib/bankConfig.ts`. That key
is meant to be public: the database lets it read `published` questions and nothing else. A test
fails any key there that is not a publishable one. With no key the app never calls the bank.

- **When.** At launch and each time the app comes back to the front, `syncBank` checks whether
  today's download was made. If not, it asks for every published question, 1,000 a request. One
  finished download a day; a failed one is tried again at the next open. Nothing about the phone or
  its user is sent: the request is the same for everyone.
- **What is kept.** A row is kept only if `toQuestion` accepts it: a known topic, four distinct
  choices, an answer among them, an explanation, and an https source on DailyMed or the eCFR. Rows
  are saved one entry per topic, and read through the same check at the next launch. A download
  replaces the whole set, so a question retired on the server leaves the phone. The copy is only a
  copy: one that cannot be read is treated as none and downloaded again.
- **Where it shows.** A practice test draws from the questions that ship in the app plus the
  downloaded ones; the mock exam uses only the ones that ship. The practice setup screen has one
  line: how many questions are on the phone and that today's check was made, that a download is
  running, or that the check failed and what is still there.

## Not built yet

- The weekly top-up is not scheduled. It waits for the pilot's cost and pass rate, because it spends
  money with nobody watching. It will be a `pg_cron` job that calls the function once per domain.
- Whether later batches publish on their own is decided from the pilot's pass rate. Until then
  nothing publishes without a person.
- Drug cards are not in the bank.
