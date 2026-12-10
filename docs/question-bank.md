# Question bank

The rules are CLAUDE.md rules 6, 7 and 13. This file holds what does not fit there.

## What it is

A Supabase project holds two tables (`supabase/migrations`). `questions` is the bank: each row has
its domain, stem, four choices, answer, explanation, source title, link and version, the quote the
answer rests on, and a `status`. `generation_batches` is the record of each run: what was written,
what was dropped and why, and the tokens it used. The app never sees that table.

A question is `pending` when it is stored, `published` once it has been read against its source, and
`retired` if it is found wrong. Row level security lets the app's publishable key read `published`
rows and nothing else, and of those rows only what a question shows or the download filters on: a column
added later is closed until a migration grants it, and so is a table. The table itself refuses a
source that is not on an approved primary site (DailyMed, the eCFR, www.fda.gov, www.cdc.gov). That is
the outer bound: `sources.ts` and the app's `toQuestion` list the sites in use, and a new one is
added in all three. Only the generate function writes, with the service
role key, which exists only inside Supabase.

`supabase/tests/run.sh` applies every migration to an empty database and tries each of these as the
app's key would; CI runs it. It needs only a Postgres server, not Supabase:
`PSQL="psql -h localhost -U postgres" supabase/tests/run.sh`.

## How a batch runs

`supabase/functions/generate` takes `{ "domain": "federal", "passages": 3, "perPassage": 2 }`.
`passages` is 1 to 5 and `perPassage` 1 to 3, so one call makes at most 15 drafts and stays inside
the function's time limit. For each passage:

1. The function fetches a source itself (`sources.ts`): a drug label's XML from DailyMed, cut to the
   sections its domain is written from; a part of the CFR from the eCFR at the date the eCFR says
   its title is current; or an FDA or CDC page, cut to its article. Each rule and page of a domain
   is as likely to be drawn as any other, so a few pages are not read as often as many rules. A
   long section is cut into stretches of at most 8,000 characters; one is used.
2. The writer model is shown only that passage, with its domain and what the PTCB's outline lists
   under it (`domainAsks` in `bank.ts`). It is told what a technician exam asks and what it never
   does: trial figures, NDC numbers, pack sizes, a tablet's look, a prescriber's judgement. It
   returns drafts, each with a quote.
3. Code drops a draft whose shape is wrong, whose quote is not in the passage word for word, that
   has a catch-all choice ("all of the above", "A and C"), that names a choice by letter or place,
   that asks for the wrong one ("which is NOT", "all EXCEPT"), that names marijuana, whose answer is
   the longest choice by more than two letters, or that has one choice far longer than another
   (`check.ts`). For those last two alone, the writer model is first sent the draft's four choices
   once, with the passage and which is correct, and returns them in the same order with their
   lengths evened (`rewordChoices`). It is shown the explanation too, and told to keep any words the
   explanation names a choice by, and never to lengthen a wrong choice with words that do not answer
   the stem, even if the draft then stays uneven and is dropped; the usefulness check calls a choice
   like that `poorlyFormed`. The stem, quote, explanation and answer are not its to change, the new
   choices go through every check in this step and every step below, and a draft that is still
   uneven, or whose rewording fails or is refused (`rewordFailed`, `rewordRefused`), is dropped. A
   calculation's choices are amounts and are never reworded. The call's answer counts the drafts
   sent back and those that then passed under `reworded`, and lists the stems kept with reworded
   choices, so the person who reads the lot reads those first; it is not stored.
4. The choices are shuffled. The checker model judges whether the question is worth a technician
   student's time in that domain, without the passage, and names why if not: `trivia`,
   `beyondTechnician`, `offDomain` or `poorlyFormed`. This runs first of the model checks because
   it drops the most, and the checks after it are then not paid for. A stem that hands over its
   answer is `poorlyFormed`: it uses the answer's own key word, or only one choice fits its wording
   or grammar. The writer is told the same and to read each draft as a student who has not seen
   the passage. Code cannot tell, so only those two calls and the person who reads the lot guard
   it.
5. The checker model is shown the passage and the question without the answer, and must pick the
   same choice.
6. The checker model is then shown the answer, the quote and the explanation, and must find that
   the passage bears them out.
