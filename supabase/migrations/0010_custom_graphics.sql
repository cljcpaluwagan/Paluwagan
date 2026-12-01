-- Owner-uploaded artwork (Settings > App graphics): the "Delivered" banner and the chef character.
alter table public.app_settings
  add column if not exists delivered_banner_path text,
  add column if not exists chef_path             text;

create or replace view public.public_settings with (security_invoker = false) as
  select business_name, gcash_number, default_capacity, delivery_fee, max_upload_mb, banner_path, banner_title, banner_subtitle,
         delivered_banner_path, chef_path
  from public.app_settings where id = 1;
grant select on public.public_settings to authenticated;

-- make the API see the new columns right away
notify pgrst, 'reload schema';
