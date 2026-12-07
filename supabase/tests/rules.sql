-- What the app's key can and cannot do, after every migration. Any line that fails stops the run.

-- Runs `query` as `role`: the rows it reached, or 'refused' when the role lacks the privilege.
create function pg_temp.as_role(role text, query text) returns text
language plpgsql as $$
declare
  reached bigint;
begin
  execute format('set local role %I', role);
  begin
    execute query;
    get diagnostics reached = row_count;
    reset role;
    return reached::text;
  exception when insufficient_privilege then
    reset role;
    return 'refused';
  end;
end;
$$;

create function pg_temp.expect(what text, got text, wanted text) returns void
language plpgsql as $$
begin
  if got is distinct from wanted then
    raise exception '%: got %, wanted %', what, got, wanted;
  end if;
end;
$$;

insert into public.generation_batches (id, domain, provider, writer_model, checker_model)
values ('00000000-0000-4000-8000-000000000001', 'federal', 'anthropic', 'writer', 'checker');

insert into public.questions (domain, stem, choices, answer, explanation, source_title, source_url, quote, batch_id, status)
select 'federal', 'How long must an executed DEA Form 222 be kept? ' || status, '["1 year", "2 years", "5 years", "7 years"]', 1,
       'Two years.', '21 CFR Part 1305', 'https://www.ecfr.gov/current/title-21/chapter-II/part-1305', 'for 2 years',
       '00000000-0000-4000-8000-000000000001', status
from unnest(array['pending', 'published', 'retired']) as status;

-- A table a later migration adds, with no grant of its own.
create table public.added_later (id integer primary key);
create function public.added_later_too() returns integer language sql as 'select 1';

do $$
declare
  app text;
  downloaded constant text := 'id, domain, stem, choices, answer, explanation, source_title, source_url';
  new_row constant text := $q$insert into public.questions (domain, stem, choices, answer, explanation, source_title, source_url, quote, batch_id)
    values ('federal', 'A question the app''s key tries to add?', '["a", "b", "c", "d"]', 0, 'e', 't', 'https://www.ecfr.gov/x', 'q', '00000000-0000-4000-8000-000000000001')$q$;
begin
  foreach app in array array['anon', 'authenticated'] loop
    perform pg_temp.expect(app || ' downloads published rows only',
      pg_temp.as_role(app, format('select %s from public.questions order by id', downloaded)), '1');
    perform pg_temp.expect(app || ' asks what the bank holds',
      pg_temp.as_role(app, $q$select updated_at from public.questions where status = 'published' order by updated_at desc limit 1$q$), '1');
    perform pg_temp.expect(app || ' counts published rows',
      pg_temp.as_role(app, $q$select count(*) from public.questions where status = 'published'$q$), '1');
    perform pg_temp.expect(app || ' finds no pending row by asking for one',
      pg_temp.as_role(app, $q$select id from public.questions where status = 'pending'$q$), '0');
    perform pg_temp.expect(app || ' reads every column',
      pg_temp.as_role(app, 'select * from public.questions'), 'refused');
    perform pg_temp.expect(app || ' reads the quote',
      pg_temp.as_role(app, 'select quote from public.questions'), 'refused');
    perform pg_temp.expect(app || ' reads the batch a question came from',
      pg_temp.as_role(app, 'select batch_id from public.questions'), 'refused');
    perform pg_temp.expect(app || ' reads the batches',
      pg_temp.as_role(app, 'select id from public.generation_batches'), 'refused');
    perform pg_temp.expect(app || ' adds a question', pg_temp.as_role(app, new_row), 'refused');
    perform pg_temp.expect(app || ' publishes',
      pg_temp.as_role(app, $q$update public.questions set status = 'published'$q$), 'refused');
    perform pg_temp.expect(app || ' deletes',
      pg_temp.as_role(app, 'delete from public.questions'), 'refused');
    perform pg_temp.expect(app || ' empties the table',
      pg_temp.as_role(app, 'truncate public.questions'), 'refused');
    perform pg_temp.expect(app || ' calls the trigger function',
      pg_temp.as_role(app, 'select public.touch_updated_at()'), 'refused');
    perform pg_temp.expect(app || ' reads a table added later',
      pg_temp.as_role(app, 'select id from public.added_later'), 'refused');
    perform pg_temp.expect(app || ' calls a function added later',
      pg_temp.as_role(app, 'select public.added_later_too()'), 'refused');
  end loop;

  -- The generate function's role is not held back by any of it.
  perform pg_temp.expect('service_role reads every row', pg_temp.as_role('service_role', 'select * from public.questions'), '3');
  perform pg_temp.expect('service_role adds a question', pg_temp.as_role('service_role', new_row), '1');

  if not (select bool_and(relrowsecurity) from pg_class where oid in ('public.questions'::regclass, 'public.generation_batches'::regclass)) then
    raise exception 'row level security is off on a bank table';
  end if;
end;
$$;

-- A new question is pending, whoever adds it.
do $$
begin
  if (select status from public.questions where stem like 'A question the app''s key%') <> 'pending' then
    raise exception 'a new question did not start pending';
  end if;
end;
$$;

-- A source on each primary site is stored.
insert into public.questions (domain, stem, choices, answer, explanation, source_title, source_url, quote, batch_id)
select 'safety', 'A question whose source is on ' || host || '?', '["a", "b", "c", "d"]', 0, 'e', 't', 'https://' || host || '/x', 'q',
       '00000000-0000-4000-8000-000000000001'
from unnest(array['dailymed.nlm.nih.gov', 'www.ecfr.gov', 'www.fda.gov', 'www.cdc.gov']) as host;

-- A source on any other site is refused by the table itself.
do $$
begin
  insert into public.questions (domain, stem, choices, answer, explanation, source_title, source_url, quote, batch_id)
  values ('federal', 'A question from another site entirely?', '["a", "b", "c", "d"]', 0, 'e', 't',
          'https://www.ecfr.gov.example.com/x', 'q', '00000000-0000-4000-8000-000000000001');
  raise exception 'a source on another site was stored';
exception when check_violation then
  null;
end;
$$;
