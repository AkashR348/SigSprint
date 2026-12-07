-- The app's daily download reads published rows in id order; this keeps it off the pending and retired ones.
create index questions_published_id on public.questions (id) where status = 'published';
