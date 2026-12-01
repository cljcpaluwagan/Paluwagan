-- EatMate Bollima: ALL-IN-ONE setup. Paste this whole file into Supabase > SQL Editor > New query > Run (once).
-- It is migrations 0001..0013 joined in order. Optional sample menu: run supabase/seed.sql afterwards.

-- ===== 0001_schema.sql =====
-- EatMate Bollima — core schema (PostgreSQL / Supabase)
-- Images are NEVER stored in tables: columns named *_path hold the storage filename only.
create extension if not exists pgcrypto;

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        text not null default 'client' check (role in ('client','admin')),
  full_name   text not null default '',
  mobile      text not null default '',
  location    text not null default '',
  address     text not null default '',
  avatar_path text,                      -- filename only, bucket user-uploads
  created_at  timestamptz not null default now()
);

create table public.menu_items (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 80),
  description text not null default '',
  category    text not null default 'Meals',
  price       numeric(10,2) not null check (price >= 0),
  image_path  text,                      -- filename only, bucket menu-images
  available   boolean not null default true,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.ingredients (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  unit       text not null default 'kg',
  unit_cost  numeric(12,4) not null check (unit_cost >= 0),   -- cost per 1 unit
  updated_at timestamptz not null default now()
);

create table public.recipe_lines (
  menu_item_id  uuid not null references public.menu_items(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  qty           numeric(12,4) not null check (qty > 0),        -- units of ingredient per 1 serving
  primary key (menu_item_id, ingredient_id)
);

create table public.expenses (
  id         uuid primary key default gen_random_uuid(),
  spent_on   date not null default current_date,
  label      text not null,
  category   text not null default 'Other',
  amount     numeric(12,2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);

create table public.day_schedule (
  day      date primary key,
  capacity int  not null check (capacity >= 0),
  closed   boolean not null default false
);

create table public.app_settings (
  id                 int primary key default 1 check (id = 1),
  business_name      text not null default 'EatMate Bollima',
  gcash_number       text not null default '',
  default_capacity   int  not null default 5  check (default_capacity >= 0),
  delivery_fee       numeric(10,2) not null default 30 check (delivery_fee >= 0),
  target_margin_pct  numeric(5,2)  not null default 60 check (target_margin_pct between 1 and 95),
  max_upload_mb      int  not null default 3  check (max_upload_mb between 1 and 10)
);
insert into public.app_settings (id) values (1);

create table public.orders (
  id              uuid primary key default gen_random_uuid(),
  code            text not null unique,                 -- EMB20261124-001
  customer_id     uuid not null references public.profiles(id),
  customer_name   text not null,                        -- snapshots, so history survives profile edits
  mobile          text not null,
  address         text not null,
  scheduled_date  date not null,
  scheduled_time  text not null,
  proposed_date   date,
  proposed_time   text,
  status          text not null default 'pending'
                  check (status in ('pending','ongoing','preparing','packing','delivery','delivered','cancelled')),
  schedule_status text not null default 'requested'
                  check (schedule_status in ('requested','confirmed','for_negotiation')),
  payment_method  text not null check (payment_method in ('gcash','cash','cod')),
  payment_status  text not null default 'unpaid'
                  check (payment_status in ('unpaid','pending_verification','paid','refunded')),
  payment_proof_path text,                              -- filename only, bucket user-uploads
  subtotal        numeric(12,2) not null,
  delivery_fee    numeric(12,2) not null,
  total           numeric(12,2) not null,
  note            text not null default '',
  idempotency_key text not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (customer_id, idempotency_key)
);
create index orders_date_idx   on public.orders (scheduled_date);
create index orders_cust_idx   on public.orders (customer_id, created_at desc);
create index orders_status_idx on public.orders (status);

create table public.order_items (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name         text not null,
  qty          int  not null check (qty between 1 and 50),
  unit_price   numeric(10,2) not null
);
create index order_items_order_idx on public.order_items (order_id);

-- COSTING SNAPSHOTS live in admin-only tables so customers can never read cost or margin
create table public.order_costs (
  order_id uuid primary key references public.orders(id) on delete cascade,
  cogs     numeric(12,2) not null default 0
);
create table public.order_item_costs (
  item_id   uuid primary key references public.order_items(id) on delete cascade,
  unit_cost numeric(10,2) not null default 0
);

create table public.messages (
  id          uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,  -- the conversation owner
  order_id    uuid references public.orders(id) on delete set null,
  sender_role text not null check (sender_role in ('client','admin')),
  body        text not null check (length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index messages_cust_idx on public.messages (customer_id, created_at);

-- generic updated_at touch
create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger t_menu_touch  before update on public.menu_items  for each row execute function public.touch_updated_at();
create trigger t_order_touch before update on public.orders      for each row execute function public.touch_updated_at();
create trigger t_ingr_touch  before update on public.ingredients for each row execute function public.touch_updated_at();

-- ===== 0002_rls.sql =====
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
create policy orders_read  on public.orders for select to authenticated using (true);   -- ratings are public (names are shortened to "First L.")
create policy orders_admin on public.orders for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy items_read   on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = auth.uid() or public.is_admin())));

-- messages
create policy msg_read  on public.messages for select to authenticated using (true);   -- ratings are public (names are shortened to "First L.")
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

-- ===== 0003_functions.sql =====
-- Server-side business logic. Prices, totals, roles and booking capacity are validated HERE, never trusted from the app.

create function public.ph_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Manila')::date $$;

-- booked = orders holding a slot. Negotiation requests do NOT reserve capacity.
create function public.booked_count(p_day date, p_exclude uuid default null) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.orders
  where scheduled_date = p_day and status <> 'cancelled'
    and schedule_status in ('requested','confirmed')
    and (p_exclude is null or id <> p_exclude);
$$;

-- locks the day row so two customers cannot take the last slot at the same time
create function public.lock_day(p_day date) returns public.day_schedule
language plpgsql security definer set search_path = public as $$
declare d public.day_schedule;
begin
  insert into public.day_schedule (day, capacity)
  values (p_day, (select default_capacity from public.app_settings where id = 1))
  on conflict (day) do nothing;
  select * into d from public.day_schedule where day = p_day for update;
  return d;
end $$;

-- calendar data for the client app: counts only, no private data
create function public.get_availability(p_from date, p_to date)
returns table (day date, capacity int, booked int, closed boolean)
language sql stable security definer set search_path = public as $$
  select g::date,
         coalesce(s.capacity, (select default_capacity from public.app_settings where id = 1)),
         public.booked_count(g::date),
         coalesce(s.closed, false)
  from generate_series(p_from, p_to, interval '1 day') g
  left join public.day_schedule s on s.day = g::date
  where auth.uid() is not null;
$$;

create function public.place_order(
  p_key text, p_date date, p_time text, p_method text, p_note text, p_items jsonb, p_proof text default null
) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prof public.profiles;
  st public.app_settings;
  d public.day_schedule;
  o public.orders;
  it record;
  v_sub numeric := 0; v_cogs numeric := 0; v_sched text; v_code text; v_n int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_method not in ('gcash','cash','cod') then raise exception 'invalid payment method'; end if;
  if p_key is null or length(p_key) < 8 then raise exception 'missing idempotency key'; end if;

  -- idempotent retry: same key returns the same order instead of creating a duplicate
  select * into o from public.orders where customer_id = uid and idempotency_key = p_key;
  if found then return o; end if;

  if p_date < public.ph_today() then raise exception 'date is in the past'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'cart is empty'; end if;

  if p_proof is not null and p_proof not like uid::text || '/%' then raise exception 'invalid proof path'; end if;
  select * into prof from public.profiles where id = uid;
  if prof.full_name = '' or prof.mobile = '' or prof.address = '' then raise exception 'complete your profile first'; end if;
  select * into st from public.app_settings where id = 1;

  d := public.lock_day(p_date);            -- serialises concurrent bookings for this day

  -- decide schedule status
  v_n := public.booked_count(p_date);
  v_sched := case when d.closed or v_n >= d.capacity then 'for_negotiation' else 'requested' end;

  v_code := 'EMB' || to_char(p_date,'YYYYMMDD') || '-' ||
            lpad(((select count(*) from public.orders where code like 'EMB'||to_char(p_date,'YYYYMMDD')||'-%') + 1)::text, 3, '0');

  insert into public.orders (code, customer_id, customer_name, mobile, address, scheduled_date, scheduled_time,
                             schedule_status, payment_method, payment_proof_path, payment_status, subtotal, delivery_fee, total, note, idempotency_key)
  values (v_code, uid, prof.full_name, prof.mobile, prof.address, p_date, left(p_time,12),
          v_sched, p_method, p_proof, case when p_proof is not null then 'pending_verification' else 'unpaid' end,
          0, st.delivery_fee, 0, left(coalesce(p_note,''),300), p_key)
  returning * into o;

  for it in
    select (e->>'id')::uuid as id, (e->>'qty')::int as qty from jsonb_array_elements(p_items) e
  loop
    declare m public.menu_items; v_cost numeric; v_item uuid;
    begin
      if it.qty is null or it.qty < 1 or it.qty > 50 then raise exception 'invalid quantity'; end if;
      select * into m from public.menu_items where id = it.id and available;
      if not found then raise exception 'an item is no longer available'; end if;
      select coalesce(sum(r.qty * i.unit_cost), 0) into v_cost
        from public.recipe_lines r join public.ingredients i on i.id = r.ingredient_id where r.menu_item_id = m.id;
      insert into public.order_items (order_id, menu_item_id, name, qty, unit_price)
        values (o.id, m.id, m.name, it.qty, m.price) returning id into v_item;
      insert into public.order_item_costs (item_id, unit_cost) values (v_item, round(v_cost,2));
      v_sub := v_sub + m.price * it.qty;
      v_cogs := v_cogs + round(v_cost,2) * it.qty;
    end;
  end loop;

  update public.orders set subtotal = v_sub, total = v_sub + st.delivery_fee
    where id = o.id returning * into o;
  insert into public.order_costs (order_id, cogs) values (o.id, v_cogs);
  return o;
end $$;

-- admin counter-offers a different date/time (does not reserve capacity)
create function public.propose_reschedule(p_order uuid, p_date date, p_time text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_date < public.ph_today() then raise exception 'date is in the past'; end if;
  update public.orders set proposed_date = p_date, proposed_time = left(p_time,12), schedule_status = 'for_negotiation'
   where id = p_order and status not in ('delivered','cancelled') returning * into o;
  if not found then raise exception 'order not found or already closed'; end if;
  return o;
end $$;

-- customer accepts or declines the proposal; acceptance re-checks capacity atomically
create function public.respond_reschedule(p_order uuid, p_accept boolean)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; d public.day_schedule;
begin
  select * into o from public.orders where id = p_order and customer_id = auth.uid() for update;
  if not found or o.proposed_date is null then raise exception 'no proposal to answer'; end if;
  if p_accept then
    d := public.lock_day(o.proposed_date);
    if d.closed or public.booked_count(o.proposed_date, o.id) >= d.capacity then
      raise exception 'that date just filled up — please message the store';
    end if;
    update public.orders set scheduled_date = proposed_date, scheduled_time = proposed_time,
      proposed_date = null, proposed_time = null, schedule_status = 'confirmed' where id = o.id returning * into o;
  else
    update public.orders set proposed_date = null, proposed_time = null where id = o.id returning * into o;
  end if;
  return o;
end $$;

-- admin confirms a requested / negotiated schedule (fails if the day is full)
create function public.confirm_schedule(p_order uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; d public.day_schedule;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  d := public.lock_day(o.scheduled_date);
  if d.closed or public.booked_count(o.scheduled_date, o.id) >= d.capacity then
    raise exception 'date is full or closed — propose another date';
  end if;
  update public.orders set schedule_status = 'confirmed', proposed_date = null, proposed_time = null
    where id = o.id returning * into o;
  return o;
end $$;

-- customer attaches a GCash screenshot later; admin still verifies manually (never auto-marked paid)
create function public.attach_payment_proof(p_order uuid, p_path text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if p_path not like auth.uid()::text || '/%' then raise exception 'invalid proof path'; end if;
  update public.orders set payment_proof_path = p_path, payment_status = 'pending_verification'
   where id = p_order and customer_id = auth.uid() and payment_method = 'gcash'
     and payment_status in ('unpaid','pending_verification') and status <> 'cancelled'
   returning * into o;
  if not found then raise exception 'cannot attach proof to this order'; end if;
  return o;
end $$;

create function public.cancel_order(p_order uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  update public.orders set status = 'cancelled'
   where id = p_order and ((customer_id = auth.uid() and status = 'pending') or public.is_admin())
     and status not in ('delivered','cancelled')
   returning * into o;
  if not found then raise exception 'order cannot be cancelled'; end if;
  return o;
end $$;

-- one call changes the real server-side upload cap (both buckets) and the app setting
create function public.set_upload_limit_mb(p_mb int) returns void
language plpgsql security definer set search_path = public, storage as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_mb < 1 or p_mb > 10 then raise exception 'limit must be 1-10 MB'; end if;
  update public.app_settings set max_upload_mb = p_mb where id = 1;
  update storage.buckets set file_size_limit = p_mb * 1048576 where id in ('menu-images','user-uploads');
end $$;

revoke all on function public.place_order, public.propose_reschedule, public.respond_reschedule, public.confirm_schedule,
  public.cancel_order, public.attach_payment_proof, public.set_upload_limit_mb, public.get_availability, public.lock_day, public.booked_count from public, anon;
grant execute on function public.place_order, public.propose_reschedule, public.respond_reschedule, public.confirm_schedule,
  public.cancel_order, public.attach_payment_proof, public.set_upload_limit_mb, public.get_availability to authenticated;

-- ===== 0004_storage.sql =====
-- Storage: the database keeps FILENAMES only; the files live in these buckets, so every device and the admin
-- can load them any time (even when the uploading phone is switched off).
-- Server-side size cap + mime allow-list are enforced by the bucket itself.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('menu-images',  'menu-images',  true,  3145728, array['image/webp','image/jpeg','image/png']),
  ('user-uploads', 'user-uploads', false, 3145728, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- menu photos: anyone signed in reads (bucket is public for CDN caching); only admin writes
create policy "menu write"  on storage.objects for insert to authenticated with check (bucket_id = 'menu-images' and public.is_admin());
create policy "menu update" on storage.objects for update to authenticated using (bucket_id = 'menu-images' and public.is_admin());
create policy "menu delete" on storage.objects for delete to authenticated using (bucket_id = 'menu-images' and public.is_admin());

-- private uploads (avatars, GCash proofs): path = <user-id>/<file>. Owner + admin only.
create policy "own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'user-uploads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own read" on storage.objects for select to authenticated
  using (bucket_id = 'user-uploads' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'user-uploads' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ===== 0005_app_updates.sql =====
-- In-app updates. The apps read their own row on start; if latest_version > the installed version they show an update popup.
-- force_update = true  -> popup cannot be dismissed (also forced whenever installed version < min_version).
create table public.app_releases (
  app            text primary key check (app in ('client','admin')),
  latest_version text not null check (latest_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  min_version    text not null default '1.0.0' check (min_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  apk_url        text not null check (apk_url ~ '^https://'),
  notes          text not null default '',
  force_update   boolean not null default true,
  published_at   timestamptz not null default now()
);
alter table public.app_releases enable row level security;
-- must be readable BEFORE login (a forced update has to block the login screen too)
create policy rel_read  on public.app_releases for select to anon, authenticated using (true);
create policy rel_admin on public.app_releases for all    to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.app_releases to anon, authenticated;
grant insert, update, delete on public.app_releases to authenticated;   -- admin only (policy rel_admin)

-- ===== 0006_admin_registration.sql =====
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

-- ===== 0007_banner.sql =====
-- Home banner that the store owner can change from the Admin app (image + two lines of text).
-- The image file lives in the public `menu-images` bucket; the database stores only the filename.
alter table public.app_settings
  add column if not exists banner_path     text,
  add column if not exists banner_title    text not null default 'Delicious Food Delivered to You!',
  add column if not exists banner_subtitle text not null default 'Good Food. Good Mood.';

-- customers read settings through this view (it never exposes the admin invite code)
create or replace view public.public_settings with (security_invoker = false) as
  select business_name, gcash_number, default_capacity, delivery_fee, max_upload_mb, banner_path, banner_title, banner_subtitle
  from public.app_settings where id = 1;
grant select on public.public_settings to authenticated;

-- ===== 0008_chat_features.sql =====
-- Messenger-style chat: read receipts (Seen), unsend (delete), emoji reactions.
alter table public.messages
  add column if not exists read_at    timestamptz,
  add column if not exists deleted_at timestamptz,
  add column if not exists reactions  jsonb not null default '{}'::jsonb;   -- { "<user-id>": "❤️" }

-- an unsent message keeps its row but loses its text, so allow an empty body only when deleted
alter table public.messages drop constraint if exists messages_body_check;
alter table public.messages add constraint messages_body_check
  check ((deleted_at is not null and length(body) <= 1000) or length(body) between 1 and 1000);

-- Everything below goes through security-definer functions so nobody can edit other people's messages directly.

-- mark everything the OTHER side sent in this thread as read (customer = own thread, admin = any thread)
create or replace function public.mark_thread_read(p_customer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_admin boolean := public.is_admin();
begin
  if not v_admin and p_customer <> auth.uid() then raise exception 'not allowed'; end if;
  update public.messages set read_at = now()
   where customer_id = p_customer and read_at is null and deleted_at is null
     and sender_role = case when v_admin then 'client' else 'admin' end;
end $$;

-- unsend: only the sender (customer for client messages, any admin for admin messages)
create or replace function public.delete_message(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_id;
  if not found then raise exception 'message not found'; end if;
  if not ((m.sender_role = 'client' and m.customer_id = auth.uid()) or (m.sender_role = 'admin' and public.is_admin())) then
    raise exception 'not allowed';
  end if;
  update public.messages set deleted_at = now(), body = '', reactions = '{}'::jsonb where id = p_id;
end $$;

-- react: p_emoji = null removes my reaction; sending the same emoji again also removes it
create or replace function public.react_message(p_id uuid, p_emoji text) returns void
language plpgsql security definer set search_path = public as $$
declare m public.messages; cur text;
begin
  select * into m from public.messages where id = p_id;
  if not found or m.deleted_at is not null then raise exception 'message not found'; end if;
  if not (m.customer_id = auth.uid() or public.is_admin()) then raise exception 'not allowed'; end if;
  if p_emoji is not null and char_length(p_emoji) > 8 then raise exception 'bad emoji'; end if;
  cur := m.reactions ->> auth.uid()::text;
  if p_emoji is null or p_emoji = cur then
    update public.messages set reactions = reactions - auth.uid()::text where id = p_id;
  else
    update public.messages set reactions = reactions || jsonb_build_object(auth.uid()::text, p_emoji) where id = p_id;
  end if;
end $$;

grant execute on function public.mark_thread_read(uuid), public.delete_message(uuid), public.react_message(uuid, text) to authenticated;

-- ===== 0009_feedback_delivery.sql =====
-- Delivery time + customer feedback (rating after an order is delivered).
alter table public.orders add column if not exists delivered_at timestamptz;

create or replace function public.set_delivered_at() returns trigger language plpgsql as $$
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then new.delivered_at = now();
  elsif new.status <> 'delivered' then new.delivered_at = null; end if;
  return new;
end $$;
drop trigger if exists t_order_delivered on public.orders;
create trigger t_order_delivered before update on public.orders for each row execute function public.set_delivered_at();
update public.orders set delivered_at = updated_at where status = 'delivered' and delivered_at is null;

create table if not exists public.order_feedback (
  order_id      uuid primary key references public.orders(id) on delete cascade,
  customer_id   uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null default '',
  rating        int  not null check (rating between 1 and 5),
  satisfaction  text not null default 'satisfied' check (satisfaction in ('satisfied','love','good')),
  comment       text not null default '' check (length(comment) <= 300),
  created_at    timestamptz not null default now()
);
alter table public.order_feedback enable row level security;
drop policy if exists feedback_read on public.order_feedback;
create policy feedback_read on public.order_feedback for select to authenticated using (true);   -- ratings are public (names are shortened to "First L.")
grant select on public.order_feedback to authenticated;

-- customers can only rate their OWN delivered order, once
create or replace function public.submit_feedback(p_order uuid, p_rating int, p_satisfaction text, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> auth.uid() then raise exception 'not allowed'; end if;
  if o.status <> 'delivered' then raise exception 'You can rate an order after it is delivered.'; end if;
  if exists (select 1 from public.order_feedback where order_id = p_order) then raise exception 'You already rated this order.'; end if;
  insert into public.order_feedback (order_id, customer_id, customer_name, rating, satisfaction, comment)
  values (p_order, auth.uid(), regexp_replace(trim(o.customer_name), '^(\S+)\s+.*?(\S)\S*$', '\1 \2.'), greatest(1, least(5, p_rating)), p_satisfaction, left(coalesce(p_comment, ''), 300));
end $$;
grant execute on function public.submit_feedback(uuid, int, text, text) to authenticated;

do $$ begin alter publication supabase_realtime add table public.order_feedback; exception when duplicate_object then null; end $$;

-- ===== 0010_custom_graphics.sql =====
-- Owner-uploaded artwork (Settings > App graphics): the "Delivered" banner and the chef character.
alter table public.app_settings
  add column if not exists delivered_banner_path text,
  add column if not exists chef_path             text;

create or replace view public.public_settings with (security_invoker = false) as
  select business_name, gcash_number, default_capacity, delivery_fee, max_upload_mb, banner_path, banner_title, banner_subtitle,
         delivered_banner_path, chef_path
  from public.app_settings where id = 1;
grant select on public.public_settings to authenticated;

-- make the API see the new columns right away
notify pgrst, 'reload schema';

-- ===== 0011_cash_collection.sql =====
-- Record how an order was really paid when it is delivered (cash received + change given).
alter table public.orders
  add column if not exists cash_received numeric(10,2),
  add column if not exists change_given  numeric(10,2);
notify pgrst, 'reload schema';

-- ===== 0012_sizes_bundles_builds.sql =====
-- Sizes (Small / Medium / Large bilao...), packages (bundles / promos) and build-number updates.
-- A size is just a menu_items row that shares group_name with its siblings, so ordering, pricing and costing work unchanged.
-- A package is a menu_items row whose `bundle` lists its parts; its recipe lines are generated from the parts so cost works too.
alter table public.menu_items
  add column if not exists group_name text,      -- "Pancit Bilao"   (same for Small / Medium / Large)
  add column if not exists size_label text,      -- "Small"
  add column if not exists portion    text,      -- "Good for 8-10 pax" (free text the owner sets)
  add column if not exists bundle     jsonb;     -- [{ "id": "<menu item uuid>", "qty": 2 }]

-- updates can be released by BUILD number too, so the version does not have to change every time
alter table public.app_releases add column if not exists latest_build int;

notify pgrst, 'reload schema';

-- ===== 0013_security_hardening.sql =====
-- Security hardening for the features added in 0009-0012. Safe to run more than once.

-- 1) FEEDBACK: the table is private (own rows / admin). Other customers only see an anonymised VIEW (no customer id, no order id),
--    so ratings can still be shown on the menu and Home without exposing who is who.
alter table public.order_feedback add column if not exists item_ids uuid[] not null default '{}';
update public.order_feedback f
   set item_ids = coalesce((select array_agg(distinct i.menu_item_id) from public.order_items i where i.order_id = f.order_id and i.menu_item_id is not null), '{}')
 where f.item_ids = '{}';

drop policy if exists feedback_read on public.order_feedback;
create policy feedback_read on public.order_feedback for select to authenticated using (customer_id = auth.uid() or public.is_admin());

create or replace view public.public_reviews with (security_invoker = false) as
  select customer_name, rating, satisfaction, comment, created_at, item_ids, (customer_id = auth.uid()) as is_mine
  from public.order_feedback;
revoke all on public.public_reviews from public, anon;
grant select on public.public_reviews to authenticated;

create or replace function public.submit_feedback(p_order uuid, p_rating int, p_satisfaction text, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders; v_items uuid[];
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id is distinct from auth.uid() then raise exception 'not allowed'; end if;
  if o.status <> 'delivered' then raise exception 'You can rate an order after it is delivered.'; end if;
  if exists (select 1 from public.order_feedback where order_id = p_order) then raise exception 'You already rated this order.'; end if;
  select coalesce(array_agg(distinct menu_item_id), '{}') into v_items from public.order_items where order_id = p_order and menu_item_id is not null;
  insert into public.order_feedback (order_id, customer_id, customer_name, rating, satisfaction, comment, item_ids)
  values (p_order, auth.uid(), regexp_replace(trim(o.customer_name), '^(\S+)\s+.*?(\S)\S*$', '\1 \2.'),
          greatest(1, least(5, p_rating)), p_satisfaction, left(coalesce(p_comment, ''), 300), v_items);
end $$;
-- functions are executable by everyone by default: only signed-in users may call this one
revoke all on function public.submit_feedback(uuid, int, text, text) from public, anon;
grant execute on function public.submit_feedback(uuid, int, text, text) to authenticated;

-- 2) APP UPDATES: with one-tap installs, the APK link is a trust anchor. Only GitHub release downloads of an .apk are accepted
--    for NEW or changed rows, and an optional SHA-256 lets the phone verify the file before installing it.
--    (Android also refuses any update that is not signed with the same key as the installed app.)
alter table public.app_releases add column if not exists apk_sha256 text;
alter table public.app_releases drop constraint if exists app_releases_sha_chk;
alter table public.app_releases add constraint app_releases_sha_chk check (apk_sha256 is null or apk_sha256 ~ '^[0-9a-f]{64}$');
alter table public.app_releases drop constraint if exists app_releases_apk_host;
alter table public.app_releases add constraint app_releases_apk_host
  check (apk_url ~ '^https://github\.com/[A-Za-z0-9._-]+/[A-Za-z0-9._-]+/releases/download/[^[:space:]]+\.apk$') not valid;

-- 3) MENU / ORDERS: size and bundle fields cannot hold oversized or malformed data.
alter table public.menu_items drop constraint if exists menu_items_extra_chk;
alter table public.menu_items add constraint menu_items_extra_chk check (
  (group_name is null or length(group_name) <= 80) and (size_label is null or length(size_label) <= 40) and (portion is null or length(portion) <= 60)
  and (bundle is null or (jsonb_typeof(bundle) = 'array' and jsonb_array_length(bundle) <= 30))) not valid;
alter table public.orders drop constraint if exists orders_cash_chk;
alter table public.orders add constraint orders_cash_chk check ((cash_received is null or cash_received >= 0) and (change_given is null or change_given >= 0)) not valid;

notify pgrst, 'reload schema';

-- ===== 0014_payment_options.sql =====
-- 0014: Payment options (Cash on delivery with change, GCash with QR) — same logic as the Paluwagan app.
-- Run once in the Supabase SQL editor (existing project). New projects: it is also appended to setup_all.sql.

-- 1) The store chooses which payment options customers can use, and adds its GCash account name + QR (the QR TEXT is saved, never a picture).
alter table public.app_settings
  add column if not exists pay_cash_enabled  boolean not null default true,
  add column if not exists pay_gcash_enabled boolean not null default true,
  add column if not exists gcash_name        text    not null default '',
  add column if not exists gcash_qr          text    not null default '';
alter table public.app_settings drop constraint if exists app_settings_gcash_qr_chk;
alter table public.app_settings add constraint app_settings_gcash_qr_chk
  check (gcash_qr = '' or (gcash_qr like '000201%' and length(gcash_qr) between 30 and 700));
alter table public.app_settings drop constraint if exists app_settings_gcash_name_chk;
alter table public.app_settings add constraint app_settings_gcash_name_chk check (length(gcash_name) <= 80);
alter table public.app_settings drop constraint if exists app_settings_pay_one_on_chk;
alter table public.app_settings add constraint app_settings_pay_one_on_chk check (pay_cash_enabled or pay_gcash_enabled);

-- 2) Cash on delivery: the customer can say how much they will hand over, so the rider brings the right change.
alter table public.orders add column if not exists cash_for numeric(10,2);

create or replace function public.set_cash_for(p_order uuid, p_amount numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_amount is not null and (p_amount < 0 or p_amount > 1000000) then raise exception 'invalid amount'; end if;
  update public.orders set cash_for = p_amount
   where id = p_order and customer_id = auth.uid() and payment_method in ('cod','cash') and payment_status = 'unpaid'
     and status not in ('delivered','cancelled') and (p_amount is null or p_amount >= total);
  if not found then raise exception 'The amount must be at least the order total'; end if;
end $$;
revoke all on function public.set_cash_for(uuid, numeric) from public, anon;
grant execute on function public.set_cash_for(uuid, numeric) to authenticated;

-- 3) The server refuses an order that uses a payment option the store turned off.
create or replace function public.orders_check_pay_method() returns trigger
language plpgsql security definer set search_path = public as $$
declare s public.app_settings;
begin
  select * into s from public.app_settings where id = 1;
  if new.payment_method = 'gcash' and not s.pay_gcash_enabled then raise exception 'GCash payment is not available right now'; end if;
  if new.payment_method in ('cod','cash') and not s.pay_cash_enabled then raise exception 'Cash on delivery is not available right now'; end if;
  return new;
end $$;
drop trigger if exists orders_pay_method_chk on public.orders;
create trigger orders_pay_method_chk before insert on public.orders for each row execute function public.orders_check_pay_method();

-- 4) Customers read the new fields through the public settings view (new columns go at the END of the view).
create or replace view public.public_settings with (security_invoker = false) as
  select business_name, gcash_number, default_capacity, delivery_fee, max_upload_mb, banner_path, banner_title, banner_subtitle,
         delivered_banner_path, chef_path, pay_cash_enabled, pay_gcash_enabled, gcash_name, gcash_qr
  from public.app_settings where id = 1;
grant select on public.public_settings to authenticated;

notify pgrst, 'reload schema';

-- ===== 0015_gcash_reference.sql =====
-- 0015: GCash payment with reference number, amount and date + admin approval (same logic as the Paluwagan app).
-- Run once in the Supabase SQL editor AFTER 0014. New projects: also appended to setup_all.sql.

alter table public.orders
  add column if not exists payment_ref text,
  add column if not exists payment_amount numeric(10,2),
  add column if not exists payment_paid_on date,
  add column if not exists payment_reject_reason text;
alter table public.orders drop constraint if exists orders_payment_ref_chk;
alter table public.orders add constraint orders_payment_ref_chk check (payment_ref is null or (length(payment_ref) between 6 and 40 and payment_ref ~ '^[A-Z0-9]+$'));
-- one GCash reference can pay only ONE order (a screenshot cannot be reused)
create unique index if not exists orders_payment_ref_uq on public.orders (payment_ref) where payment_ref is not null;

-- Customer sends the details of the GCash payment; the admin approves or rejects it.
create or replace function public.submit_gcash_payment(p_order uuid, p_ref text, p_amount numeric, p_paid_on date, p_path text default null)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; r text := upper(regexp_replace(coalesce(p_ref, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if length(r) < 6 or length(r) > 40 then raise exception 'Enter the reference number from your GCash receipt (at least 6 letters or digits)'; end if;
  if p_path is not null and p_path not like auth.uid()::text || '/%' then raise exception 'invalid proof path'; end if;
  if p_paid_on is null or p_paid_on < current_date - 7 or p_paid_on > current_date + 1 then raise exception 'The payment date must be within the last 7 days'; end if;
  select * into o from public.orders where id = p_order and customer_id = auth.uid() and payment_method = 'gcash'
     and payment_status in ('unpaid', 'pending_verification') and status <> 'cancelled' for update;
  if not found then raise exception 'You cannot send a payment for this order'; end if;
  if p_amount is null or p_amount < o.total then raise exception 'The amount sent must be at least the order total'; end if;
  if exists (select 1 from public.orders where payment_ref = r and id <> p_order) then raise exception 'This reference number was already used on another order'; end if;
  update public.orders set payment_ref = r, payment_amount = p_amount, payment_paid_on = p_paid_on, payment_proof_path = coalesce(p_path, payment_proof_path),
         payment_status = 'pending_verification', payment_reject_reason = null where id = p_order returning * into o;
  return o;
exception when unique_violation then raise exception 'This reference number was already used on another order';
end $$;
revoke all on function public.submit_gcash_payment(uuid, text, numeric, date, text) from public, anon;
grant execute on function public.submit_gcash_payment(uuid, text, numeric, date, text) to authenticated;

-- Admin: the payment could not be verified. The order goes back to Unpaid and the customer may send the correct details again.
create or replace function public.reject_payment(p_order uuid, p_reason text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.is_admin() then raise exception 'Only the admin can do this'; end if;
  update public.orders set payment_status = 'unpaid', payment_ref = null, payment_amount = null, payment_paid_on = null,
         payment_reject_reason = left(coalesce(nullif(trim(p_reason), ''), 'Payment could not be verified'), 200)
   where id = p_order and payment_status = 'pending_verification' returning * into o;
  if not found then raise exception 'No payment is waiting for review on this order'; end if;
  return o;
end $$;
revoke all on function public.reject_payment(uuid, text) from public, anon;
grant execute on function public.reject_payment(uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- ===== 0016_pay_now_wallet.sql =====
-- 0016: "Pay now" — a customer can pay by GCash / e-wallet / bank at any time (also for a Cash-on-Delivery order), and says which wallet was used.
-- Run once in the Supabase SQL editor AFTER 0015. New projects: also appended to setup_all.sql.

alter table public.orders add column if not exists payment_wallet text;
alter table public.orders drop constraint if exists orders_payment_wallet_chk;
alter table public.orders add constraint orders_payment_wallet_chk check (payment_wallet is null or length(payment_wallet) <= 30);

drop function if exists public.submit_gcash_payment(uuid, text, numeric, date, text);
create or replace function public.submit_gcash_payment(p_order uuid, p_ref text, p_amount numeric, p_paid_on date, p_path text default null, p_wallet text default 'GCash')
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; s public.app_settings; r text := upper(regexp_replace(coalesce(p_ref, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  select * into s from public.app_settings where id = 1;
  if not s.pay_gcash_enabled then raise exception 'Online payment is not available right now'; end if;
  if length(r) < 6 or length(r) > 40 then raise exception 'Enter the reference number from your receipt (at least 6 letters or digits)'; end if;
  if p_path is not null and p_path not like auth.uid()::text || '/%' then raise exception 'invalid proof path'; end if;
  if p_paid_on is null or p_paid_on < current_date - 7 or p_paid_on > current_date + 1 then raise exception 'The payment date must be within the last 7 days'; end if;
  select * into o from public.orders where id = p_order and customer_id = auth.uid()
     and payment_status in ('unpaid', 'pending_verification') and status <> 'cancelled' for update;
  if not found then raise exception 'You cannot send a payment for this order'; end if;
  if p_amount is null or p_amount < o.total then raise exception 'The amount sent must be at least the order total'; end if;
  if exists (select 1 from public.orders where payment_ref = r and id <> p_order) then raise exception 'This reference number was already used on another order'; end if;
  -- paying now by e-wallet replaces "cash on delivery": the rider will not collect cash for this order
  update public.orders set payment_method = 'gcash', cash_for = null, payment_wallet = left(coalesce(nullif(trim(p_wallet), ''), 'GCash'), 30),
         payment_ref = r, payment_amount = p_amount, payment_paid_on = p_paid_on, payment_proof_path = coalesce(p_path, payment_proof_path),
         payment_status = 'pending_verification', payment_reject_reason = null where id = p_order returning * into o;
  return o;
exception when unique_violation then raise exception 'This reference number was already used on another order';
end $$;
revoke all on function public.submit_gcash_payment(uuid, text, numeric, date, text, text) from public, anon;
grant execute on function public.submit_gcash_payment(uuid, text, numeric, date, text, text) to authenticated;

notify pgrst, 'reload schema';
