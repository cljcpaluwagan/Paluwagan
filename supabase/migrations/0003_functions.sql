-- Server-side business logic. Prices, totals, roles and booking capacity are validated HERE, never trusted from the app.

create function public.ph_today() returns date language sql stable as $$ select (now() at time zone 'Asia/Manila')::date $$;

-- booked = orders holding a slot. Negotiation requests do NOT reserve capacity.
create function public.booked_count(p_day date, p_exclude uuid default null) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.orders
  where scheduled_date = p_day and status <> 'cancelled'
    and schedule_status in ('requested','confirmed')
    and (p_exclude is null or id <> p_exclude);
$$;

-- locks the day row so two customers cannot take the last slot at the same time
create function public.lock_day(p_day date) returns public.day_schedule
language plpgsql security definer set search_path = public as $$
declare d public.day_schedule;
begin
  insert into public.day_schedule (day, capacity)
  values (p_day, (select default_capacity from public.app_settings where id = 1))
  on conflict (day) do nothing;
  select * into d from public.day_schedule where day = p_day for update;
  return d;
end $$;

-- calendar data for the client app: counts only, no private data
create function public.get_availability(p_from date, p_to date)
returns table (day date, capacity int, booked int, closed boolean)
language sql stable security definer set search_path = public as $$
  select g::date,
         coalesce(s.capacity, (select default_capacity from public.app_settings where id = 1)),
         public.booked_count(g::date),
         coalesce(s.closed, false)
  from generate_series(p_from, p_to, interval '1 day') g
  left join public.day_schedule s on s.day = g::date
  where auth.uid() is not null;
$$;

create function public.place_order(
  p_key text, p_date date, p_time text, p_method text, p_note text, p_items jsonb, p_proof text default null
) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  prof public.profiles;
  st public.app_settings;
  d public.day_schedule;
  o public.orders;
  it record;
  v_sub numeric := 0; v_cogs numeric := 0; v_sched text; v_code text; v_n int;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_method not in ('gcash','cash','cod') then raise exception 'invalid payment method'; end if;
  if p_key is null or length(p_key) < 8 then raise exception 'missing idempotency key'; end if;

  -- idempotent retry: same key returns the same order instead of creating a duplicate
  select * into o from public.orders where customer_id = uid and idempotency_key = p_key;
  if found then return o; end if;

  if p_date < public.ph_today() then raise exception 'date is in the past'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'cart is empty'; end if;

  if p_proof is not null and p_proof not like uid::text || '/%' then raise exception 'invalid proof path'; end if;
  select * into prof from public.profiles where id = uid;
  if prof.full_name = '' or prof.mobile = '' or prof.address = '' then raise exception 'complete your profile first'; end if;
  select * into st from public.app_settings where id = 1;

  d := public.lock_day(p_date);            -- serialises concurrent bookings for this day

  -- decide schedule status
  v_n := public.booked_count(p_date);
  v_sched := case when d.closed or v_n >= d.capacity then 'for_negotiation' else 'requested' end;

  v_code := 'EMB' || to_char(p_date,'YYYYMMDD') || '-' ||
            lpad(((select count(*) from public.orders where code like 'EMB'||to_char(p_date,'YYYYMMDD')||'-%') + 1)::text, 3, '0');

  insert into public.orders (code, customer_id, customer_name, mobile, address, scheduled_date, scheduled_time,
                             schedule_status, payment_method, payment_proof_path, payment_status, subtotal, delivery_fee, total, note, idempotency_key)
  values (v_code, uid, prof.full_name, prof.mobile, prof.address, p_date, left(p_time,12),
          v_sched, p_method, p_proof, case when p_proof is not null then 'pending_verification' else 'unpaid' end,
          0, st.delivery_fee, 0, left(coalesce(p_note,''),300), p_key)
  returning * into o;

  for it in
    select (e->>'id')::uuid as id, (e->>'qty')::int as qty from jsonb_array_elements(p_items) e
  loop
    declare m public.menu_items; v_cost numeric; v_item uuid;
    begin
      if it.qty is null or it.qty < 1 or it.qty > 50 then raise exception 'invalid quantity'; end if;
      select * into m from public.menu_items where id = it.id and available;
      if not found then raise exception 'an item is no longer available'; end if;
      select coalesce(sum(r.qty * i.unit_cost), 0) into v_cost
        from public.recipe_lines r join public.ingredients i on i.id = r.ingredient_id where r.menu_item_id = m.id;
      insert into public.order_items (order_id, menu_item_id, name, qty, unit_price)
        values (o.id, m.id, m.name, it.qty, m.price) returning id into v_item;
      insert into public.order_item_costs (item_id, unit_cost) values (v_item, round(v_cost,2));
      v_sub := v_sub + m.price * it.qty;
      v_cogs := v_cogs + round(v_cost,2) * it.qty;
    end;
  end loop;

  update public.orders set subtotal = v_sub, total = v_sub + st.delivery_fee
    where id = o.id returning * into o;
  insert into public.order_costs (order_id, cogs) values (o.id, v_cogs);
  return o;
