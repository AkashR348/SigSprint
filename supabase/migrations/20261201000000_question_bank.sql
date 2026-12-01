-- The shared question bank. The app reads published questions with the publishable key;
-- only the generate function, with the service role, writes.

create table public.generation_batches (
  id uuid primary key,
  domain text not null check (domain in ('medications', 'federal', 'safety', 'orderEntry')),
  provider text not null,
  writer_model text not null,
  checker_model text not null,
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  passages integer not null default 0,
  sources_unavailable integer not null default 0,
  drafts integer not null default 0,
  kept integer not null default 0,
  -- Why each dropped draft was dropped, as {"reason": count}.
  dropped jsonb not null default '{}'::jsonb,
  input_tokens integer not null default 0,
  output_tokens integer not null default 0,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  domain text not null check (domain in ('medications', 'federal', 'safety', 'orderEntry')),
  stem text not null check (length(stem) between 15 and 400),
  choices jsonb not null check (jsonb_typeof(choices) = 'array' and jsonb_array_length(choices) = 4),
  answer smallint not null check (answer between 0 and 3),
  explanation text not null check (length(explanation) between 1 and 600),
  source_title text not null,
  source_url text not null check (source_url like 'https://%'),
  -- The edition fetched: a label's version and date, or the date the eCFR was current to.
  source_version text,
  -- The line of the source the answer rests on, word for word.
  quote text not null,
  -- pending: waiting to be read against its source. Only published rows reach the app.
  status text not null default 'pending' check (status in ('pending', 'published', 'retired')),
  batch_id uuid not null references public.generation_batches (id),
  -- Letters and digits only, so the same question reworded by punctuation or case is refused.
  stem_key text generated always as (lower(regexp_replace(stem, '[^a-zA-Z0-9]+', '', 'g'))) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint questions_stem_key_unique unique (stem_key)
);

create index questions_domain_status on public.questions (domain, status);
create index questions_updated_at on public.questions (updated_at);

create function public.touch_updated_at() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

revoke execute on function public.touch_updated_at() from public, anon, authenticated;

create trigger questions_touch before update on public.questions
for each row execute function public.touch_updated_at();

alter table public.questions enable row level security;
alter table public.generation_batches enable row level security;

-- The app's key may read published questions and nothing else. No policy on batches: no access.
revoke all on public.questions from anon, authenticated;
revoke all on public.generation_batches from anon, authenticated;
grant select on public.questions to anon, authenticated;

create policy "published questions are public" on public.questions
for select to anon, authenticated
using (status = 'published');
