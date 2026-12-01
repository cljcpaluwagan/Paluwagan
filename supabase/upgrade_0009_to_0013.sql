-- UPGRADE for an EXISTING project: runs migrations 0009 to 0013 only (feedback, custom graphics, cash collection, sizes/packages, security).
-- Safe to run more than once. Do NOT run setup_all.sql on a project that already has tables.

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
