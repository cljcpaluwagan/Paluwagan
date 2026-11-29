-- 010: (1) Cashier manual approval: tap a pending member, enter the amount paid and the method (cash, GCash, mobile banking ...), confirm.
--      (2) Members CRUD for Admin / Cashier: rename, restore from archive, delete (only when the member has no history).
-- Run AFTER 001-009.
create or replace function record_payment(p_cycle uuid, p_member uuid, p_month text, p_method text, p_amount numeric) returns void language plpgsql security definer set search_path = public as $$
declare c cycles; total numeric;
begin perform must_be('CASHIER');
  select * into c from cycles where id = p_cycle;
  if not found or c.status not in ('ACTIVE', 'AWAITING_COMPLETION') then raise exception 'This cycle is not collecting payments'; end if;
  if not exists (select 1 from cycle_members where cycle_id = p_cycle and member_id = p_member) then raise exception 'Not a member of this cycle'; end if;
  if exists (select 1 from profiles where id = auth.uid() and member_id = p_member) then raise exception 'This is your own contribution. Use Pay my contribution, then approve it in Payment approvals.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter the amount that was paid'; end if;
  insert into payment_submissions(cycle_id, member_id, month, method, amount, reference, paid_at, status, submitted_by, decided_by, decided_at)
    values (p_cycle, p_member, p_month, left(trim(p_method), 30), p_amount, 'MANUAL', ph_today(), 'APPROVED', auth.uid(), auth.uid(), now());
  select coalesce(sum(amount), 0) into total from payment_submissions where cycle_id = p_cycle and member_id = p_member and month = p_month and status = 'APPROVED';
  if total >= c.contribution then
    insert into contributions(cycle_id, member_id, month, amount, status, method, paid_on, confirmed_by)
      values (p_cycle, p_member, p_month, c.contribution, 'PAID', left(trim(p_method), 30), ph_today(), auth.uid())
      on conflict (cycle_id, member_id, month) do update set status = 'PAID', amount = excluded.amount, method = excluded.method, paid_on = excluded.paid_on, confirmed_by = auth.uid();
  end if;
  perform audit('payment.manual', jsonb_build_object('member', p_member, 'month', p_month, 'amount', p_amount, 'method', p_method, 'total', total));
end $$;
revoke all on function record_payment(uuid, uuid, text, text, numeric) from public, anon;
grant execute on function record_payment(uuid, uuid, text, text, numeric) to authenticated;

create or replace function rename_member(p_id uuid, p_name text) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('ADMIN', 'CASHIER');
  if char_length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Enter the full name (2 to 80 letters).'; end if;
  update members set full_name = left(trim(p_name), 80) where id = p_id;
  if not found then raise exception 'Unknown member'; end if;
  perform audit('member.rename', jsonb_build_object('member', p_id, 'name', p_name));
end $$;

create or replace function restore_member(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('ADMIN', 'CASHIER');
  update members set archived = false where id = p_id;
  if not found then raise exception 'Unknown member'; end if;
  perform audit('member.restore', jsonb_build_object('member', p_id));
end $$;

create or replace function delete_member(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('ADMIN', 'CASHIER');
  if exists (select 1 from cycle_members where member_id = p_id) or exists (select 1 from payout_schedule where member_id = p_id)
     or exists (select 1 from payout_transactions where member_id = p_id) or exists (select 1 from contributions where member_id = p_id)
     or exists (select 1 from payment_submissions where member_id = p_id) or exists (select 1 from profiles where member_id = p_id) then
    raise exception 'This member has payments, a schedule or an account. Archive instead - the history is kept.'; end if;
  delete from members where id = p_id;
  perform audit('member.delete', jsonb_build_object('member', p_id));
end $$;
revoke all on function rename_member(uuid, text), restore_member(uuid), delete_member(uuid) from public, anon;
grant execute on function rename_member(uuid, text), restore_member(uuid), delete_member(uuid) to authenticated;
