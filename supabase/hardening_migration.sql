-- Run AFTER schema.sql and friend_pings_migration.sql. Safe to run again.
-- Re-running either of those files restores the old functions and policies, so run this again afterwards.
begin;

-- Per-account rate limit for code lookups. No grants: only the functions below touch it.
create table if not exists public.rpc_hits (
  user_id uuid not null references auth.users (id) on delete cascade,
  fn text not null,
  at timestamptz not null default now()
);
create index if not exists rpc_hits_recent on public.rpc_hits (user_id, fn, at);
alter table public.rpc_hits enable row level security;
revoke all on public.rpc_hits from public, anon, authenticated;

create or replace function public.check_rate(p_fn text)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext(me::text || p_fn)); -- parallel calls cannot slip past
  delete from public.rpc_hits h where h.user_id = me and h.at < now() - interval '1 hour';
  if (select count(*) from public.rpc_hits h where h.user_id = me and h.fn = p_fn) >= 30 then
    raise exception 'Too many lookups. Try again later.';
  end if;
  insert into public.rpc_hits (user_id, fn) values (me, p_fn);
end $$;
revoke all on function public.check_rate(text) from public, anon, authenticated;

create or replace function public.lookup_friend_by_code(p_code text)
returns table (id uuid, display_name text, friend_code text, theme_accent text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.check_rate('friend');
  return query select p.id, p.display_name, p.friend_code, p.theme_accent
    from public.profiles p
    where p.friend_code = upper(trim(p_code)) and p.id <> auth.uid();
end $$;

create or replace function public.get_shared_pack(p_code text)
returns table (code text, kind text, title text, payload jsonb, updated_at timestamptz)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform public.check_rate('pack');
  return query select s.code, s.kind, s.title, s.payload, s.updated_at
    from public.shared_packs s where s.code = upper(trim(p_code));
end $$;

-- Ping limits. NOT VALID: new writes are checked, old rows are left to expire.
alter table public.friend_pings drop constraint if exists pings_limits;
alter table public.friend_pings add constraint pings_limits check (
  coalesce(char_length(flavour_key), 0) <= 200
  and coalesce(char_length(brand_key), 0) <= 80
  and coalesce(char_length(flavour_name), 0) <= 60
  and coalesce(char_length(brand_name), 0) <= 60
  and (currency is null or currency in ('lei', '€', '$', '£', 'Ft'))
  and (price is null or (price >= 0 and price <= 1000000))
  and (rating is null or (rating >= 0 and rating <= 10))
  and expires_at <= created_at + interval '48 hours'
) not valid;

-- Senders cannot choose id, status or timestamps.
revoke insert on public.friend_pings from authenticated;
grant insert (sender_id, recipient_id, kind, flavour_key, brand_key, flavour_name,
              brand_name, price, currency, rating, note) on public.friend_pings to authenticated;

-- A ping can be answered or dismissed once.
drop policy if exists pings_update on public.friend_pings;
create policy pings_update on public.friend_pings for update to authenticated
  using (recipient_id = (select auth.uid()) and status = 'open')
  with check (recipient_id = (select auth.uid()) and status in ('replied', 'seen'));

-- Shared pack shape.
alter table public.shared_packs drop constraint if exists shared_packs_shape;
alter table public.shared_packs add constraint shared_packs_shape check (
  coalesce(case kind
    when 'theme' then jsonb_typeof(payload -> 'code') = 'string'
      and payload - array['code'] = '{}'::jsonb
    when 'barcode_pack' then jsonb_typeof(payload -> 'barcodes') = 'array'
      and payload - array['version', 'packName', 'region', 'author', 'barcodes'] = '{}'::jsonb
  end, false)
) not valid;

commit;
