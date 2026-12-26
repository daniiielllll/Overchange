create table if not exists public.friend_pings (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('get_drink','look_what_i_got','want_one')),
  flavour_key text, brand_key text, flavour_name text, brand_name text,
  price numeric, currency text, rating numeric,
  note text check (char_length(note) <= 100),
  reply text check (reply in ('yes','no','later','nice','want_to_try')),
  status text not null default 'open' check (status in ('open','replied','seen')),
  created_at timestamptz not null default now(),
  replied_at timestamptz,
  expires_at timestamptz not null default now() + interval '48 hours',
  check (sender_id <> recipient_id),
  check (kind = 'get_drink' or flavour_key is not null),
  check (status <> 'replied' or reply is not null)
);
create index if not exists friend_pings_recipient on public.friend_pings (recipient_id, created_at desc);
create index if not exists friend_pings_sender on public.friend_pings (sender_id, created_at desc);
alter table public.friend_pings enable row level security;

drop policy if exists pings_select on public.friend_pings;
create policy pings_select on public.friend_pings for select to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));
drop policy if exists pings_delete on public.friend_pings;
create policy pings_delete on public.friend_pings for delete to authenticated
  using ((select auth.uid()) in (sender_id, recipient_id));
drop policy if exists pings_insert on public.friend_pings;
create policy pings_insert on public.friend_pings for insert to authenticated
  with check (sender_id = (select auth.uid()) and reply is null and status = 'open'
    and replied_at is null and public.are_friends(recipient_id));
drop policy if exists pings_update on public.friend_pings;
create policy pings_update on public.friend_pings for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()) and status in ('replied','seen'));

revoke all on public.friend_pings from anon;
grant select, insert, delete on public.friend_pings to authenticated;
revoke update on public.friend_pings from authenticated;
grant update (reply, status, replied_at) on public.friend_pings to authenticated;

do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime'
      and schemaname = 'public' and tablename = 'friend_pings') then
    alter publication supabase_realtime add table public.friend_pings;
  end if;
end $$;
