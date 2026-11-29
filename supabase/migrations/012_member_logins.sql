-- 012: Admin creates / edits / deletes the LOGIN (mobile number + temporary password) of any member.
--      Turn over / Appoint now lists ALL active members; those without a login are marked so the Admin can create one first.
-- Run AFTER 001-011.

-- every active member, with their account (if any). Excludes people who are already Admin / Cashier and the caller.
drop function if exists handover_candidates();
create function handover_candidates() returns table (id uuid, full_name text, member_id uuid, has_login boolean) language plpgsql stable security definer set search_path = public as $$
begin perform must_be('ADMIN', 'CASHIER');
  return query select p.id, m.full_name, m.id, (p.id is not null) from members m left join profiles p on p.member_id = m.id
    where not m.archived and coalesce(p.role, 'MEMBER') = 'MEMBER' and p.id is distinct from auth.uid() order by m.full_name; end $$;
revoke all on function handover_candidates() from public, anon;
grant execute on function handover_candidates() to authenticated;

-- same random temporary password rule as admin_set_temp_password
create or replace function make_temp_password() returns text language plpgsql volatile security definer set search_path = public, extensions as $$
declare chars text := 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'; digs text := '23456789'; b bytea := gen_random_bytes(8); pw text := ''; i int;
begin
  for i in 0..5 loop pw := pw || substr(chars, 1 + (get_byte(b, i) % length(chars)), 1); end loop;
  return pw || substr(digs, 1 + (get_byte(b, 6) % 8), 1) || substr(digs, 1 + (get_byte(b, 7) % 8), 1);
end $$;
revoke all on function make_temp_password() from public, anon, authenticated;

-- CREATE: a login for an existing member. p_email is the hidden address built from the mobile number (the app builds it). Returns the temporary password ONCE.
create or replace function admin_create_login(p_member uuid, p_email text, p_phone text) returns text language plpgsql security definer set search_path = public, extensions, auth as $$
declare m members; e text := lower(trim(coalesce(p_email, ''))); ph text := nullif(trim(coalesce(p_phone, '')), ''); pw text; uid uuid := gen_random_uuid();
begin perform must_be('ADMIN');
  select * into m from members where id = p_member and not archived;
  if not found then raise exception 'Member not found'; end if;
  if exists (select 1 from profiles where member_id = p_member) then raise exception '% already has a login', m.full_name; end if;
  if e !~ '^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$' then raise exception 'Enter a valid mobile number'; end if;
  if ph is not null and ph !~ '^[0-9+() -]{7,20}$' then raise exception 'Enter a valid mobile number'; end if;
  if exists (select 1 from auth.users where lower(email) = e) then raise exception 'That mobile number is already used by another login'; end if;
  pw := make_temp_password();
  insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                         confirmation_token, recovery_token, email_change, email_change_token_new)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', e, crypt(pw, gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb, jsonb_build_object('full_name', m.full_name, 'phone', coalesce(ph, '')), now(), now(), '', '', '', '');
  insert into auth.identities(id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid, jsonb_build_object('sub', uid::text, 'email', e, 'email_verified', true), 'email', uid::text, now(), now(), now());
  -- the sign-up trigger made the profile + a pending registration: link the member, approve, force a new password at first login
  update profiles set member_id = p_member, must_change_password = true, phone = coalesce(ph, phone) where id = uid;
  update registrations set status = 'APPROVED', decided_by = auth.uid(), decided_at = now() where user_id = uid;
  perform audit('login.create', jsonb_build_object('user', uid, 'member', p_member));
  return pw;
end $$;
revoke all on function admin_create_login(uuid, text, text) from public, anon;
grant execute on function admin_create_login(uuid, text, text) to authenticated;

-- UPDATE the username (mobile number). The password is changed with "temporary password" (admin_set_temp_password).
create or replace function admin_update_login(p_user uuid, p_email text, p_phone text) returns void language plpgsql security definer set search_path = public, auth as $$
declare e text := lower(trim(coalesce(p_email, ''))); ph text := nullif(trim(coalesce(p_phone, '')), '');
begin perform must_be('ADMIN');
  if not exists (select 1 from profiles where id = p_user) then raise exception 'Unknown user'; end if;
  if e !~ '^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$' then raise exception 'Enter a valid mobile number'; end if;
  if ph is not null and ph !~ '^[0-9+() -]{7,20}$' then raise exception 'Enter a valid mobile number'; end if;
  if exists (select 1 from auth.users where lower(email) = e and id <> p_user) then raise exception 'That mobile number is already used by another login'; end if;
  update auth.users set email = e, updated_at = now() where id = p_user;
  update auth.identities set identity_data = jsonb_set(identity_data, '{email}', to_jsonb(e)), updated_at = now() where user_id = p_user and provider = 'email';
  update profiles set phone = ph where id = p_user;
  perform audit('login.update', jsonb_build_object('user', p_user));
end $$;
revoke all on function admin_update_login(uuid, text, text) from public, anon;
grant execute on function admin_update_login(uuid, text, text) to authenticated;

-- DELETE the login only. The member record, payments and payout schedule stay. Admin / Cashier logins must be turned over first.
create or replace function admin_delete_login(p_user uuid) returns void language plpgsql security definer set search_path = public, auth as $$
declare p profiles;
begin perform must_be('ADMIN');
  select * into p from profiles where id = p_user;
  if not found then raise exception 'Unknown user'; end if;
  if p_user = auth.uid() then raise exception 'You cannot delete your own login'; end if;
  if p.role <> 'MEMBER' then raise exception 'First turn over or remove the % position, then delete the login', initcap(p.role::text); end if;
  begin delete from auth.users where id = p_user;
  exception when foreign_key_violation then raise exception 'This login has history and cannot be deleted. Reset its password or archive the member instead.'; end;
  perform audit('login.delete', jsonb_build_object('user', p_user, 'member', p.member_id));
end $$;
revoke all on function admin_delete_login(uuid) from public, anon;
grant execute on function admin_delete_login(uuid) to authenticated;
