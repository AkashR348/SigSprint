-- Read-only, for the live bank: rows not retired that hold a character the phone refuses (UNSEEN in check.ts). Expect none.
with unseen as (select '[\u0001-\u0008\u000B-\u001F\u007F-\u009F\u00AD\u034F\u0600-\u0605\u061C\u06DD\u070F\u08E2\u115F\u1160\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF\uFFA0\uFFF9-\uFFFB\U0001D173-\U0001D17A\U000E0000-\U000E007F]' as class)
select q.id, q.status from questions q, unseen
where q.status <> 'retired'
  and (q.stem ~ class or q.explanation ~ class or q.source_title ~ class or q.source_url ~ class
       or exists (select 1 from jsonb_array_elements_text(q.choices) as choice where choice ~ class));
