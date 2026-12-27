create table if not exists public.push_devices (
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('fcm','web')),
  tz text not null default 'UTC',
  last_day date,
  remind boolean not null default false,
  reminded_on date
);
alter table public.push_devices enable row level security;
create policy push_own on public.push_devices for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.push_devices from anon;

create or replace function public.register_device(p_token text, p_kind text, p_tz text, p_last_day date, p_remind boolean)
returns void language sql security definer set search_path = '' as $$
  insert into public.push_devices (token, user_id, kind, tz, last_day, remind)
  values (p_token, auth.uid(), p_kind, p_tz, p_last_day, p_remind)
  on conflict (token) do update set user_id = excluded.user_id, tz = excluded.tz, last_day = excluded.last_day, remind = excluded.remind;
$$;
revoke all on function public.register_device from public, anon;
grant execute on function public.register_device to authenticated;

/* Marks and returns devices whose streak ends tonight (19:00 local). */
create or replace function public.due_reminders()
returns setof public.push_devices language sql security definer set search_path = '' as $$
  update public.push_devices set reminded_on = (now() at time zone tz)::date
  where remind and extract(hour from now() at time zone tz) = 19
    and last_day = (now() at time zone tz)::date - 1
    and reminded_on is distinct from (now() at time zone tz)::date
  returning *;
$$;
revoke all on function public.due_reminders from public, anon, authenticated;
grant execute on function public.due_reminders to service_role;

grant select, delete on public.push_devices to service_role, authenticated;
grant select on public.profiles to service_role;
grant select, update on public.friend_pings to service_role;
