-- One-time: puts Gina (Cashier) back to the password on the list, RGahSE32, and makes the app ask her to choose her own at first login.
-- Needs the 'extensions' schema for crypt()/gen_salt() like the seed script. Run it in the Supabase SQL editor.
do $$
declare v_domain text := 'paluwagan.app'; uid uuid;   -- change if you set VITE_LOGIN_DOMAIN
begin
  perform set_config('search_path', 'public, extensions, auth', true);
  select id into uid from auth.users where lower(email) = 'gina@' || v_domain;
  if uid is null then raise exception 'No login with username gina found.'; end if;
  update auth.users set encrypted_password = crypt('RGahSE32', gen_salt('bf')), updated_at = now() where id = uid;
  update profiles set must_change_password = true where id = uid;
  update password_reset_requests set status = 'DONE' where user_id = uid and status = 'PENDING';
end $$;
