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
