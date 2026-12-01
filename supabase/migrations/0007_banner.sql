-- Home banner that the store owner can change from the Admin app (image + two lines of text).
-- The image file lives in the public `menu-images` bucket; the database stores only the filename.
alter table public.app_settings
  add column if not exists banner_path     text,
  add column if not exists banner_title    text not null default 'Delicious Food Delivered to You!',
  add column if not exists banner_subtitle text not null default 'Good Food. Good Mood.';

-- customers read settings through this view (it never exposes the admin invite code)
create or replace view public.public_settings with (security_invoker = false) as
  select business_name, gcash_number, default_capacity, delivery_fee, max_upload_mb, banner_path, banner_title, banner_subtitle
  from public.app_settings where id = 1;
grant select on public.public_settings to authenticated;