7. The question is compared with those the bank holds from the same source that are not retired,
   with those retired from it in the batch's own domain, with every question its domain holds from
   any other source that is not retired, since two sources may state one fact, with those this batch
   has kept, and with every question that ships in the app, whatever its domain, since a test draws
   across domains (`shipped.ts`, a copy `shipped.test.ts` holds to `starterQuestions.ts`): the
   checker model says whether any tests the same fact, however it is worded. Two sources of
   different domains that state the same facts, the recall rule and the FDA's recalls page, are
   listed as alike in `sources.ts`, and a question from one is compared with what the other holds
   too. A stem already kept and a full domain are checked first, since they cost nothing. Within one
   batch, questions take this step one at a time, so two alike cannot both pass by being compared at
   once. Every draft that reaches this step makes the call, unless the bank holds nothing to compare
   it with. What this does not cover: two batches running at the same moment do not see each other's
   questions, so run one batch at a time; and a fact stated by two sources of different domains is
   not compared unless they are listed as alike. Each comparison sends every question listed, so its
   cost grows with the domain; a source that already lists 200, retired ones counted, takes no more
   (`sourceFull`), and a domain's cap is held to 1,000 whatever `DOMAIN_CAP` says, so the list is
   never cut short. A retired question counts in its own domain, from its own source, so that a fact
   judged not worth asking there, or asked badly, is not written again in other words; one retired
   under another domain was judged for that domain, and its fact may still be asked here. The cost
   is that a fact whose only question was retired for a flaw of its own is not asked again in that
   domain from that source.
8. What is left is stored as `pending`, with the version of the source that was fetched: a label's
   version and date, the date the eCFR was current to, or the date a page states. The link is to
   the source's current page, so the version says which edition to look for if the page has
   changed since. A rule's link for titles 16 and 40 names its subchapter, and the one for title 29
   its subtitle and section, as the eCFR's own address does; title 21's links leave the subchapter
   out and must stay as they are, because step 7 finds a source's questions by that link and a
   changed link would hide those already stored.

"Unclear", a different choice, a "no", a verdict other than useful, a "same", a refusal or a failed
call each drop the question, under its own name in the batch's `dropped` count. A stem the bank or
the batch already holds is dropped as a duplicate. A source that cannot be fetched is counted in
the batch and nothing replaces it; the call's answer names each under `unavailable` with what
went wrong, which is not stored. A kept question now costs up to five model calls, not three.

Three limits, each checked before anything is spent or stored:

- A domain at its cap (`DOMAIN_CAP`) runs nothing, and a batch stores no more than the cap has room
  for. Two batches for one domain at the same moment could still pass it by a few; run one at a time.
- After `DAILY_BATCHES` batches in one UTC day, nothing runs. The cap counts only stored questions,
  so this, with the spend limit on the API key, is what bounds the cost of a leaked key or a loop.
- A request may carry its own `id` (a UUID). Sent again with the same `id`, it does not run twice.

A batch that breaks partway is closed as `failed` with the tokens it had spent, so the cost report
stays whole.

A batch has a time budget, `BATCH_SECONDS`. Past it no new model call is started, what is left is
dropped as `outOfTime`, and the batch is closed as usual. Without it, a batch the platform cut off
would never be closed and its tokens never recorded. A call already started still has to finish,
so the budget is set well inside the platform's limit.

### Calculation questions

`{ "domain": "orderEntry", "sums": true }` asks for calculation questions, which the outline puts
under Order Entry; any other domain with `sums` is refused. The batch runs as above with four
differences:

- The passage is always a label's Dosage and Administration section, never a rule or a page.
- The writer asks for what is worked out at the counter: a quantity to dispense, a days' supply, a
  volume or a dose. It is told never to ask for a bare total of drug summed over the days of a course,
  and the usefulness check calls one `trivia`; only those two model calls guard this.
- The writer sets out a made-up prescription that takes at least one figure from the label, and
  returns its arithmetic as a `sum`, such as `20 * 15 / (24 / 8)`, with the quote that holds the
  label's figure.
- Code works the sum itself (`sum.ts`; nothing is run as code) and drops the draft unless:
  - every number in it is one the stem gives (`sumNumbers`). The only others allowed are 1000,
    100, 60, 24 and 7: metric prefixes, percent, and minutes, hours and days. A teaspoon, an
    ounce or a pound is never converted, because no source the bank may cite gives the figure
    the exam uses. Numbers in words count up to twelve ("twice" is 2);
  - the stem states a figure from the quote with the same number and the same unit, and the sum
    uses it (`sumFigure`). Where the quote holds a dose, the figure must be a dose: a shared
    "every 8 hours" does not carry a stem that states another dose. A time that is one of the
    five numbers above ("in 24 hours") is never the figure;
  - no teaspoon, tablespoon, ounce, pound, cup, pint or grain appears anywhere in it (`sumUnits`);
  - no trailing zero ("5.0 mg") and no point without a digit before it (".5 mL") is shown in the
    stem, the explanation or a choice (`sumWriting`), as the Patient Safety questions teach;
  - each choice is one number with a unit, the same unit for all four, to at most two decimal
    places, and a whole number where the unit is counted and never divided, such as an
    inhalation or a capsule; a tablet is counted in halves, and part of a tablet is the answer
    only where the passage says a tablet is scored or may be halved (`sumChoices`);
  - the sum comes to the marked answer exactly, with no rounding (`sumAnswer`).
