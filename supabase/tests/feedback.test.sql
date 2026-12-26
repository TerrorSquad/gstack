begin;
create extension if not exists pgtap;
select plan(3);

-- a report can carry a picture, so one person must not be able to fill the database with them
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000f', 'f@t.test');
update public.profiles set role = 'member' where id = '00000000-0000-0000-0000-00000000000f';
create temp table me as select id, tenant_id from public.profiles where id = '00000000-0000-0000-0000-00000000000f';

insert into public.feedback (tenant_id, user_id, message, created_at)
  select tenant_id, id, 'n' || i, now() - interval '2 days' from me, generate_series(1, 20) as i;
select is((select count(*)::int from public.feedback where user_id = (select id from me) and created_at > now() - interval '1 minute'),
  20, 'the database says when a report was sent, not the sender');
select throws_ok($$insert into public.feedback (tenant_id, user_id, message) select tenant_id, id, 'one more' from me$$,
  'PT429', null, 'a person sends at most 20 a day');
update public.profiles set role = 'admin' where id = (select id from me);
select lives_ok($$insert into public.feedback (tenant_id, user_id, message) select tenant_id, id, 'mine' from me$$,
  'an admin is not held to it');

select * from finish();
rollback;
