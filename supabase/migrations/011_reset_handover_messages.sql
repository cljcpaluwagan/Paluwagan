-- 011: (1) password reset requests: a member asks, the Admin gives a TEMPORARY password, the member must choose a new one at first login.
--      (2) turn over / appoint: Cashier or Admin picks a new Cashier / additional Admin from the members. The one who hands over becomes an ordinary member.
--      (3) messages: Admin and Cashier can write to each other and to members; optional switch lets members write to the Cashier too. Role changes are announced by message.
-- Run AFTER 001-010, in the same Supabase project.

alter table profiles add column if not exists must_change_password boolean not null default false;
alter table app_settings add column if not exists members_msg_cashier boolean not null default false;
grant update (title, logo_data, bg_data) on app_settings to authenticated;   -- unchanged: the new switch is written only through set_msg_option

-- ---------- 1) password reset requests ----------
create table if not exists password_reset_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'PENDING' check (status in ('PENDING','DONE')),
  requested_at timestamptz not null default now(),
  handled_by uuid, handled_at timestamptz
);
alter table password_reset_requests enable row level security;
drop policy if exists prr_admin on password_reset_requests;
create policy prr_admin on password_reset_requests for select to authenticated using (app_role_of() = 'ADMIN');
revoke all on password_reset_requests from anon, authenticated;
grant select on password_reset_requests to authenticated;

-- Works BEFORE login (anon). Gives the same quiet answer whether or not the number has an account. One open request per account, max 3 a day.
create or replace function request_password_reset(p_login text) returns void language plpgsql security definer set search_path = public, auth as $$
declare l text := lower(trim(coalesce(p_login, ''))); u uuid;
begin
  if l = '' or char_length(l) > 254 then return; end if;
  select id into u from auth.users where lower(email) = l;
  if u is null then return; end if;
  if exists (select 1 from password_reset_requests where user_id = u and status = 'PENDING') then return; end if;
  if (select count(*) from password_reset_requests where user_id = u and requested_at > now() - interval '1 day') >= 3 then return; end if;
  insert into password_reset_requests(user_id) values (u);
end $$;
revoke all on function request_password_reset(text) from public;
grant execute on function request_password_reset(text) to anon, authenticated;

-- Admin only. Makes a random temporary password (letters + numbers, no look-alike characters), returns it ONCE, forces a change at next login.
create or replace function admin_set_temp_password(p_user uuid) returns text language plpgsql security definer set search_path = public, extensions, auth as $$
declare chars text := 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ'; digs text := '23456789'; b bytea; pw text := ''; i int;
begin perform must_be('ADMIN');
  if p_user = auth.uid() then raise exception 'For your own account use Change password in My Profile.'; end if;
  if not exists (select 1 from profiles where id = p_user) then raise exception 'Unknown user'; end if;
  b := gen_random_bytes(8);
  for i in 0..5 loop pw := pw || substr(chars, 1 + (get_byte(b, i) % length(chars)), 1); end loop;
  pw := pw || substr(digs, 1 + (get_byte(b, 6) % 8), 1) || substr(digs, 1 + (get_byte(b, 7) % 8), 1);
  update auth.users set encrypted_password = crypt(pw, gen_salt('bf')), updated_at = now() where id = p_user;
  update profiles set must_change_password = true where id = p_user;
  update password_reset_requests set status = 'DONE', handled_by = auth.uid(), handled_at = now() where user_id = p_user and status = 'PENDING';
  begin delete from auth.sessions where user_id = p_user; exception when others then null; end;   -- sign the old devices out (if this Supabase version has the table)
  perform audit('password.temp', jsonb_build_object('user', p_user));
  return pw;
end $$;
revoke all on function admin_set_temp_password(uuid) from public, anon;
grant execute on function admin_set_temp_password(uuid) to authenticated;

-- Called by the app right after the person chose their own new password.
create or replace function password_changed() returns void language sql security definer set search_path = public as $$
  update profiles set must_change_password = false where id = auth.uid() $$;
