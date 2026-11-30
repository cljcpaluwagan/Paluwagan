-- 014: SECURITY FIX. Run AFTER 013. Safe to run again.
-- 013 gave every logged-in user EXECUTE on ALL functions. That re-opened internal helpers that 011/012 had locked:
--   demote_to_member(uuid)   has no permission check: any member could turn the Admin or Cashier into an ordinary member.
--   notify_role_change(...)  lets any member write messages to anyone, skipping the rules in send_message().
--   audit(text, jsonb) lets any member write fake entries in the audit log.
--   make_temp_password(), limit_payment_rate(), must_be() are internal only.
-- These are only ever called by other checked functions (which run with their own rights), so locking them changes nothing in the app.
revoke all on function demote_to_member(uuid)            from public, anon, authenticated;
revoke all on function notify_role_change(uuid, text)    from public, anon, authenticated;
revoke all on function make_temp_password()              from public, anon, authenticated;
revoke all on function limit_payment_rate()              from public, anon, authenticated;
-- 001 said "nobody can forge audit entries"; 013 undid that. Put it back:
revoke all on function audit(text, jsonb)                from public, anon, authenticated;
revoke all on function must_be(app_role[])               from public, anon, authenticated;

-- From now on a NEW function is private until a migration grants it on purpose (no more "everything is callable").
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
