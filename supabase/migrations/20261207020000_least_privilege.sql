-- The app's key reads only the columns it downloads or filters on; a column added later starts closed.
revoke select on public.questions from anon, authenticated;
grant select (id, domain, stem, choices, answer, explanation, source_title, source_url, source_version, status, updated_at)
  on public.questions to anon, authenticated;

-- A table or sequence a later migration adds starts closed to the app's key until that migration grants it.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

-- Rule 13 held by the database too: a question's source is on DailyMed or the eCFR.
alter table public.questions add constraint questions_source_primary
  check (source_url ~ '^https://(dailymed\.nlm\.nih\.gov|www\.ecfr\.gov)/');
