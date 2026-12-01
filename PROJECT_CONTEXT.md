# EatMate Bollima — Project Handoff

## Approved design
The visual source of truth is `docs/eatmate-approved-ui.png`. Preserve the black/gold/white palette, EatMate Bollima logo, screen hierarchy, card design, spacing, mobile navigation and animations. Do not redesign without user approval.

## Stack
React + TypeScript + Tailwind; Capacitor Android; SQLite local storage; Supabase cloud database/auth/realtime; GitHub source repository.

## Client workflow
Register full name, mobile number, location and complete address. Browse menu, product details, cart, choose delivery date AND time, choose GCash/Cash/COD, submit order, track status, order history, and order-linked messaging.

## Admin workflow
Secure admin login; dashboard; view customer location/full name/address/mobile; manage order queue, menu/prices/availability; set daily order capacity and close dates; review negotiation requests; propose alternate date/time; respond to messages; update order status; daily/weekly/monthly sales reports.

## Order status sequence
Pending → Ongoing → Preparing (animated fire/cooking) → Packing (packing animation) → Delivery (animated motorcycle) → Delivered.

## Schedule status is separate
Requested / Confirmed / For Negotiation / Fully Booked / Closed. A Pending order may have a For Negotiation schedule. Customer chooses date and time. Admin controls daily maximum (example: five orders on Monday). Negotiation requests do not reserve capacity. Customer confirms a proposed reschedule before it becomes final.

## Payment
GCash, Cash, COD. Track payment status separately from order status. GCash must not be marked paid without actual verification; manual admin verification may be used in the first release.

## Security and sync rules
- Supabase is the shared source of truth; local SQLite is not shared between devices.
- Server validates menu prices, totals, roles, and booking capacity.
- Capacity reservation must be atomic to prevent concurrent overbooking.
- Offline orders remain unconfirmed drafts until accepted by server.
- Use UUIDs/idempotency keys; prevent duplicate order submissions.
- Enable/test RLS. Customers see only their own private data; Admin authorization is enforced server-side.
- Never commit service-role keys, production credentials, or signing keys.

## Current status
- [x] React + TypeScript + Tailwind scaffold
- [x] Responsive Client screens (demo UI)
- [x] Responsive Admin screens (demo UI)
- [x] Menu/cart/checkout and date/time selector UI
- [x] Order queue/status controls
- [x] Schedule capacity and negotiation UI
- [x] Messaging UI
- [x] Sales report UI
- [ ] Supabase schema, Auth, RLS
- [ ] Atomic booking and reschedule negotiation workflow
- [ ] Real-time order updates and messaging
- [ ] SQLite migrations, outbox, conflict-safe sync
- [ ] Real GCash verification/payment workflow
- [ ] Device testing, Android signing and Play Store readiness

## Important limitations
Current UI uses demo data and local React state. It resets on refresh. No real order reaches the store. Booking capacity shown is illustrative and is not safe for production until server-side atomic reservation is implemented. SQLite integration is a placeholder, not finished offline support.

## Continue instruction
Inspect the existing repository first. Preserve completed screens and approved visual design. Implement one milestone at a time. Do not invent missing business rules. Update this file after each milestone with changed files, tests, known issues, and next exact step.

## Revision 2 (architecture update)
- Client and Admin are now truly separate UIs (`src/client`, `src/admin`), selected at build time by `__APP_ROLE__`.
- Native SQLite was replaced by IndexedDB (offline snapshot cache, phone photo cache, upload/order outbox) to avoid native-plugin build risk. Supabase/PostgreSQL remains the source of truth.
- Images: database stores filenames only (`*_path`); files live in Supabase Storage (`menu-images` public, `user-uploads` private); server-side size limit set by `set_upload_limit_mb()`.
- Cost data (`order_costs`, `order_item_costs`) is admin-only.
- Auth is email + password (mobile number is profile data). Phone OTP is a future option.

## Revision 3 (UI refresh)
- Client Home: one chef hero card (banner photo, if set, sits on its right side). Admin: AdminHeader (logo unchanged + Admin Panel pill, bell, ADMIN menu), chef hero, icon KPI cards, order-status flow, new Profit & Loss / Best Sellers reports.
- New: delivered banner, Rate Your Order + feedback sheet (client), Customer Feedback card in admin order detail, Delivery Feedback page (More > Feedback). Needs `supabase/migrations/0009_feedback_delivery.sql` (also appended to setup_all.sql).
- Menu admin: full CRUD (add, edit, delete), categories are dynamic (type a new one, rename from the Edit chip), search + category filter.
- Chat: unread badge uses server read state + local marker; popups fire once per message and never for read messages.
- `src/ui/Anim.tsx` (animated icons) intentionally unchanged.
- Settings > App graphics (pencil edit): owner can replace the Delivered banner and the chef character. Needs `supabase/migrations/0010_custom_graphics.sql` (also appended to setup_all.sql).
- Status pills get a green check circle (Delivered, Paid, Confirmed, On Time, Submitted). Tailwind safelist added for the `p-*` status classes.
- Deliver now opens "Collect payment" (unpaid orders): Cash (items + delivery = total, cash received, change) or GCash confirmation. Stores cash_received/change_given. Needs `supabase/migrations/0011_cash_collection.sql`.
- Sales rule: only DELIVERED orders count as sales, dated by delivery day (`saleDate()` in lib/costing.ts; never a future day). Reports totals now use the same date range as the chart bars.
- Reports: pick any day/week/month (arrows + date picker). Totals are for the selected period; bars before it are for comparison; a "Malakas/Mahina ang benta" card compares with the previous average.