- In place of step 5, the checker model is shown the passage and the stem with no choices, and
  must come to the same number (`solverDisagreed`, `solverUnclear`). Picking the nearest of four
  would hide a wrong method.
- A label may give its own figure for a patient: a row of a dosing table for a weight or an age, a
  rounded dose, the most that may be given. A sum from mg/kg can come to another figure than that
  row, and the label's is the right one. The writer is told to make the answer the label's figure
  or leave the question out, the solver to answer that it cannot work a question whose sum differs
  from it (`solverUnclear`), and the support check to say no (`unsupported`). Code cannot read a
  table, so only those three model calls and the person who reads the lot guard this.
- A tablet is split only where the label says it is scored or says to give half a tablet, and never
  where a strength the passage gives makes up the dose whole. The writer and the support check are
  told so, and code drops an answer of part of a tablet where the passage has no word of scoring or
  of halving a tablet. Code cannot see a whole count made up of half-tablet doses, and the passage
  is one stretch of the dosing section, which seldom says whether a tablet is scored or lists every
  strength, so the person who reads the lot checks a split or an odd strength against the label's
  How Supplied section.
- Some patterns are asked of the writer, never caught by code: no question on a contraindication or
  reaction in a patient allergic to that same drug (its own label rules it out, so every label says
  it; an allergy to an excipient such as milk proteins, or a cross-allergy, stays fair); no question
  or sum asking on which day a dose changes or a step of a course begins (the count can be read two
  ways); no sum averaging a weekly or every-other-day dose over the days between, or counting
  priming sprays. The usefulness check drops what gets through as `poorlyFormed` or `trivia` in the
  same words, and the solver answers that it cannot work a day count it can read two ways.

The sum is checked and not stored: the bank holds the question, its explanation and its quote, as
for any other. The call's answer lists each kept question's stem with its sum under `sums`, so the
person who reads the lot can set the working beside the explanation; a batch whose answer has no
`sums` was not a calculation batch. What code cannot check is whether the made-up prescription is a
sensible one and states the label's figure as the label does; the support check is asked that, and
the person who reads the lot before it goes live checks it again.

`20261207010000_source_index.sql` adds an index for the list of what a source holds, and
`20261208000000_source_index_retired.sql` remakes it to cover retired rows, which that list now
reads. Each reaches the live project with the next `npx supabase db push --remote`, which is run
before the function that needs it is deployed.

The source list is in `sources.ts`, and `sources.test.ts` holds each to its site. A new source is
added there, and a new kind of source is first approved as rule 7 says.

A label is read from DailyMed's XML service by its set id. A company that takes over a brand files
a new label under a new set id, and the old one then answers 404 there while its page still opens:
the batch's answer names it under `unavailable`, and the set id is changed in `sources.ts` and on
the drug card once the card is checked against the new label. The old set id stays on the label's
entry as `was`, so step 7 still compares a new question with those stored under the old page.
Glucophage and Flomax have no brand label of their own on that service, so the writer reads
neither; their drug cards still cite the last brand label's page.

