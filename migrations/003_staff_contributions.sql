-- 003: Cashier and Admin are members too. They pay their own contribution with a receipt like everyone else,
-- but the OTHER staff member approves it (nobody approves or confirms their own money).
-- Run AFTER 001 and 002, in the same Supabase project.

-- 1) any account linked to a member record may send a payment (before: MEMBER role only)
create or replace function submit_payment(p_cycle uuid, p_month text, p_method text, p_amount numeric, p_reference text, p_paid_at date, p_proof_path text)
returns uuid language plpgsql security definer set search_path = public as $$
declare mid uuid; c cycles; v uuid; ref text := left(trim(coalesce(p_reference, '')), 40); mth text := left(trim(coalesce(p_method, '')), 30);
begin
  select member_id into mid from profiles where id = auth.uid() and member_id is not null;
  if mid is null then raise exception 'Your account is not linked to a member yet. Ask the Admin to link it.'; end if;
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
      values (p_cycle, mid, p_month, mth, p_amount, ref, coalesce(p_paid_at, ph_today()), p_proof_path, auth.uid()) returning id into v;   -- receipt date is read automatically; today if it could not be read
  exception when unique_violation then
    raise exception 'That reference number was already used, or you already have a payment waiting for this month';
  end;
  perform audit('payment.submit', jsonb_build_object('payment', v, 'month', p_month, 'amount', p_amount, 'method', mth));
  return v;
end $$;

-- 2) nobody approves / rejects their own payment
create or replace function approve_payment(p_id uuid, p_force boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare s payment_submissions; c cycles;
begin perform must_be('ADMIN', 'CASHIER');
  select * into s from payment_submissions where id = p_id and status = 'PENDING' for update;
  if not found then raise exception 'Payment not found or already decided'; end if;
  if s.submitted_by = auth.uid() then raise exception 'You cannot approve your own payment. Ask the other staff member.'; end if;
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

create or replace function reject_payment(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('ADMIN', 'CASHIER');
  if exists (select 1 from payment_submissions where id = p_id and submitted_by = auth.uid()) then raise exception 'You cannot reject your own payment here. Ask the other staff member.'; end if;
  update payment_submissions set status = 'REJECTED', decided_by = auth.uid(), decided_at = now(), reject_reason = left(coalesce(p_reason, ''), 200) where id = p_id and status = 'PENDING';
  if not found then raise exception 'Payment not found or already decided'; end if;
  perform audit('payment.reject', jsonb_build_object('payment', p_id, 'reason', left(coalesce(p_reason, ''), 200)));
end $$;

-- 3) staff cannot tick their own contribution as paid in Collection (it must go through a receipt + the other staff member)
create or replace function set_contribution(p_cycle uuid, p_member uuid, p_month text, p_status text, p_method text, p_paid_on date) returns void language plpgsql security definer set search_path = public as $$
declare c cycles;
begin perform must_be('ADMIN','CASHIER');
  if exists (select 1 from profiles where id = auth.uid() and member_id = p_member) then raise exception 'You cannot confirm your own contribution. Send it with Pay / Upload proof; the other staff member approves it.'; end if;
  select * into c from cycles where id = p_cycle;
  if c.status not in ('ACTIVE','AWAITING_COMPLETION') then raise exception 'Cycle is not collecting'; end if;
  insert into contributions(cycle_id, member_id, month, amount, status, method, paid_on, confirmed_by)
    values (p_cycle, p_member, p_month, c.contribution, p_status, p_method, p_paid_on, auth.uid())
    on conflict (cycle_id, member_id, month) do update set status = excluded.status, method = excluded.method, paid_on = excluded.paid_on, confirmed_by = auth.uid();
  perform audit('contribution.set', jsonb_build_object('cycle', p_cycle, 'member', p_member, 'month', p_month, 'status', p_status)); end $$;

-- 4) Admin links an account (Cashier / Admin) to its member record
create or replace function admin_link_member(p_user uuid, p_member uuid) returns void language plpgsql security definer set search_path = public as $$
declare r app_role;
begin perform must_be('ADMIN');
  select role into r from profiles where id = p_user;
  if r is null then raise exception 'Unknown user'; end if;
  if p_member is null then
    if r = 'MEMBER' then raise exception 'A member account needs its member record'; end if;
  else
    if not exists (select 1 from members where id = p_member and not archived) then raise exception 'Member not found'; end if;
    if exists (select 1 from profiles where member_id = p_member and id <> p_user) then raise exception 'That member is already linked to another account'; end if;
  end if;
  update profiles set member_id = p_member where id = p_user;
  perform audit('user.link', jsonb_build_object('user', p_user, 'member', p_member));
end $$;

revoke all on function submit_payment(uuid, text, text, numeric, text, date, text), approve_payment(uuid, boolean), reject_payment(uuid, text), set_contribution(uuid, uuid, text, text, text, date), admin_link_member(uuid, uuid) from public, anon;
grant execute on function submit_payment(uuid, text, text, numeric, text, date, text), approve_payment(uuid, boolean), reject_payment(uuid, text), set_contribution(uuid, uuid, text, text, text, date), admin_link_member(uuid, uuid) to authenticated;