revoke all on function password_changed() from public, anon;
grant execute on function password_changed() to authenticated;

-- ---------- 2) turn over / appoint ----------
-- Anyone who stops being staff becomes an ordinary member. If they had no member record yet, one is made from their name so they keep access.
create or replace function demote_to_member(p_user uuid) returns void language plpgsql security definer set search_path = public as $$
declare p profiles; m uuid; open_cycle boolean;
begin
  select * into p from profiles where id = p_user;
  if p.member_id is null then
    select exists (select 1 from cycles where status <> 'CLOSED') into open_cycle;
    insert into members(full_name, pending_decision) values (p.full_name, open_cycle) returning id into m;
    update profiles set member_id = m where id = p_user;
  end if;
  update profiles set role = 'MEMBER' where id = p_user;
end $$;
revoke all on function demote_to_member(uuid) from public, anon, authenticated;

-- Members that have an account and can be appointed (Admin or Cashier asks).
create or replace function handover_candidates() returns table (id uuid, full_name text, member_id uuid) language plpgsql stable security definer set search_path = public as $$
begin perform must_be('ADMIN', 'CASHIER');
  return query select p.id, p.full_name, p.member_id from profiles p join members m on m.id = p.member_id
    where p.role = 'MEMBER' and not m.archived and p.id <> auth.uid() order by p.full_name; end $$;
revoke all on function handover_candidates() from public, anon;
grant execute on function handover_candidates() to authenticated;

-- Everyone with access can see who the Admin(s) and Cashier are (names only). Staff also see the members that have an account (to write to them).
create or replace function staff_directory() returns table (id uuid, full_name text, role app_role) language plpgsql stable security definer set search_path = public as $$
begin if not has_access() then raise exception 'Not allowed'; end if;
  return query select p.id, p.full_name, p.role from profiles p where p.role in ('ADMIN', 'CASHIER') or (is_staff() and p.member_id is not null) order by p.full_name; end $$;
revoke all on function staff_directory() from public, anon;
grant execute on function staff_directory() to authenticated;

create or replace function notify_role_change(p_to uuid, p_body text) returns void language plpgsql security definer set search_path = public as $$
begin if p_to is not null and p_to <> auth.uid() then insert into messages(sender, to_user, body) values (auth.uid(), p_to, left(p_body, 400)); end if; end $$;
revoke all on function notify_role_change(uuid, text) from public, anon, authenticated;

/* Cashier: p_role must be CASHIER. The new Cashier takes over and YOU become an ordinary member (automatic).
   Admin: CASHIER = replaces the current Cashier (who becomes a member); ADMIN = adds an additional Admin, and p_step_down = true also makes YOU an ordinary member. */
