-- Lets the keep-alive job use the public key. It can only refresh one timestamp.
create or replace function public.keep_alive_ping()
returns void language sql volatile security definer set search_path = '' as $$
  update public.keep_alive set pinged_at = now() where id = 1
$$;
revoke all on function public.keep_alive_ping() from public;
grant execute on function public.keep_alive_ping() to anon;
