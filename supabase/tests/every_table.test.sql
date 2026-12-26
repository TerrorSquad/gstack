begin;
create extension if not exists pgtap;
select plan(8);

-- what a new table or function gets wrong without anyone noticing
select is(
  (select array_agg(c.relname::text order by c.relname) from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and not c.relrowsecurity),
  null, 'every table has row level security: without it the public key reads and writes all of it');
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prosecdef
      and not exists (select 1 from unnest(p.proconfig) as s where s like 'search_path=%')),
  null, 'every security definer function sets its search_path');

-- row level security does not cover emptying a table, or hanging a trigger or a foreign key on it
create table public.just_made (id int);
select is(
  (select array_agg(distinct table_name::text order by table_name::text) from information_schema.role_table_grants
    where table_schema = 'public' and grantee in ('anon', 'authenticated')
      and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES') and table_name <> 'just_made'),
  null, 'the public key and a session cannot truncate a table or add to it');
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'just_made' and grantee in ('anon', 'authenticated')
      and privilege_type in ('TRUNCATE', 'TRIGGER', 'REFERENCES')),
  0, 'nor a table made tomorrow');

-- the same limits the D1 routes hold (sets/d1/layer/server/api)
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000a', 'a@t.test');
create temp table me as select id, tenant_id from public.profiles where id = '00000000-0000-0000-0000-00000000000a';
select throws_ok($$insert into public.notes (tenant_id, user_id, title) select tenant_id, id, repeat('x', 201) from me$$,
  '23514', null, 'a note title is at most 200 characters');
select throws_ok($$insert into public.notes (tenant_id, user_id, title, body) select tenant_id, id, 't', repeat('x', 20001) from me$$,
  '23514', null, 'a note body is at most 20000');
select throws_ok($$insert into public.feedback (tenant_id, user_id, message) select tenant_id, id, repeat('x', 4001) from me$$,
  '23514', null, 'a feedback message is at most 4000');
select throws_ok($$insert into public.feedback (tenant_id, user_id, message, page) select tenant_id, id, 'm', repeat('x', 501) from me$$,
  '23514', null, 'the page it was sent from is at most 500');

select * from finish();
rollback;
