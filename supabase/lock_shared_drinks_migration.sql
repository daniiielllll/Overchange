-- Stops users writing to the shared list directly. The app adds rows through submit_drinks,
-- which runs with its own rights and is not affected. Safe to rerun.
begin;
revoke insert, update, delete on public.shared_drinks from public, anon, authenticated;
drop policy if exists "add shared drinks" on public.shared_drinks;
drop policy if exists drinks_add on public.shared_drinks;
commit;
