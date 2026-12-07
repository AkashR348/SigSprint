-- The app's key reads only what a question shows or the download filters on; a column added later starts closed.
revoke select on public.questions from anon, authenticated;
grant select (id, domain, stem, choices, answer, explanation, source_title, source_url, source_version, status, updated_at)
  on public.questions to anon, authenticated;

-- A table, sequence or function a later migration adds starts closed to the app's key until that migration grants it.
-- Migrations run as postgres; what another role creates is not covered.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
-- Postgres lets everyone run a new function, and that default can be withdrawn only for every schema at once.
alter default privileges for role postgres revoke execute on functions from public;

-- Rule 7 held by the database too: a source is on an approved primary site. The outer bound: `sources.ts` and
-- the app's `toQuestion` each list the sites in use, and may list fewer.
alter table public.questions add constraint questions_source_primary
  check (source_url ~ '^https://(dailymed\.nlm\.nih\.gov|www\.ecfr\.gov|www\.fda\.gov|www\.cdc\.gov)/');
