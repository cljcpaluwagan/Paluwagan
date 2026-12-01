-- 017: "Mark as NOT paid" now also cancels the approved payment(s) of that month, so Collection, Reports and Payment history always agree.
-- Before: the month went back to Pending but the approved payment stayed, so the money was counted twice or looked missing.
-- The cancelled payment is kept as REJECTED with the reason "Undone by Cashier" (nothing is deleted), and the member can pay again.
-- Run AFTER 001-016, in the Supabase SQL editor.

create or replace function set_contribution(p_cycle uuid, p_member uuid, p_month text, p_status text, p_method text, p_paid_on date) returns void language plpgsql security definer set search_path = public as $$
declare c cycles; voided int := 0;
begin perform must_be('CASHIER');
  if exists (select 1 from profiles where id = auth.uid() and member_id = p_member) then raise exception 'You cannot confirm your own contribution. Send it with Pay my contribution, then approve it in Payment approvals.'; end if;
  if p_status not in ('PENDING', 'PAID') then raise exception 'Unknown status'; end if;
  select * into c from cycles where id = p_cycle;
  if c.status not in ('ACTIVE','AWAITING_COMPLETION') then raise exception 'Cycle is not collecting'; end if;
  insert into contributions(cycle_id, member_id, month, amount, status, method, paid_on, confirmed_by)
    values (p_cycle, p_member, p_month, c.contribution, p_status, p_method, p_paid_on, auth.uid())
    on conflict (cycle_id, member_id, month) do update set status = excluded.status, method = excluded.method, paid_on = excluded.paid_on, confirmed_by = auth.uid();
  if p_status = 'PENDING' then
    update payment_submissions set status = 'REJECTED', decided_by = auth.uid(), decided_at = now(), reject_reason = 'Undone by Cashier'
      where cycle_id = p_cycle and member_id = p_member and month = p_month and status = 'APPROVED';
    get diagnostics voided = row_count;
  end if;
  perform audit('contribution.set', jsonb_build_object('cycle', p_cycle, 'member', p_member, 'month', p_month, 'status', p_status, 'payments_cancelled', voided)); end $$;
grant execute on function set_contribution(uuid, uuid, text, text, text, date) to authenticated;
