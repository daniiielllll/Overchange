-- Shared barcode list: everyone reads it, signed-in users add to it. Safe to rerun.
create table if not exists public.shared_drinks (
  code text primary key check (code ~ '^(\d{8}|\d{12,14})$'),
  brand text not null check (char_length(brand) between 1 and 60),
  flavour text not null default '' check (char_length(flavour) <= 60),
  ml int not null check (ml between 50 and 1000),
  mg int not null check (mg between 1 and 500),
  zero boolean
);
alter table public.shared_drinks enable row level security;
revoke all on public.shared_drinks from anon, authenticated;
grant select on public.shared_drinks to anon, authenticated;
grant insert on public.shared_drinks to authenticated;
drop policy if exists "read shared drinks" on public.shared_drinks;
create policy "read shared drinks" on public.shared_drinks for select to anon, authenticated using (true);
drop policy if exists "add shared drinks" on public.shared_drinks;
create policy "add shared drinks" on public.shared_drinks for insert to authenticated with check (true);
