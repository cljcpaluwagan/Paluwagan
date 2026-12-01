-- Storage: the database keeps FILENAMES only; the files live in these buckets, so every device and the admin
-- can load them any time (even when the uploading phone is switched off).
-- Server-side size cap + mime allow-list are enforced by the bucket itself.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('menu-images',  'menu-images',  true,  3145728, array['image/webp','image/jpeg','image/png']),
  ('user-uploads', 'user-uploads', false, 3145728, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- menu photos: anyone signed in reads (bucket is public for CDN caching); only admin writes
create policy "menu write"  on storage.objects for insert to authenticated with check (bucket_id = 'menu-images' and public.is_admin());
create policy "menu update" on storage.objects for update to authenticated using (bucket_id = 'menu-images' and public.is_admin());
create policy "menu delete" on storage.objects for delete to authenticated using (bucket_id = 'menu-images' and public.is_admin());

-- private uploads (avatars, GCash proofs): path = <user-id>/<file>. Owner + admin only.
create policy "own upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'user-uploads' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "own read" on storage.objects for select to authenticated
  using (bucket_id = 'user-uploads' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "own delete" on storage.objects for delete to authenticated
  using (bucket_id = 'user-uploads' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
