-- Overcharge Stage 10: optional online friends (Supabase Free). Safe to run again.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 30),
  friend_code text not null unique check (friend_code ~ '^OVC-[A-Z0-9]{4}([A-Z0-9]{4})?$'),
  theme_accent text check (char_length(theme_accent) <= 32),
  updated_at timestamptz not null default now()
);

-- The app makes 8-character codes; older accounts keep their 4. Also updates an existing table.
alter table public.profiles drop constraint if exists profiles_friend_code_check;
alter table public.profiles add constraint profiles_friend_code_check
  check (friend_code ~ '^OVC-[A-Z0-9]{4}([A-Z0-9]{4})?$');

create table if not exists public.friendships (
  pair_id text primary key,
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  updated_at timestamptz not null default now(),
  check (user_a < user_b),
  check (pair_id = user_a::text || '_' || user_b::text),
  check (requester_id in (user_a, user_b))
);
create index if not exists friendships_user_a on public.friendships (user_a);
create index if not exists friendships_user_b on public.friendships (user_b);

-- payload is buildFriendSnapshot() output; only its keys are accepted.
create table if not exists public.snapshots (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  payload jsonb not null check (
    jsonb_typeof(payload) = 'object'
    and octet_length(payload::text) < 65536
    and payload - array['v','friendId','nickname','lastUpdated','currency','all',
                        'recent','brands','flavourCount','flavours','month','fresh'] = '{}'::jsonb
  ),
  payload_hash text not null check (payload_hash ~ '^[0-9a-f]{64}$'),
  updated_at timestamptz not null default now()
);

create table if not exists public.shared_packs (
  code text primary key
    default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))
    check (code ~ '^[A-Z0-9]{8}$'),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('theme', 'barcode_pack')),
  title text not null check (char_length(title) between 1 and 60),
  payload jsonb not null check (octet_length(payload::text) < 65536),
  updated_at timestamptz not null default now()
);
create index if not exists shared_packs_owner on public.shared_packs (owner_id);

create table if not exists public.keep_alive (
  id int primary key check (id = 1),
  pinged_at timestamptz not null default now()
);
insert into public.keep_alive (id) values (1) on conflict (id) do nothing;

-- Server-side timestamps
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','friendships','snapshots','shared_packs'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before update on public.%I
                    for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- Helpers (SECURITY DEFINER)
create or replace function public.are_friends(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.user_a = auth.uid() and f.user_b = p_other)
        or (f.user_b = auth.uid() and f.user_a = p_other)))
$$;

create or replace function public.has_friendship_link(p_other uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where (f.user_a = auth.uid() and f.user_b = p_other)
       or (f.user_b = auth.uid() and f.user_a = p_other))
$$;

create or replace function public.lookup_friend_by_code(p_code text)
returns table (id uuid, display_name text, friend_code text, theme_accent text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.display_name, p.friend_code, p.theme_accent
  from public.profiles p
  where auth.uid() is not null
    and p.friend_code = upper(trim(p_code))
    and p.id <> auth.uid()
$$;

create or replace function public.get_shared_pack(p_code text)
returns table (code text, kind text, title text, payload jsonb, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.code, s.kind, s.title, s.payload, s.updated_at
  from public.shared_packs s
  where auth.uid() is not null and s.code = upper(trim(p_code))
$$;

create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();  -- cascades to every table above
end $$;

revoke all on function
  public.are_friends(uuid), public.has_friendship_link(uuid),
  public.lookup_friend_by_code(text), public.get_shared_pack(text),
  public.delete_my_account()
from public, anon;
grant execute on function
  public.are_friends(uuid), public.has_friendship_link(uuid),
  public.lookup_friend_by_code(text), public.get_shared_pack(text),
  public.delete_my_account()
to authenticated;

-- Table grants
revoke all on public.profiles, public.friendships, public.snapshots,
  public.shared_packs, public.keep_alive from public, anon, authenticated;

grant select, insert on public.profiles to authenticated;
grant update (display_name, theme_accent, updated_at) on public.profiles to authenticated;
grant select, insert, delete on public.friendships to authenticated;
grant update (status, updated_at) on public.friendships to authenticated;
grant select, insert, update, delete on public.snapshots, public.shared_packs to authenticated;
grant select, insert, update on public.keep_alive to service_role;

-- Row level security
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.snapshots enable row level security;
alter table public.shared_packs enable row level security;
alter table public.keep_alive enable row level security;  -- no policies on purpose

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.has_friendship_link(id));
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert to authenticated
  with check (id = auth.uid());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists friendships_select on public.friendships;
create policy friendships_select on public.friendships for select to authenticated
  using (auth.uid() in (user_a, user_b));
drop policy if exists friendships_insert on public.friendships;
create policy friendships_insert on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and auth.uid() in (user_a, user_b) and status = 'pending');
drop policy if exists friendships_accept on public.friendships;
create policy friendships_accept on public.friendships for update to authenticated
  using (auth.uid() in (user_a, user_b) and auth.uid() <> requester_id and status = 'pending')
  with check (auth.uid() in (user_a, user_b) and auth.uid() <> requester_id and status = 'accepted');
drop policy if exists friendships_delete on public.friendships;
create policy friendships_delete on public.friendships for delete to authenticated
  using (auth.uid() in (user_a, user_b));

drop policy if exists snapshots_select on public.snapshots;
create policy snapshots_select on public.snapshots for select to authenticated
  using (user_id = auth.uid() or public.are_friends(user_id));
drop policy if exists snapshots_insert on public.snapshots;
create policy snapshots_insert on public.snapshots for insert to authenticated
  with check (user_id = auth.uid());
drop policy if exists snapshots_update on public.snapshots;
create policy snapshots_update on public.snapshots for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists snapshots_delete on public.snapshots;
create policy snapshots_delete on public.snapshots for delete to authenticated
  using (user_id = auth.uid());

drop policy if exists shared_packs_owner on public.shared_packs;
create policy shared_packs_owner on public.shared_packs for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