## Revision 4
- Menu: dishes with SIZES (Small/Medium/Large bilao, each with its own price + "good for N pax") and PACKAGES/promos (several dishes at one price, cost derived from the parts). Sizes = menu_items rows sharing `group_name`; packages = rows with `bundle`. Needs migration 0012.
- Costing: add ingredients right inside the recipe sheet; visible Add buttons; packages are costed automatically (src/lib/bundles.ts).
- Welcome screen: Login (top) + Sign up. Footer everywhere: version (+build) and "System Developer: Dexter M. Mornaol".
- One-tap updates: src/lib/updater.ts + native ApkInstaller plugin written by scripts/patch-android-native.mjs; CI publishes releases and writes app_releases (docs/AUTO_UPDATE.md). Package ids: com.eatmatebollima.client / .admin.
- EXISTING database: run supabase/upgrade_0009_to_0013.sql (NOT setup_all.sql, which is for a brand-new project).
- Security: migration 0013 (private feedback + anonymised view, APK link/checksum rules, input limits); supabase/security_check.sql lists the live project's settings.

## Revision 5 — Payment options (same logic as the Paluwagan app)
- Admin: More → **Payment options** (`src/admin/PaymentOptions.tsx`) with two tabs: **Cash on delivery** (customer hands cash, rider gives change) and **GCash / QR** (store GCash name + number + QR read from a screenshot of its own "Receive Money" QR; only the QR text is saved). Each option has an on/off switch; at least one must stay on (also enforced by the database).
- Client: Checkout → Payment now shows the same two tabs. Cash tab: customer picks how much they will hand over (`orders.cash_for`) and sees the change. GCash tab: store name, number (Copy), QR (Download QR → upload inside GCash), then attach the screenshot. My Orders shows the same GCash panel for unpaid GCash orders.
- Admin order detail shows "Customer will hand over ₱X → bring change ₱Y"; "Mark delivered" opens Collect payment (cash received prefilled, change computed) as before.
- New files: `src/ui/PayAccount.tsx`, `src/admin/PaymentOptions.tsx`, `src/lib/qrph.ts` (QR Ph / CRC check), `src/lib/qr.ts` (decode + redraw + save QR). New deps: `jsqr`, `@capacitor/filesystem`.
- Database: run `supabase/migrations/0014_payment_options.sql` ONCE on the existing project (also appended to setup_all.sql). It adds settings columns, `orders.cash_for`, `set_cash_for()`, a trigger that refuses a payment method the store switched off, and the new fields in `public_settings`.
- The old "GCash number" field moved from System Settings to Payment options.

## Revision 6 — GCash payment with receipt scanner, reference, amount, date + admin approval (same as Paluwagan)
- Client GCash tab (Checkout and My Orders): 1) store GCash name/number/QR, 2) **Take photo / Choose** a GCash receipt: the app reads it on the phone (OCR, `src/lib/ocr.ts`, `src/lib/receipt.ts`) and fills **Amount, Reference number, Date paid**, 3) the customer checks them. The screenshot is also saved so the admin can compare. Details are optional at checkout (pay later from My Orders) but must be valid once started.
- Admin order detail: shows Reference / Amount / Date + the screenshot, with **Approve payment** (sets Paid) and **Reject** (reason; the customer sees it and can send again).
- Database: run `supabase/migrations/0015_gcash_reference.sql` ONCE after 0014. Adds `orders.payment_ref/payment_amount/payment_paid_on/payment_reject_reason`, a UNIQUE reference (one GCash reference pays only one order), `submit_gcash_payment()` and `reject_payment()` (admin only).
- OCR engine files are added to the Client app by `scripts/copy-ocr-assets.mjs dist-client` (CI step "Add the receipt-reading engine"). If missing, the form still works by typing the details.

## Revision 7 — Pay now + automatic update check
- **Pay now**: in My Orders → order detail, any unpaid order (also Cash on Delivery) shows "Want to pay now?". It opens the same 3-step form (send money → scan receipt → check Bank/e-wallet, Amount, Reference, Date). When the admin approves, the order is Paid and the rider no longer collects cash. Run `supabase/migrations/0016_pay_now_wallet.sql` ONCE after 0015.
- **Auto-update**: the apps now ask GitHub for the newest Release (tag `build-N`, release notes `build:N`, files `EatMate-Client-vX.apk` / `EatMate-Admin-vX.apk`) as well as the `app_releases` table, and show the Update popup when the Release is newer. No secret or manual "Publish app update" is needed any more (the table still wins for min version / force update). Android always asks the user to tap Install; silent install is not possible outside the Play Store.

## Revision 8 — admin keeps a copy of the payment proof; OCR shipped by the build itself
- Admin "Collect payment" (Mark delivered) with GCash: if the customer already sent a payment, it shows their wallet, REFERENCE, amount, date and screenshot, and the admin confirms after checking the reference. If not, the admin must enter the reference (>= 6 chars), wallet, date and may attach a screenshot, so the order always keeps a copy. "Approve payment" on a GCash order without a reference opens "Record GCash payment" (same fields). Saved in `orders.payment_ref / payment_wallet / payment_paid_on / payment_amount / payment_proof_path`; a reference can be used on only one order.
- `npm run build:client` now also copies the OCR engine into `dist-client/ocr` (it no longer depends on the CI step), so the receipt scanner works in every Client APK.
- Pay form: steps are plain sections when nested inside the order's Payment card; Copy number / Take photo buttons no longer overflow or wrap.