end $$;

-- admin counter-offers a different date/time (does not reserve capacity)
create function public.propose_reschedule(p_order uuid, p_date date, p_time text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_date < public.ph_today() then raise exception 'date is in the past'; end if;
  update public.orders set proposed_date = p_date, proposed_time = left(p_time,12), schedule_status = 'for_negotiation'
   where id = p_order and status not in ('delivered','cancelled') returning * into o;
  if not found then raise exception 'order not found or already closed'; end if;
  return o;
end $$;

-- customer accepts or declines the proposal; acceptance re-checks capacity atomically
create function public.respond_reschedule(p_order uuid, p_accept boolean)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; d public.day_schedule;
begin
  select * into o from public.orders where id = p_order and customer_id = auth.uid() for update;
  if not found or o.proposed_date is null then raise exception 'no proposal to answer'; end if;
  if p_accept then
    d := public.lock_day(o.proposed_date);
    if d.closed or public.booked_count(o.proposed_date, o.id) >= d.capacity then
      raise exception 'that date just filled up — please message the store';
    end if;
    update public.orders set scheduled_date = proposed_date, scheduled_time = proposed_time,
      proposed_date = null, proposed_time = null, schedule_status = 'confirmed' where id = o.id returning * into o;
  else
    update public.orders set proposed_date = null, proposed_time = null where id = o.id returning * into o;
  end if;
  return o;
end $$;

-- admin confirms a requested / negotiated schedule (fails if the day is full)
create function public.confirm_schedule(p_order uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders; d public.day_schedule;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select * into o from public.orders where id = p_order for update;
  if not found then raise exception 'order not found'; end if;
  d := public.lock_day(o.scheduled_date);
  if d.closed or public.booked_count(o.scheduled_date, o.id) >= d.capacity then
    raise exception 'date is full or closed — propose another date';
  end if;
  update public.orders set schedule_status = 'confirmed', proposed_date = null, proposed_time = null
    where id = o.id returning * into o;
  return o;
end $$;

-- customer attaches a GCash screenshot later; admin still verifies manually (never auto-marked paid)
create function public.attach_payment_proof(p_order uuid, p_path text)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  if p_path not like auth.uid()::text || '/%' then raise exception 'invalid proof path'; end if;
  update public.orders set payment_proof_path = p_path, payment_status = 'pending_verification'
   where id = p_order and customer_id = auth.uid() and payment_method = 'gcash'
     and payment_status in ('unpaid','pending_verification') and status <> 'cancelled'
   returning * into o;
  if not found then raise exception 'cannot attach proof to this order'; end if;
  return o;
end $$;

create function public.cancel_order(p_order uuid)
returns public.orders language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  update public.orders set status = 'cancelled'
   where id = p_order and ((customer_id = auth.uid() and status = 'pending') or public.is_admin())
     and status not in ('delivered','cancelled')
   returning * into o;
  if not found then raise exception 'order cannot be cancelled'; end if;
  return o;
end $$;

-- one call changes the real server-side upload cap (both buckets) and the app setting
create function public.set_upload_limit_mb(p_mb int) returns void
language plpgsql security definer set search_path = public, storage as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_mb < 1 or p_mb > 10 then raise exception 'limit must be 1-10 MB'; end if;
  update public.app_settings set max_upload_mb = p_mb where id = 1;
  update storage.buckets set file_size_limit = p_mb * 1048576 where id in ('menu-images','user-uploads');
end $$;

revoke all on function public.place_order, public.propose_reschedule, public.respond_reschedule, public.confirm_schedule,
  public.cancel_order, public.attach_payment_proof, public.set_upload_limit_mb, public.get_availability, public.lock_day, public.booked_count from public, anon;
grant execute on function public.place_order, public.propose_reschedule, public.respond_reschedule, public.confirm_schedule,
  public.cancel_order, public.attach_payment_proof, public.set_upload_limit_mb, public.get_availability to authenticated;
