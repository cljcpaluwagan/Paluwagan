-- FIX for existing projects: "permission denied for table profiles" and "role cannot be changed".
-- Paste into Supabase > SQL Editor > New query > Run. Safe to run more than once.

-- 1) Table privileges for the API roles. (New Supabase projects do NOT auto-grant these.)
--    Row Level Security still decides which ROWS each person may see or change.
grant usage on schema public to anon, authenticated;
grant select, update                 on public.profiles       to authenticated;
grant select, insert, update, delete on public.menu_items     to authenticated;
grant select, insert, update, delete on public.ingredients, public.recipe_lines, public.expenses,
                                        public.day_schedule, public.order_costs, public.order_item_costs to authenticated;
grant select, update                 on public.app_settings   to authenticated;
grant select, update                 on public.orders         to authenticated;
grant select                         on public.order_items    to authenticated;
grant select, insert                 on public.messages       to authenticated;
grant select                         on public.public_settings to authenticated;
grant select                         on public.app_releases   to anon, authenticated;
grant insert, update, delete         on public.app_releases   to authenticated;   -- admin only via RLS policy rel_admin

-- 2) Role-protection trigger: block role changes made by a signed-in NON-admin app user,
--    but allow the SQL Editor / service role (they have no end-user session, so auth.uid() is null).
create or replace function public.block_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin()
     and coalesce(current_setting('app.allow_role_change', true), '') <> 'on' then
    raise exception 'role cannot be changed';
  end if;
  return new;
end $$;
