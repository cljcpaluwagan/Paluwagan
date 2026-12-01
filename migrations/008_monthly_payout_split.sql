-- 008: a month's pot (contribution x members, e.g. 24 x 1000 = 24,000) is SHARED by that month's recipients,
--      not paid in full to each of them. The last release of the month gets the remainder so the month adds up exactly.
-- Run AFTER 001-007. Past payout rows are append-only (block_tx_change), so they are not rewritten here.
create or replace function confirm_payout(p_slot uuid, p_released_on date, p_ref text) returns void language plpgsql security definer set search_path = public as $$
declare s payout_schedule; c cycles; pot numeric; n int; open_left int; given numeric; amt numeric;
begin perform must_be('CASHIER');
  select * into s from payout_schedule where id = p_slot for update;
  if not found then raise exception 'Unknown payout slot'; end if;
  select * into c from cycles where id = s.cycle_id;
  if c.status not in ('ACTIVE','AWAITING_COMPLETION') then raise exception 'Cycle is not running'; end if;
  if s.status = 'RELEASED' then raise exception 'Already released'; end if;
  if s.payout_date > ph_today() then raise exception 'Not ready for release until %', s.payout_date; end if;
  if exists (select 1 from cycle_members cm where cm.cycle_id = c.id and not exists (select 1 from contributions k where k.cycle_id = c.id and k.member_id = cm.member_id and k.month = s.month and k.status = 'PAID')) then
    raise exception 'Waiting for other members'' payment for %', s.month; end if;
  select c.contribution * count(*) into pot from cycle_members where cycle_id = c.id;
  select count(*), count(*) filter (where status <> 'RELEASED' and id <> s.id) into n, open_left from payout_schedule where cycle_id = c.id and month = s.month;
  select coalesce(sum(amount), 0) into given from payout_transactions where cycle_id = c.id and scheduled_month = s.month;
  amt := case when open_left = 0 then pot - given else floor(pot / greatest(n, 1)) end;
  insert into payout_transactions(cycle_id, schedule_id, member_id, scheduled_month, scheduled_date, released_on, amount, cashier_id, reference)
    values (c.id, s.id, s.member_id, s.month, s.payout_date, p_released_on, amt, auth.uid(), nullif(trim(p_ref), ''));
  update payout_schedule set status = 'RELEASED', updated_by = auth.uid(), updated_at = now() where id = s.id;
  perform audit('payout.release', jsonb_build_object('cycle', c.id, 'member', s.member_id, 'amount', amt, 'ref', p_ref));
  perform refresh_cycle_status(c.id); end $$;
