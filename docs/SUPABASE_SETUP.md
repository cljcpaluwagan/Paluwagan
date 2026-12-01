# Supabase setup (10 minutes)

## 1. Create the project
1. supabase.com → **New project** (pick the Singapore region for the Philippines).
2. **Project Settings → API**: copy the **Project URL** and the **anon public** key. (Never use or share the `service_role` key.)

## 2. Run the database SQL
**Easiest:** open `supabase/setup_all.sql`, copy everything, paste into *SQL Editor → New query → Run* (once). It contains all five migrations in the right order. Then optionally run `supabase/seed.sql` for a sample menu.

Or run the individual files in order:
SQL Editor → paste and run each file from `supabase/migrations/`:
1. `0001_schema.sql` – tables
2. `0002_rls.sql` – security rules (customers only see their own data; costing is admin-only)
3. `0003_functions.sql` – server-side order placement, atomic booking-capacity check, reschedule, upload-limit function
4. `0004_storage.sql` – the two storage buckets with the **MB size limit** and image-type allow-list
5. `0005_app_updates.sql` – in-app update popup (see docs/RELEASING.md)
6. *(optional)* `seed.sql` – sample menu / ingredients / recipes

> **Troubleshooting:** if the app shows `permission denied for table …`, or promoting an admin says `role cannot be changed`, run `supabase/fix_permissions.sql` once in the SQL Editor (new Supabase projects don't auto-grant table access to the API roles).

## 3. Auth settings
**Authentication → Providers → Email**. For easiest testing turn **Confirm email** off (otherwise customers must click an email link before their first login).

## 4. Create your admin
1. Open the **EatMate Admin** app → it can't register (by design). Instead open the **Client** app once and register with your email, **or** add the user in *Authentication → Users*.
2. Promote that account (SQL Editor):
```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```
Customers cannot do this themselves: a database trigger blocks role changes from the API.
(Use a different email for your own customer testing.)

### Home banner
Run `supabase/migrations/0007_banner.sql` once. Then **Admin → More → Settings → Home banner** lets you pick a photo and edit the two text lines; customers see it at the top of the Home screen. The photo is stored in Supabase Storage (public `menu-images` bucket) and only its filename is saved in the database.

### More admins later (no SQL needed)
Run `supabase/migrations/0006_admin_registration.sql` once. Then **Admin app → More → Settings → Admin access** shows a one-time **admin code**. A new person installs the Admin app, taps **New admin? Register with an admin code**, fills the form and enters the code. The code changes automatically after each use (or tap **New code**). Without the code nobody can become an admin.

## 5. Connect the apps
- **Local:** copy `.env.example` → `.env`, fill in the URL + anon key.
- **GitHub Actions:** repo → *Settings → Secrets and variables → Actions* → add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Re-run the workflow.
Without these values the apps run in **Demo mode** (data only on that phone).

## 6. Realtime
Already enabled by `0002_rls.sql` for orders, messages, menu and schedule. New orders appear on the admin phone within ~1 second.

---

# How uploaded images work

```
pick photo → check type + size → resize/compress to ≤ limit (WebP)
          → saved in the phone cache (IndexedDB)         ← instant display, works offline
          → uploaded to Supabase Storage                  ← permanent, reachable when any phone is off
          → database stores the FILENAME only  (e.g. 3f2a….webp)
other device: reads filename → phone cache hit? show : download once from Storage → cache it
```
- **menu-images** bucket: public read (fast CDN caching), admin-only write.
- **user-uploads** bucket: private. Path = `<user-id>/<file>`; owner and admin only, shown through short-lived signed URLs (GCash screenshots, avatars).
- If an upload fails (no signal) the photo stays on the phone, the row is **not** saved, and the app retries automatically (every 30 s / when back online). Nothing is lost.
- Phone cache is capped at 80 MB (oldest-used files removed first). *Profile / Settings → Clear cache* frees space; photos waiting to upload are never deleted.

## Upload size limit (MB)
Three layers, so it can't be bypassed:
1. **Picker** – rejects non-images and anything over 25 MB raw (before processing).
2. **Compression** – shrinks the photo until it fits the configured limit (default 3 MB; typically 150–400 KB).
3. **Server** – the Storage bucket's `file_size_limit` rejects oversize files.

Change it in **Admin → More → Settings → Photo upload limit (1–10 MB)**. That calls `set_upload_limit_mb()`, which updates the setting *and* both buckets.

---

# Business rules implemented server-side
- Prices and totals are recalculated in the database (`place_order`); the app cannot send its own price.
- Booking capacity is checked under a row lock, so two customers can't both take the last slot.
- A full/closed date turns the order into **For negotiation**; it does *not* reserve capacity. Admin proposes a new date; the customer must accept (capacity re-checked).
- Accepting an order confirms its held slot. A negotiation order can't be accepted until the schedule is resolved.
- Retrying a failed order never duplicates it (idempotency key).
- GCash is **never** auto-marked paid: admin verifies the screenshot and taps *Payment verified*.
- Cost snapshots (`order_costs`, `order_item_costs`) are admin-only, so customers can never see your cost or margin.

## Messenger-style chat (Seen, unsend, reactions)
Run `supabase/migrations/0008_chat_features.sql` once in the SQL Editor (already included in `setup_all.sql` for new projects). Without it, messages still send but Seen / unsend / reactions will not work.
