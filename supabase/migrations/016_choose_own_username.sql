-- 016: lets each member choose (and later change) THEIR OWN username, something easy to remember. Run after 014.
-- Only the signed-in person's own login is changed. Same private domain as before, so the password stays the same.
create or replace function change_my_username(p_username text) returns void language plpgsql security definer set search_path = public, auth as $$
declare u text := lower(trim(coalesce(p_username, ''))); old_email text; dom text; e text;
begin
  if auth.uid() is null or not has_access() then raise exception 'Not allowed'; end if;
  if u !~ '^[a-z0-9][a-z0-9._-]{2,19}$' then raise exception 'Username must be 3 to 20 letters or numbers (you may also use . _ -)'; end if;
  if u in ('admin', 'administrator', 'cashier', 'treasurer', 'paluwagan', 'system', 'support', 'root', 'staff', 'owner') then raise exception 'That username is reserved. Please choose another one.'; end if;
  select email into old_email from auth.users where id = auth.uid();
  if old_email is null then raise exception 'Not allowed'; end if;
  dom := split_part(old_email, '@', 2); e := u || '@' || dom;
  if e = lower(old_email) then return; end if;
  if exists (select 1 from auth.users where lower(email) = e and id <> auth.uid()) then raise exception 'That username is already taken. Please choose another one.'; end if;
  -- at most 5 changes a day, so nobody can hunt for other people's usernames
  if (select count(*) from audit_logs where user_id = auth.uid() and action = 'login.self_rename' and at > now() - interval '1 day') >= 5 then raise exception 'Too many changes today. Try again tomorrow.'; end if;
  update auth.users set email = e, updated_at = now() where id = auth.uid();
  update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(e)), updated_at = now() where user_id = auth.uid() and provider = 'email';
  perform audit('login.self_rename', jsonb_build_object('user', auth.uid()));
end $$;
revoke all on function change_my_username(text) from public, anon;
grant execute on function change_my_username(text) to authenticated;
