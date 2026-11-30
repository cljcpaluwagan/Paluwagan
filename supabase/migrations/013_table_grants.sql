-- 013: fixes "permission denied for table profiles" at Register / Login.
-- Newer Supabase projects no longer give signed-in users read access to new tables automatically.
-- This gives SELECT only. Every table already has row-level security, so each person still sees only their own rows
-- (or everything, for staff). Writes still go ONLY through the checked functions.
-- Run AFTER 001-012. Safe to run again.

grant usage on schema public to anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
revoke all on all tables in schema public from anon;
grant update (title, logo_data, bg_data) on app_settings to authenticated;
grant execute on all functions in schema public to authenticated;   -- NOTE: 014 takes back the internal ones (demote_to_member, notify_role_change ...). Always run 014 after this file.
grant execute on function request_password_reset(text) to anon;

-- tables made later in this project get the same read access
alter default privileges in schema public grant select on tables to authenticated;
