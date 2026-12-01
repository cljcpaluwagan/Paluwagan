-- 002: payment proof (bank / e-wallet screenshot) -> Cashier approval -> shows as paid for everyone.
-- Run AFTER 001_paluwagan.sql, in the same Supabase project. Safe to read top to bottom.

alter table app_settings add column if not exists pay_info text;                    -- "send your payment to ..." text members see
alter table contributions add column if not exists reference text, add column if not exists proof_id uuid;

create table payment_submissions (
  id uuid primary key default gen_random_uuid(),
  cycle_id uuid not null references cycles,
  member_id uuid not null,
  month text not null check (month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  method text not null check (char_length(method) between 2 and 30),               -- GCash, Maya, BPI ...
  amount numeric(12,2) not null check (amount > 0 and amount <= 1000000),
  reference text not null check (char_length(reference) between 4 and 40),
  paid_at date,                                                                    -- date printed on the receipt
  proof_path text,                                                                 -- private picture: <user id>/<file>.jpg
  status text not null default 'PENDING' check (status in ('PENDING','APPROVED','REJECTED')),
  submitted_by uuid not null,
  submitted_at timestamptz not null default now(),
  decided_by uuid, decided_at timestamptz, reject_reason text,
  foreign key (cycle_id, member_id) references cycle_members);
-- the same reference number can never be used twice (rejected ones may be sent again), and one open payment per member per month
create unique index pay_reference_once on payment_submissions (lower(regexp_replace(reference, '[^a-zA-Z0-9]', '', 'g'))) where status <> 'REJECTED';
create unique index pay_one_per_month on payment_submissions (cycle_id, member_id, month) where status in ('PENDING','APPROVED');

alter table payment_submissions enable row level security;
create policy ps_staff_read on payment_submissions for select using (is_staff());
create policy ps_own_read on payment_submissions for select using (submitted_by = auth.uid());
revoke all on payment_submissions from anon;
revoke insert, update, delete, truncate on payment_submissions from authenticated;   -- writes only through the functions below

create function submit_payment(p_cycle uuid, p_month text, p_method text, p_amount numeric, p_reference text, p_paid_at date, p_proof_path text)
returns uuid language plpgsql security definer set search_path = public as $$
declare mid uuid; c cycles; v uuid; ref text := left(trim(coalesce(p_reference, '')), 40); mth text := left(trim(coalesce(p_method, '')), 30);
begin
  select member_id into mid from profiles where id = auth.uid() and role = 'MEMBER';
  if mid is null then raise exception 'Only an approved member can send a payment'; end if;
  select * into c from cycles where id = p_cycle;
  if not found or c.status not in ('ACTIVE', 'AWAITING_COMPLETION') then raise exception 'This cycle is not collecting payments'; end if;
  if not exists (select 1 from cycle_members where cycle_id = p_cycle and member_id = mid) then raise exception 'You are not part of this cycle'; end if;
  if p_month is null or p_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then raise exception 'Invalid month'; end if;
  if p_amount is null or p_amount <= 0 or p_amount > 1000000 then raise exception 'Enter the amount you sent'; end if;
  if char_length(ref) < 4 then raise exception 'Enter the reference number from your receipt'; end if;
  if char_length(mth) < 2 then raise exception 'Choose the bank or e-wallet'; end if;
  if p_proof_path is not null and p_proof_path not like (auth.uid()::text || '/%') then raise exception 'Invalid picture'; end if;
  if exists (select 1 from contributions where cycle_id = p_cycle and member_id = mid and month = p_month and status = 'PAID') then raise exception 'That month is already paid'; end if;
  begin
    insert into payment_submissions(cycle_id, member_id, month, method, amount, reference, paid_at, proof_path, submitted_by)
      values (p_cycle, mid, p_month, mth, p_amount, ref, p_paid_at, p_proof_path, auth.uid()) returning id into v;
  exception when unique_violation then
    raise exception 'That reference number was already used, or you already have a payment waiting for this month';
  end;
  perform audit('payment.submit', jsonb_build_object('payment', v, 'month', p_month, 'amount', p_amount, 'method', mth));
  return v;
end $$;

create function approve_payment(p_id uuid, p_force boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare s payment_submissions; c cycles;
begin perform must_be('ADMIN', 'CASHIER');
  select * into s from payment_submissions where id = p_id and status = 'PENDING' for update;
  if not found then raise exception 'Payment not found or already decided'; end if;
  select * into c from cycles where id = s.cycle_id;
  if c.status not in ('ACTIVE', 'AWAITING_COMPLETION') then raise exception 'This cycle is not collecting payments'; end if;
  if s.amount < c.contribution and not p_force then raise exception 'The amount is less than the monthly contribution (%). Reject it, or approve with override.', c.contribution; end if;
  insert into contributions(cycle_id, member_id, month, amount, status, method, paid_on, confirmed_by, reference, proof_id)
    values (s.cycle_id, s.member_id, s.month, c.contribution, 'PAID', s.method, coalesce(s.paid_at, ph_today()), auth.uid(), s.reference, s.id)
    on conflict (cycle_id, member_id, month) do update set status = 'PAID', amount = excluded.amount, method = excluded.method, paid_on = excluded.paid_on,
      confirmed_by = auth.uid(), reference = excluded.reference, proof_id = excluded.proof_id;
  update payment_submissions set status = 'APPROVED', decided_by = auth.uid(), decided_at = now() where id = p_id;
  perform audit('payment.approve', jsonb_build_object('payment', p_id, 'member', s.member_id, 'month', s.month, 'amount', s.amount, 'forced', p_force));
end $$;

create function reject_payment(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('ADMIN', 'CASHIER');
  update payment_submissions set status = 'REJECTED', decided_by = auth.uid(), decided_at = now(), reject_reason = left(coalesce(p_reason, ''), 200) where id = p_id and status = 'PENDING';
  if not found then raise exception 'Payment not found or already decided'; end if;
  perform audit('payment.reject', jsonb_build_object('payment', p_id, 'reason', left(coalesce(p_reason, ''), 200)));
end $$;

-- What EVERY member may see: who sent money, how, and how much. No reference number and no picture.
create function payment_feed(p_cycle uuid) returns table (id uuid, member_id uuid, member_name text, month text, method text, amount numeric, status text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not has_access() then raise exception 'Not allowed'; end if;
  return query select s.id, s.member_id, m.full_name, s.month, s.method, s.amount, s.status, s.submitted_at
    from payment_submissions s join members m on m.id = s.member_id
    where s.cycle_id = p_cycle and (s.status = 'PENDING' or (s.status = 'APPROVED' and s.decided_at > now() - interval '3 days'))
    order by s.submitted_at desc limit 60;
end $$;

create function set_pay_info(p_text text) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('ADMIN', 'CASHIER');
  update app_settings set pay_info = left(coalesce(p_text, ''), 600) where id = 1;
  perform audit('settings.pay_info', '{}'::jsonb);
end $$;

revoke all on function submit_payment(uuid, text, text, numeric, text, date, text), approve_payment(uuid, boolean), reject_payment(uuid, text), payment_feed(uuid), set_pay_info(text) from public, anon;
grant execute on function submit_payment(uuid, text, text, numeric, text, date, text), approve_payment(uuid, boolean), reject_payment(uuid, text), payment_feed(uuid), set_pay_info(text) to authenticated;

-- private picture storage: a member can only put files in their own folder; only that member and staff can open them
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 3145728, array['image/jpeg', 'image/png', 'image/webp']) on conflict (id) do nothing;
create policy proofs_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'payment-proofs' and (storage.foldername(name))[1] = auth.uid()::text and public.has_access());
create policy proofs_read on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_staff()));
