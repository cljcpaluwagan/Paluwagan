-- Record how an order was really paid when it is delivered (cash received + change given).
alter table public.orders
  add column if not exists cash_received numeric(10,2),
  add column if not exists change_given  numeric(10,2);
notify pgrst, 'reload schema';
