# EatMate Bollima — Client and Admin Android Apps

React + TypeScript + Tailwind + Capacitor, backed by Supabase (PostgreSQL). Two **separate apps** built from one codebase:

| | Client | Admin |
|---|---|---|
| Package | `com.eatmatebollima.client` | `com.eatmatebollima.admin` |
| Name | EatMate Bollima | EatMate Admin |
| Entry | `src/client/` (menu, cart, schedule, GCash/COD, live order tracking with animated fire, chat) | `src/admin/` (dashboard, order queue + kitchen process, customers, schedule control, menu, costing, reports, settings) |
| APK | `EatMate-Client-v<version>.apk` | `EatMate-Admin-v<version>.apk` |

The role is a **compile-time constant** (`__APP_ROLE__`, set by `vite build --mode client|admin`), so each APK contains only its own screens — the Admin APK has no customer UI and the Client APK has no admin/costing code.

## Quick start
```bash
npm install
npm run dev:client      # http://localhost:5173
npm run dev:admin       # http://localhost:5174
```
With no Supabase keys the apps run in **Demo mode** (local data; demo logins are one tap on the login screens). To go live follow **docs/SUPABASE_SETUP.md**.

## Build APKs
- **GitHub Actions** (recommended): add secrets `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, push to `main`, run *Build EatMate Android APKs*, download both artifacts.
- **Local** (one app per clean checkout): `npm run build:client && node scripts/use-capacitor-config.mjs client && npx cap add android && python3 scripts/make-android-icons.py client && npx cap sync android && cd android && ./gradlew assembleDebug`

## Updates
Quiet in-app update popup with force-update option — see **docs/RELEASING.md** (needs a one-time permanent signing key).

## Project map
```
src/client/   customer app            src/admin/    admin app
src/ui/       shared kit + Fire/Pack/Rider animations
src/data/     repo interface · supabaseRepo · demoRepo · store (session, offline cache, drafts, realtime)
src/lib/      media (compress · phone cache · upload queue) · costing · idb · format
supabase/     migrations 0001-0004 + seed.sql
```

## Not done yet (be honest before publishing)
Push notifications (FCM), automatic GCash verification (verification is manual by design), phone/SMS login (email + password today), signed release keystore / Play Store listing, automated tests, and a Supabase security review of your own data before real customers. See the end of docs/SUPABASE_SETUP.md for the rules already enforced server-side.

Never put a Supabase `service_role` key, signing keys, or customer data in this repository.

## Messages & notifications
- Client chat and Admin messages use the same Supabase `messages` table with realtime, so **both apps must be connected to Supabase**. In **Demo mode** each app keeps its own private data, so a message sent from the Client app can never appear in the Admin app (even on the same phone).
- While an app is open: a toast + vibration appears for a new message, the Chat tab (Client) / More tab and Messages list (Admin) show unread counts, and customers are told when their order moves to Preparing / Packing / On Delivery / Delivered or when the store proposes a new schedule.
- Not included yet: alerts while the app is closed. That needs Firebase push (FCM) — requires your own Firebase project.

## Still getting `app-debug.apk` or the blue X icon?
GitHub is running an old workflow file. Open the Actions run: it must contain the steps **Per-app launcher icon + splash** and **Name the APK**, and the artifacts must be called `EatMate-Client-APK` / `EatMate-Admin-APK` (capital letters) containing `EatMate-Client-v<version>.apk`. If not, replace `.github/workflows/android-apks.yml` with `ci/android-apks.yml` (see `ci/README.txt`). The icon is now also applied by a Capacitor hook (`scripts/apply-android-icons.mjs`, pre-built PNGs in `resources/android-icons/`), so it no longer depends on Python in the workflow. Uninstall the old app once before installing a build with a different signing key.
