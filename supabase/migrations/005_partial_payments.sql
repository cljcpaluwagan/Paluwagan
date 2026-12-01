-- 005: partial payments (automatic, no switch). A payment smaller than the monthly contribution can be approved;
-- the month only becomes PAID when the approved payments for it add up to the contribution. The rest is shown to everyone as a balance.
-- Run AFTER 001-004, in the same Supabase project.

-- 1) one payment WAITING per month (before: one waiting-or-approved, which blocked paying the balance later)
drop index if exists pay_one_per_month;
create unique index pay_one_per_month on payment_submissions (cycle_id, member_id, month) where status = 'PENDING';

-- 2) approving: add up the approved payments of that month; only a full total makes the contribution PAID
create or replace function approve_payment(p_id uuid, p_force boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare s payment_submissions; c cycles; total numeric;
begin perform must_be('ADMIN', 'CASHIER');
  select * into s from payment_submissions where id = p_id and status = 'PENDING' for update;
  if not found then raise exception 'Payment not found or already decided'; end if;
  if s.submitted_by = auth.uid() then raise exception 'You cannot approve your own payment. Ask the other staff member.'; end if;
  select * into c from cycles where id = s.cycle_id;
  if c.status not in ('ACTIVE', 'AWAITING_COMPLETION') then raise exception 'This cycle is not collecting payments'; end if;
  update payment_submissions set status = 'APPROVED', decided_by = auth.uid(), decided_at = now() where id = p_id;
  select coalesce(sum(amount), 0) into total from payment_submissions where cycle_id = s.cycle_id and member_id = s.member_id and month = s.month and status = 'APPROVED';
  if total >= c.contribution then
    insert into contributions(cycle_id, member_id, month, amount, status, method, paid_on, confirmed_by, reference, proof_id)
      values (s.cycle_id, s.member_id, s.month, c.contribution, 'PAID', s.method, coalesce(s.paid_at, ph_today()), auth.uid(), s.reference, s.id)
      on conflict (cycle_id, member_id, month) do update set status = 'PAID', amount = excluded.amount, method = excluded.method, paid_on = excluded.paid_on,
        confirmed_by = auth.uid(), reference = excluded.reference, proof_id = excluded.proof_id;
  end if;
  perform audit('payment.approve', jsonb_build_object('payment', p_id, 'member', s.member_id, 'month', s.month, 'amount', s.amount, 'total', total, 'partial', total < c.contribution));
end $$;
grant execute on function approve_payment(uuid, boolean) to authenticated;
