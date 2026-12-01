-- Admin registration with a one-time INVITE CODE.
-- Anyone can create an account, but only someone who knows the current admin code can become an admin.
-- The code changes automatically after every successful use, and an existing admin can see / regenerate it in Admin > Settings.
-- Safe to run on an existing project (idempotent).

alter table public.app_settings
  add column if not exists admin_invite_code text not null default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

-- role-protection trigger: also allow the controlled claim_admin() function (it sets a transaction-local flag)
create or replace function public.block_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin()
     and coalesce(current_setting('app.allow_role_change', true), '') <> 'on' then
    raise exception 'role cannot be changed';
  end if;
  return new;
end $$;

create or replace function public.claim_admin(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_code text;
begin
  if v_uid is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.profiles where id = v_uid and role = 'admin') then return 'already_admin'; end if;
  select admin_invite_code into v_code from public.app_settings where id = 1;
  if p_code is null or upper(btrim(p_code)) <> v_code then
    perform pg_sleep(1.5);                       -- slows down guessing
    raise exception 'Invalid admin code';
  end if;
  perform set_config('app.allow_role_change', 'on', true);
  update public.profiles set role = 'admin' where id = v_uid;
  update public.app_settings set admin_invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)) where id = 1;   -- single use
  return 'admin';
end $$;

create or replace function public.regenerate_admin_code() returns text
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update public.app_settings set admin_invite_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)) where id = 1
    returning admin_invite_code into v;
  return v;
end $$;

revoke all on function public.claim_admin(text), public.regenerate_admin_code() from public, anon;
grant execute on function public.claim_admin(text), public.regenerate_admin_code() to authenticated;
