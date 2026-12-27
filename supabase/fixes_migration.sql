-- Run last, after the other migration files. Safe to run again.
begin;
alter table public.push_devices add column if not exists lang text not null default 'en';
update public.push_devices set tz = 'UTC' where tz not in (select name from pg_timezone_names);
revoke insert, update on public.push_devices from authenticated;
drop function if exists public.register_device(text, text, text, date, boolean);
create or replace function public.register_device(p_token text, p_kind text, p_tz text, p_last_day date, p_remind boolean, p_lang text default 'en')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform now() at time zone p_tz; -- raises on an unknown zone
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = p_tz) then raise exception 'bad timezone'; end if;
  if p_kind = 'web' and coalesce(p_token::jsonb ->> 'endpoint', '') !~
     '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
  then raise exception 'unknown push service'; end if;
  insert into public.push_devices (token, user_id, kind, tz, last_day, remind, lang)
  values (p_token, auth.uid(), p_kind, p_tz, p_last_day, p_remind, case when p_lang = 'ro' then 'ro' else 'en' end)
  on conflict (token) do update set user_id = excluded.user_id, tz = excluded.tz,
    last_day = excluded.last_day, remind = excluded.remind, lang = excluded.lang;
end $$;
revoke all on function public.register_device(text, text, text, date, boolean, text) from public, anon;
grant execute on function public.register_device(text, text, text, date, boolean, text) to authenticated;

create or replace function public.limit_pings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.sender_id::text));
  if (select count(*) from public.friend_pings where sender_id = new.sender_id
      and created_at > now() - interval '1 hour') >= 20
  then raise exception 'Too many pings. Try again later.'; end if;
  delete from public.friend_pings where expires_at < now();
  return new;
end $$;
drop trigger if exists limit_pings on public.friend_pings;
create trigger limit_pings before insert on public.friend_pings for each row execute function public.limit_pings();

drop policy if exists pings_update on public.friend_pings;
create policy pings_update on public.friend_pings for update to authenticated
  using (recipient_id = (select auth.uid()) and status = 'open' and expires_at > now())
  with check (recipient_id = (select auth.uid()) and status in ('replied', 'seen'));
commit;
