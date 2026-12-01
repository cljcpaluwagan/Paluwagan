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
