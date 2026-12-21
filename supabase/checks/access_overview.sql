-- Read-only. Shows who may do what. Contains no visitor data.
-- Run it before and after 20261222091000_close_open_access.sql and compare.
select 'policy' as kind, schemaname || '.' || tablename as object, policyname as name, cmd as action,
       array_to_string(roles, ',') as roles, coalesce(qual, '') as using_rule, coalesce(with_check, '') as check_rule
from pg_policies where schemaname in ('public', 'storage')
union all
select 'table without RLS', n.nspname || '.' || c.relname, '', '', '', '', ''
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
union all
select 'privileged function open to visitors', 'public.' || p.proname, pg_get_function_identity_arguments(p.oid), 'EXECUTE',
       concat_ws(',', case when has_function_privilege('anon', p.oid, 'execute') then 'anon' end,
                      case when has_function_privilege('authenticated', p.oid, 'execute') then 'authenticated' end), '', ''
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
order by 1, 2, 3;
