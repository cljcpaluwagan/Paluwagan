-- READ-ONLY security checks. Paste into Supabase > SQL Editor and read each result. Nothing here changes data.

-- 1) Tables in `public` WITHOUT row level security  -> expected: no rows
select c.relname as table_without_rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;

-- 2) What the logged-OUT (anon) role can touch -> expected: only app_releases (select) so a forced update can show before login
select table_name, privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' order by 1, 2;

-- 3) Functions the logged-OUT role can run -> expected: no rows (every RPC needs a signed-in user)
select p.proname, pg_get_function_identity_arguments(p.oid) as args
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute');

-- 4) SECURITY DEFINER functions WITHOUT a fixed search_path -> expected: no rows
select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');

-- 5) Views (security_invoker = false means the view bypasses RLS on purpose) -> expected: public_settings, public_reviews
select c.relname, c.reloptions from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'v';

-- 6) Every policy
select tablename, policyname, cmd, roles, qual from pg_policies where schemaname = 'public' order by tablename, policyname;

-- 7) Storage buckets -> menu-images public (photos), user-uploads PRIVATE
select id, public, file_size_limit, allowed_mime_types from storage.buckets;

-- 8) Who is an admin? -> should be only people you trust
select id, full_name, mobile, created_at from public.profiles where role = 'admin';

-- 9) Published update links (apk_url must be a github.com release download you control)
select * from public.app_releases;
