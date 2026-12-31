-- Read-only. Paste into the Supabase SQL editor and run. It returns one cell holding the
-- live definitions of the public schema (no row data). Save it as supabase/live_schema.sql.
with parts(ord, name, ddl) as (
  select 1, c.relname, format('-- table %s (row security: %s)%s%s', c.relname, c.relrowsecurity, E'\n',
    (select string_agg(format('--   %s %s%s%s', a.attname, format_type(a.atttypid, a.atttypmod),
        case when a.attnotnull then ' not null' else '' end,
        coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '')), E'\n' order by a.attnum)
     from pg_attribute a left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped))
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
  union all
  select 2, c.conrelid::regclass::text || c.conname,
    format('alter table %s add constraint %I %s;', c.conrelid::regclass, c.conname, pg_get_constraintdef(c.oid))
  from pg_constraint c where c.connamespace = 'public'::regnamespace and c.conrelid <> 0
  union all
  select 3, indexname, indexdef || ';' from pg_indexes where schemaname = 'public'
  union all
  select 4, p.proname, pg_get_functiondef(p.oid) || ';'
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
    and not exists (select 1 from pg_depend x where x.objid = p.oid and x.deptype = 'e')
  union all
  select 5, tablename || policyname, format('create policy %I on public.%I for %s to %s%s%s;',
    policyname, tablename, cmd, array_to_string(roles, ', '),
    coalesce(' using (' || qual || ')', ''), coalesce(' with check (' || with_check || ')', ''))
  from pg_policies where schemaname = 'public'
  union all
  select 6, t.tgname, pg_get_triggerdef(t.oid) || ';'
  from pg_trigger t join pg_class c on c.oid = t.tgrelid
  where c.relnamespace = 'public'::regnamespace and not t.tgisinternal
  union all
  select 7, table_name || grantee, format('grant %s on public.%I to %s;',
    string_agg(privilege_type, ', ' order by privilege_type), table_name, grantee)
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
  group by table_name, grantee
  union all
  select 8, table_name || grantee || privilege_type, format('grant %s (%s) on public.%I to %s;',
    privilege_type, string_agg(column_name, ', ' order by column_name), table_name, grantee)
  from information_schema.column_privileges cp
  where table_schema = 'public' and grantee in ('anon', 'authenticated', 'service_role')
    and not exists (select 1 from information_schema.role_table_grants g where g.table_schema = 'public'
      and g.table_name = cp.table_name and g.grantee = cp.grantee and g.privilege_type = cp.privilege_type)
  group by table_name, grantee, privilege_type
  union all
  select 9, p.proname || r.role, format('grant execute on function %s to %s;', p.oid::regprocedure, r.role)
  from pg_proc p, (values ('anon'), ('authenticated'), ('service_role')) r(role)
  where p.pronamespace = 'public'::regnamespace and p.prokind = 'f'
    and has_function_privilege(r.role, p.oid, 'execute')
)
select string_agg(ddl, E'\n\n' order by ord, name) as live_schema from parts;
