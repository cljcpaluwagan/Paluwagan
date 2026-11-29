-- 006: ONLY the Cashier approves / rejects payments (cash included), marks contributions in Collection, and edits the Cashier account.
-- The Admin can still see everything (read only). Run AFTER 001-005, in the same Supabase project.

create or replace function approve_payment(p_id uuid, p_force boolean default false) returns void language plpgsql security definer set search_path = public as $$
declare s payment_submissions; c cycles; total numeric;
begin perform must_be('CASHIER');
  select * into s from payment_submissions where id = p_id and status = 'PENDING' for update;
  if not found then raise exception 'Payment not found or already decided'; end if;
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

create or replace function reject_payment(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('CASHIER');
  update payment_submissions set status = 'REJECTED', decided_by = auth.uid(), decided_at = now(), reject_reason = left(coalesce(p_reason, ''), 200) where id = p_id and status = 'PENDING';
  if not found then raise exception 'Payment not found or already decided'; end if;
  perform audit('payment.reject', jsonb_build_object('payment', p_id, 'reason', left(coalesce(p_reason, ''), 200)));
end $$;

create or replace function set_contribution(p_cycle uuid, p_member uuid, p_month text, p_status text, p_method text, p_paid_on date) returns void language plpgsql security definer set search_path = public as $$
declare c cycles;
begin perform must_be('CASHIER');
  if exists (select 1 from profiles where id = auth.uid() and member_id = p_member) then raise exception 'You cannot confirm your own contribution. Send it with Pay my contribution, then approve it in Payment approvals.'; end if;
  select * into c from cycles where id = p_cycle;
  if c.status not in ('ACTIVE','AWAITING_COMPLETION') then raise exception 'Cycle is not collecting'; end if;
  insert into contributions(cycle_id, member_id, month, amount, status, method, paid_on, confirmed_by)
    values (p_cycle, p_member, p_month, c.contribution, p_status, p_method, p_paid_on, auth.uid())
    on conflict (cycle_id, member_id, month) do update set status = excluded.status, method = excluded.method, paid_on = excluded.paid_on, confirmed_by = auth.uid();
  perform audit('contribution.set', jsonb_build_object('cycle', p_cycle, 'member', p_member, 'month', p_month, 'status', p_status)); end $$;

create or replace function set_pay_info(p_text text) returns void language plpgsql security definer set search_path = public as $$
begin perform must_be('CASHIER');
  update app_settings set pay_info = left(coalesce(p_text, ''), 600) where id = 1;
  perform audit('settings.pay_info', '{}'::jsonb);
end $$;

create or replace function set_pay_account(p_method text, p_name text, p_number text, p_qr text) returns void language plpgsql security definer set search_path = public as $$
declare m text := left(trim(coalesce(p_method, '')), 20); n text := left(regexp_replace(trim(coalesce(p_name, '')), '[<>{}]', '', 'g'), 80);
        num text := regexp_replace(trim(coalesce(p_number, '')), '[\s()-]', '', 'g'); q text := nullif(trim(coalesce(p_qr, '')), ''); old app_settings;
begin perform must_be('CASHIER');
  num := regexp_replace(num, '^\+', ''); if num ~ '^639\d{9}$' then num := '0' || substr(num, 3); end if;
  if char_length(m) < 2 then raise exception 'Choose GCash, Maya or the bank'; end if;
  if char_length(n) < 2 then raise exception 'Enter the account name'; end if;
  if m in ('GCash', 'Maya', 'GoTyme', 'SeaBank') then
    if num !~ '^09\d{9}$' then raise exception 'Enter the 11-digit mobile number (09XX XXX XXXX)'; end if;
  elsif num !~ '^\d{6,25}$' then raise exception 'Enter the account number (digits only)'; end if;
  if q is not null then
    if char_length(q) > 700 or q !~ '^[\x20-\x7e]+$' or q not like '000201%' then raise exception 'That is not a QR Ph payment code'; end if;
    if substr(q, 7, 6) <> '010211' then raise exception 'Use the reusable Receive Money QR, not a single-payment QR'; end if;
    if not emv_crc_ok(q) then raise exception 'The QR failed its safety check. Take a new screenshot'; end if;
  end if;
  select * into old from app_settings where id = 1;
  update app_settings set pay_method = m, pay_name = n, pay_number = num, pay_qr = q, pay_updated_at = now(), pay_updated_by = auth.uid() where id = 1;
  -- changing where the money goes is the most sensitive edit in the app: it is always logged (last 4 digits only) and members see the change date
  perform audit('settings.pay_account', jsonb_build_object('method', m, 'name', n, 'number_tail', right(num, 4), 'old_tail', right(coalesce(old.pay_number, ''), 4), 'has_qr', q is not null, 'qr_changed', old.pay_qr is distinct from q));
end $$;

grant execute on function approve_payment(uuid, boolean), reject_payment(uuid, text), set_contribution(uuid, uuid, text, text, text, date), set_pay_info(text), set_pay_account(text, text, text, text) to authenticated;
