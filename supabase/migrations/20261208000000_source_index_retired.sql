-- Each batch lists what a source holds, newest first, with what was retired from it in the batch's domain.
drop index if exists public.questions_source_created;
create index questions_source_created on public.questions (source_url, created_at desc);
