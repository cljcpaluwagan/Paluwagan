-- In-app updates. The apps read their own row on start; if latest_version > the installed version they show an update popup.
-- force_update = true  -> popup cannot be dismissed (also forced whenever installed version < min_version).
create table public.app_releases (
  app            text primary key check (app in ('client','admin')),
  latest_version text not null check (latest_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  min_version    text not null default '1.0.0' check (min_version ~ '^[0-9]+\.[0-9]+\.[0-9]+$'),
  apk_url        text not null check (apk_url ~ '^https://'),
  notes          text not null default '',
  force_update   boolean not null default true,
  published_at   timestamptz not null default now()
);
alter table public.app_releases enable row level security;
-- must be readable BEFORE login (a forced update has to block the login screen too)
create policy rel_read  on public.app_releases for select to anon, authenticated using (true);
create policy rel_admin on public.app_releases for all    to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.app_releases to anon, authenticated;
grant insert, update, delete on public.app_releases to authenticated;   -- admin only (policy rel_admin)
