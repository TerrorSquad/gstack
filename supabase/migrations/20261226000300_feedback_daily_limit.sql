-- Users write reports to the table directly, each with a picture up to 700 kB, so the database holds the limit.
create function public.feedback_daily_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- a sender's own date would step around the count below
  new.created_at := now();
  if (select role from public.profiles where id = new.user_id) is distinct from 'admin'
    and (select count(*) from public.feedback
      where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
    -- PT429: the data API answers with status 429
    raise sqlstate 'PT429' using message = 'feedback daily limit';
  end if;
  return new;
end;
$$;

create trigger feedback_daily_limit before insert on public.feedback
  for each row execute function public.feedback_daily_limit();
