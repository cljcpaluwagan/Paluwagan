-- Delivery time + customer feedback (rating after an order is delivered).
alter table public.orders add column if not exists delivered_at timestamptz;

create or replace function public.set_delivered_at() returns trigger language plpgsql as $$
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then new.delivered_at = now();
  elsif new.status <> 'delivered' then new.delivered_at = null; end if;
  return new;
end $$;
drop trigger if exists t_order_delivered on public.orders;
create trigger t_order_delivered before update on public.orders for each row execute function public.set_delivered_at();
update public.orders set delivered_at = updated_at where status = 'delivered' and delivered_at is null;

create table if not exists public.order_feedback (
  order_id      uuid primary key references public.orders(id) on delete cascade,
  customer_id   uuid not null references public.profiles(id) on delete cascade,
  customer_name text not null default '',
  rating        int  not null check (rating between 1 and 5),
  satisfaction  text not null default 'satisfied' check (satisfaction in ('satisfied','love','good')),
  comment       text not null default '' check (length(comment) <= 300),
  created_at    timestamptz not null default now()
);
alter table public.order_feedback enable row level security;
drop policy if exists feedback_read on public.order_feedback;
create policy feedback_read on public.order_feedback for select to authenticated using (true);   -- ratings are public (names are shortened to "First L.")
grant select on public.order_feedback to authenticated;

-- customers can only rate their OWN delivered order, once
create or replace function public.submit_feedback(p_order uuid, p_rating int, p_satisfaction text, p_comment text) returns void
language plpgsql security definer set search_path = public as $$
declare o public.orders;
begin
  select * into o from public.orders where id = p_order;
  if not found or o.customer_id <> auth.uid() then raise exception 'not allowed'; end if;
  if o.status <> 'delivered' then raise exception 'You can rate an order after it is delivered.'; end if;
  if exists (select 1 from public.order_feedback where order_id = p_order) then raise exception 'You already rated this order.'; end if;
  insert into public.order_feedback (order_id, customer_id, customer_name, rating, satisfaction, comment)
  values (p_order, auth.uid(), regexp_replace(trim(o.customer_name), '^(\S+)\s+.*?(\S)\S*$', '\1 \2.'), greatest(1, least(5, p_rating)), p_satisfaction, left(coalesce(p_comment, ''), 300));
end $$;
grant execute on function public.submit_feedback(uuid, int, text, text) to authenticated;

do $$ begin alter publication supabase_realtime add table public.order_feedback; exception when duplicate_object then null; end $$;
