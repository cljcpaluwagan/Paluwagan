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