| Domain | Written from |
| --- | --- |
| Medications | 22 of the 24 labels the drug cards cite, and 35 more labels approved for the writer that have no drug card yet (`card: false` in `sources.ts`), each its brand holder's own current label: indications, contraindications, adverse reactions, interactions. |
| Federal Requirements | The DEA's parts 1304, 1305, 1306 and 1317 of 21 CFR whole, and from its other parts only 1300.01 (definitions), 1301.11, 1301.12, 1301.75, 1301.76 and 1301.90 to 1301.93 (registration, storage, theft and loss, staff), 1308.12 to 1308.15 (schedules II to V), 1311.100 and 1311.200 (electronic prescriptions) and 1314.05, 1314.20, 1314.25, 1314.30 and 1314.35 (pseudoephedrine sales). The FDA's part 290 whole and sections 7.3, 7.40, 7.42, 7.49 and 7.50 (recalls). From other agencies, 16 CFR 1700.1, 1700.14 and 1700.15 (child-resistant packaging, CPSC) and 40 CFR 266.500, 266.505, 266.506 and 266.507 (hazardous waste drugs, EPA). The FDA's three pages on REMS and its DSCSA page for pharmacists. |
| Patient Safety | The FDA's part 208 of 21 CFR (Medication Guides) whole and its section 201.66 (the Drug Facts label), under that section's own link; from OSHA, 29 CFR 1910.1030 (bloodborne pathogens). The FDA's pages on tall man lettering, MedWatch, serious adverse events, medication errors, product problems, drug recalls and the Drug Facts label. The CDC's pages on hand hygiene, VAERS, safe injection practices, blood glucose monitoring and insulin, giving a vaccine (during and after), the Pink Book's chapters 5 and 6 (vaccine storage and administration) and Table 4 of its isolation precautions guideline (standard precautions); and from NIOSH, on the CDC's site, bloodborne disease, antineoplastic agents and the two drug sections of its chemical hazards page. No label: a label's warnings are adverse effects, which the outline puts under Medications. |
| Order Entry | From the FDA's rules only sections 207.33, 207.35 and 207.37 (the NDC), 210.3 (lot and lot number), and 211.130, 211.137, 211.150 and 211.204 (labelling, expiry dating, oldest stock first, returns), 201.2, 201.17, 201.18 and 201.25 (the NDC, expiry date and lot number on a label, the bar code), and part 206 whole (imprints). No label, except for calculation questions: a label's dosing text read as fact gave Medications questions, which the usefulness check then dropped. |

Some of these sections are long lists a technician needs little of: the schedules name chemicals no
pharmacy stocks and give each a DEA code number, 1300.01 defines steroids, and 1700.14 covers
household products. The writer is told to ask a schedule only for a drug a pharmacy commonly
dispenses, and never a code number, a section number or anything a pharmacy does not dispense; the
usefulness check drops the rest as `trivia` or `offDomain`. Two facts are kept out because the rule
and what students are taught differ. Code drops any draft that names marijuana or cannabis
(`barred`), whose schedule in 1308 is not the one study books give. The writer is told to ask no
30-day pseudoephedrine limit: part 1314's is for mail order and mobile vendors, and the monthly
limit taught for a pharmacy counter is in the statute, which the bank does not read; only reading
the lot guards that one. Federal Requirements does not read the FDA's recall pages, since they state
what 21 CFR 7 does. Patient Safety reads one of them, so that page and the rule are listed as alike
and a question from either is compared with what the other holds.

Patient Safety's pages were written for nurses and vaccinators as much as for a pharmacy, and its
two added rules hold much a technician never needs: 201.66 sets type sizes, and 1910.1030 covers
research laboratories. The writer is told to ask neither a label's layout nor where and at what
angle an injection is given, and nothing about a laboratory or an operating room; the usefulness
check drops the rest as `trivia` or `offDomain`. Storage temperatures are Medications in the
outline, so the vaccine storage chapter is read only for error prevention, such as look-alike
vaccines on separate shelves; an `offDomain` drop from it is expected, not a fault. A rule may name
one `section` in `sources.ts`, which is then asked for alone and linked to. Part 1910 is far too
large to fetch whole; 201.66 is read that way so that its questions are held and counted apart from
Order Entry's, which cite part 201's link. The eCFR settles a title 29 section's address without its
subpart, and the link is that address; title 21's short link is sent on by the eCFR to the full one.
Two guidance pages often give one direction in other words, so the same-fact check is told that a
fact counts once whichever source states it; only the model reads for that, and the person who
reads the lot catches what it misses.
A page that is mostly about something else is read only under the headings listed for it (`only`),
as a part is: the two drug sections of NIOSH's chemical hazards page, and from the vaccine pages the
sections on preparing, checking, labelling and discarding a dose, on errors and on reactions, not
those on routes, sites, needle charts, storage equipment or temperatures. A heading the page no
longer has gives nothing, and a page left with none is counted as unavailable.

An FDA or CDC page is read as HTML (`webSections`): the one element marked as the main content,
without scripts, navigation, date boxes, share links, reference lists, footnote marks and text
hidden from the eye, split at its second and third level headings; deeper headings stay inside
their section. A section that is mostly links to other pages is left out and a table is read row
by row. A page that no longer has that shape, or that answers from another address because it
has moved, is counted as unavailable, never guessed at. Its version is the date the page states;
an FDA page with no "content current as of" box has none.

