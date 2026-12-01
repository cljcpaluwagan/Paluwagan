-- Row Level Security. Customers see only their own private data; admin is enforced server-side.

create function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- new auth user -> profile row (role is ALWAYS client here; promote admins manually in SQL)
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, mobile, location, address)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'full_name',''),
          coalesce(new.raw_user_meta_data->>'mobile',''),
          coalesce(new.raw_user_meta_data->>'location',''),
          coalesce(new.raw_user_meta_data->>'address',''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- nobody can change their own role through the API
create function public.block_role_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null and not public.is_admin()
     and coalesce(current_setting('app.allow_role_change', true), '') <> 'on' then
    raise exception 'role cannot be changed';
  end if;
  return new;
end $$;
create trigger t_profiles_role before update on public.profiles
  for each row execute function public.block_role_change();

alter table public.profiles     enable row level security;
alter table public.menu_items   enable row level security;
alter table public.ingredients  enable row level security;
alter table public.recipe_lines enable row level security;
alter table public.expenses     enable row level security;
alter table public.day_schedule enable row level security;
alter table public.app_settings enable row level security;
alter table public.orders       enable row level security;
alter table public.order_items  enable row level security;
alter table public.messages     enable row level security;
alter table public.order_costs      enable row level security;
alter table public.order_item_costs enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- menu: everyone signed in can read, only admin writes
create policy menu_read  on public.menu_items for select to authenticated using (true);
create policy menu_admin on public.menu_items for all    to authenticated using (public.is_admin()) with check (public.is_admin());

-- costing data is admin-only (customers must never see cost or margin)
create policy ingr_admin    on public.ingredients  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy recipe_admin  on public.recipe_lines for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy expense_admin on public.expenses     for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy ocost_admin  on public.order_costs      for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy oicost_admin on public.order_item_costs for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- schedule rows: admin only (customers use get_availability(), which exposes counts but no private data)
create policy day_admin on public.day_schedule for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- settings: readable by all signed-in users via the safe view below, writable by admin only
create policy settings_admin on public.app_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- orders: customers read their own; ALL writes go through RPCs (server validates prices + capacity)
create policy orders_read  on public.orders for select to authenticated using (customer_id = auth.uid() or public.is_admin());
create policy orders_admin on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy items_read   on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = auth.uid() or public.is_admin())));

-- messages
create policy msg_read  on public.messages for select to authenticated using (customer_id = auth.uid() or public.is_admin());
create policy msg_write on public.messages for insert to authenticated with check (
  (sender_role = 'client' and customer_id = auth.uid()) or (sender_role = 'admin' and public.is_admin()));

-- customer-safe settings (hides nothing sensitive today, but keeps the table itself admin-only)
create view public.public_settings with (security_invoker = false) as
  select business_name, gcash_number, default_capacity, delivery_fee, max_upload_mb from public.app_settings where id = 1;
grant select on public.public_settings to authenticated;

-- realtime
alter publication supabase_realtime add table public.orders, public.messages, public.menu_items, public.day_schedule;

-- Table privileges for the API roles (new Supabase projects do NOT auto-grant these). RLS still limits which rows each user can touch.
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