create or replace function appoint_staff(p_user uuid, p_role app_role, p_step_down boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare me app_role := app_role_of(); t profiles; nm text; rec record; who text;
begin perform must_be('ADMIN', 'CASHIER');
  if p_role not in ('ADMIN', 'CASHIER') then raise exception 'Choose Cashier or Admin'; end if;
  if me = 'CASHIER' and p_role <> 'CASHIER' then raise exception 'Only an Admin can appoint an Admin'; end if;
  select * into t from profiles where id = p_user for update;
  if not found or t.member_id is null then raise exception 'Choose a member who has an account'; end if;
  if p_user = auth.uid() then raise exception 'Choose someone else'; end if;
  if t.role <> 'MEMBER' then raise exception '% is already % ', t.full_name, t.role; end if;
  if not exists (select 1 from members where id = t.member_id and not archived) then raise exception 'That member is archived'; end if;
  select full_name into who from profiles where id = auth.uid();
  if p_role = 'CASHIER' then
    for rec in select id, full_name from profiles where role = 'CASHIER' and id <> p_user loop      -- there is one Cashier: the previous one becomes a member
      perform demote_to_member(rec.id);
      perform notify_role_change(rec.id, 'You are no longer the Cashier. You are now an ordinary member. Thank you for your service.');
    end loop;
    update profiles set role = 'CASHIER' where id = p_user;
    perform notify_role_change(p_user, 'You are now the Cashier of this Paluwagan. Open Settings > Turn over / Appoint if you ever need to hand over.');
    for rec in select id from profiles where role = 'ADMIN' loop perform notify_role_change(rec.id, t.full_name || ' is now the Cashier (appointed by ' || who || ').'); end loop;
  else
    update profiles set role = 'ADMIN' where id = p_user;
    perform notify_role_change(p_user, 'You are now an Admin of this Paluwagan.');
    for rec in select id from profiles where role = 'CASHIER' loop perform notify_role_change(rec.id, t.full_name || ' is now an Admin (appointed by ' || who || ').'); end loop;
  end if;
  if (me = 'CASHIER') or p_step_down then
    if me = 'ADMIN' and (select count(*) from profiles where role = 'ADMIN') < 2 then raise exception 'There must be at least one Admin'; end if;
    perform demote_to_member(auth.uid());
  end if;
  perform audit('role.appoint', jsonb_build_object('user', p_user, 'role', p_role, 'by', auth.uid(), 'by_role', me, 'stepped_down', (me = 'CASHIER') or p_step_down));
end $$;
revoke all on function appoint_staff(uuid, app_role, boolean) from public, anon;
grant execute on function appoint_staff(uuid, app_role, boolean) to authenticated;

-- Admin changing a role in Users & Roles: anyone set back to MEMBER keeps (or gets) a member record.
create or replace function set_user_role(p_user uuid, p_role app_role) returns void language plpgsql security definer set search_path = public as $$
declare cur app_role;
begin perform must_be('ADMIN');
  if p_user = auth.uid() then raise exception 'You cannot change your own role. Use Turn over / Appoint.'; end if;
  select role into cur from profiles where id = p_user;
  if cur is null then raise exception 'Unknown user'; end if;
  if cur = 'ADMIN' and p_role <> 'ADMIN' and (select count(*) from profiles where role = 'ADMIN') <= 1 then raise exception 'There must be at least one Admin'; end if;
  if p_role = 'MEMBER' then perform demote_to_member(p_user); else update profiles set role = p_role where id = p_user; end if;
  perform notify_role_change(p_user, 'Your role is now ' || initcap(p_role::text) || '.');
  perform audit('role.change', jsonb_build_object('user', p_user, 'from', cur, 'to', p_role)); end $$;

-- ---------- 3) messages ----------
create or replace function set_msg_option(p_on boolean) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('ADMIN'); update app_settings set members_msg_cashier = coalesce(p_on, false) where id = 1;
  perform audit('settings.msg_cashier', jsonb_build_object('on', p_on)); end $$;
revoke all on function set_msg_option(boolean) from public, anon;
grant execute on function set_msg_option(boolean) to authenticated;

create or replace function send_message(p_to uuid, p_body text) returns void language plpgsql security definer set search_path = public as $$
declare r app_role := app_role_of(); b text := left(trim(coalesce(p_body, '')), 400);
begin
  if r is null or not has_access() then raise exception 'Not allowed'; end if;
  if b = '' then raise exception 'Write your message first.'; end if;
  if r = 'MEMBER' then
    if p_to is not null and not ((select members_msg_cashier from app_settings where id = 1) and exists (select 1 from profiles where id = p_to and role = 'CASHIER')) then p_to := null; end if;   -- members: the Admin, or the Cashier when the Admin enabled it
  elsif p_to is null then
    if r = 'ADMIN' then raise exception 'Choose who to write to.'; end if;                 -- the Cashier may write to "the Admin" (null)
  elsif not exists (select 1 from profiles where id = p_to) then raise exception 'Choose who to write to.'; end if;
  insert into messages(sender, to_user, body) values (auth.uid(), p_to, b);
end $$;

-- the app reads must_change_password for the signed-in user only (profiles policy p_self already limits rows)