Checked and not usable for the bank: vaers.hhs.gov (refuses a server), ISMP's high-alert and
confused-name lists (no longer served, and not free to reuse), NIST's conversion tables (4.93 mL
to the teaspoon, where the exam uses 5), and part 203. The starter questions' use of ISMP under
rule 7 is unchanged.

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
| `BATCH_SECONDS` | How long a batch may start new model calls for. 90 unless set. |

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are given to every function by Supabase.

## Setting it up

Done once, after creating a free project at supabase.com.

1. In the Claude Console, set a monthly spend limit on the API key's workspace before anything runs.
2. In the Supabase dashboard, under Edge Functions, Secrets, add `ANTHROPIC_API_KEY` and
   `GENERATE_KEY`. Typed into a terminal instead, a key is kept in the shell's history file.
3. In the dashboard, under Authentication, Sign In / Providers, turn off "Allow new users to sign
   up". The app has no accounts, and the publishable key could otherwise be used to create some.
4. From a computer with the repository:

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

Those were the pilot's calls. Order Entry has since changed: a plain call reads only its five
FDA parts, so it takes at most 5 passages, and its label questions come from calculation calls
(`sums`), which may ask for 5.

That was 86 drafts in close to the exam's shares. The checks drop some, so the pilot is the first 50
or so that survive; a domain that comes out short gets one more call. Each call answers with its
batch's totals.

The key is read from `.env.local`, which git ignores, so it is never typed into the terminal or
kept in its history. That file holds one line, `GENERATE_KEY=…`, the same string as the dashboard's.
The header reaches `curl` on its input, not in its arguments, where another program on the
computer could read it. On Windows this runs in Git Bash, which comes with Git:

```bash
. ./.env.local
printf 'header = "Authorization: Bearer %s"\n' "$GENERATE_KEY" | curl -K - -X POST \
  https://<ref>.supabase.co/functions/v1/generate -H "Content-Type: application/json" \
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
One that passes is published. One that fails is retired, never deleted, so neither its stem nor, in
its domain, its fact is written again from that source. Each update changes a row only while it is
still `pending`; an answer of zero rows means someone else has already judged it, and the two
reviews are compared before anything else is done.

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
  today's check was made. If not, it first asks for the bank's fingerprint: how many questions are
  published and when one last changed, in one small request. Only if that differs from the one
  saved with the phone's copy does it download every published question. One finished check a day;
  a failed one is tried again at the next open. Without this, every phone would download the whole
  bank daily, and about 150 daily users of a 1,500-question bank would use up the free plan's
  5 GB of monthly egress.
- **Paging.** Rows come in id order, each request starting after the last id seen, until a request
  comes back empty. A row published or retired during the download shifts nothing, a row sent
  twice is kept once, and a server limit below 1,000 rows a request still gives the whole bank.
- **What is sent.** The app sends nothing about the user: every phone makes the same requests.
  Supabase sees the IP address of each request, as any server does.
- **What is kept.** A row is kept only if `toQuestion` accepts it: a known topic, four distinct
  choices, an answer among them, an explanation, an https source on DailyMed, the eCFR,
  www.fda.gov or www.cdc.gov, and no text longer than the bank allows. Rows are saved by topic in
  parts of 200, because Android refuses one very large entry, and read through the same check at
  the next launch. A download
  replaces the whole set, so a question retired on the server leaves the phone. The copy is only a
  copy: if a part cannot be read, the rest is still used, the copy is not called checked, and it is
  downloaded again.
- **Where it shows.** A practice test draws from the questions that ship in the app plus the
  downloaded ones, leaving out a downloaded question whose stem a shipped one already has; the
  mock exam uses only the ones that ship. The practice setup screen has one line: how many
  questions are on the phone and that today's check was made, that a download is running, or that
  the check failed and what is still there. A test cannot start until the phone's copy is read.
- **Index.** `20261207000000_published_index.sql` adds an index for the download's query. It
  reaches the live project with the next `npx supabase db push --remote`.

## Not built yet

- The weekly top-up is not scheduled. It waits for the pilot's cost and pass rate, because it spends
  money with nobody watching. It will be a `pg_cron` job that calls the function once per domain.
- Whether later batches publish on their own is decided from the pilot's pass rate. Until then
  nothing publishes without a person.
- Drug cards are not in the bank.
