-- Several cans on one barcode (limited editions reuse them).
-- Only adds things: shared_drinks and submit_drinks stay as they are. Safe to rerun.
create table if not exists public.shared_editions (
  code text not null check (code ~ '^([0-9]{8}|[0-9]{12,14})$'),
  brand text not null check (char_length(brand) between 1 and 60),
  flavour text not null default '' check (char_length(flavour) <= 60),
  ml int not null check (ml between 50 and 1000),
  mg int not null check (mg between 1 and 500),
  zero boolean,
  owner text not null,
  added_at timestamptz not null default now()
);
create unique index if not exists shared_editions_one on public.shared_editions (code, lower(brand), lower(flavour));
alter table public.shared_editions enable row level security;
revoke all on public.shared_editions from anon, authenticated;
-- who added a row stays private
grant select (code, brand, flavour, ml, mg, zero) on public.shared_editions to anon, authenticated;
drop policy if exists "read shared editions" on public.shared_editions;
create policy "read shared editions" on public.shared_editions for select to anon, authenticated using (true);

create or replace function public.submit_editions(items jsonb, device text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  h json := nullif(current_setting('request.headers', true), '')::json;
  my_ip text := md5(coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1), 'unknown'));
  me text; i jsonb; c text; b text; f text; v int; m int; z boolean; st text; d int; digits int; res jsonb := '[]';
begin
  if coalesce(length(device), 0) < 16 or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 50 then
    raise exception 'bad request';
  end if;
  me := coalesce('u:' || auth.uid()::text, 'd:' || md5(device));
  for i in select * from jsonb_array_elements(items) loop
    st := 'rejected';
    begin
      c := i->>'code';
      b := btrim(i->>'brand'); f := btrim(coalesce(i->>'flavour', ''));
      v := (i->>'ml')::int; m := (i->>'mg')::int; z := (i->>'zero')::boolean;
      if c ~ '^([0-9]{8}|[0-9]{12,14})$' then
        digits := length(c);
        select sum(substr(c, digits - n, 1)::int * case when n % 2 = 1 then 3 else 1 end) into d from generate_series(1, digits - 1) n;
        if (10 - d % 10) % 10 = right(c, 1)::int
          and char_length(b) between 1 and 60 and b ~ '[[:alpha:]]' and char_length(f) <= 60
          and (b || ' ' || f) !~* '(https?:|www\.|[<>{}]|[[:cntrl:]])'
          and v between 50 and 1000 and m between 1 and 500 and m * 100.0 / v <= 400
        then
          perform pg_advisory_xact_lock(hashtext(c));
          if exists (select 1 from shared_editions where code = c and lower(brand) = lower(b) and lower(flavour) = lower(f)) then
            st := 'same';
          elsif (select count(*) from drink_events where ip = my_ip) >= 200 then
            st := 'limited';
          elsif (select count(*) from shared_editions where code = c) >= 8 then
            st := 'full';
          else
            -- the can already listed under this barcode is kept as one of the choices
            insert into shared_editions (code, brand, flavour, ml, mg, zero, owner)
              select s.code, s.brand, s.flavour, s.ml, s.mg, s.zero, 'listed' from shared_drinks s where s.code = c
              on conflict do nothing;
            insert into shared_editions (code, brand, flavour, ml, mg, zero, owner)
              values (c, b, f, v, m, z, me) on conflict do nothing;
            insert into drink_events (ip) values (my_ip);
            st := 'added';
          end if;
        end if;
      end if;
    exception when others then st := 'rejected';
    end;
    res := res || to_jsonb(st);
  end loop;
  return res;
end $$;
revoke all on function public.submit_editions(jsonb, text) from public;
grant execute on function public.submit_editions(jsonb, text) to anon, authenticated;
