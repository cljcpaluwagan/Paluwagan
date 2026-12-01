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
