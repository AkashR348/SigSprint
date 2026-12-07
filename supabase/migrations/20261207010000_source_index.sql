-- Each batch lists what the bank holds from a source, newest first, leaving out the retired.
create index questions_source_created on public.questions (source_url, created_at desc) where status <> 'retired';
