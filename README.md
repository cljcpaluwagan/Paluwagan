# Paluwagan

React + Vite + Capacitor (Android) + Supabase. Tests: `npm test`.

## Set up the database (once)
1. Create a Supabase project. In **SQL Editor** run `supabase/migrations/001_paluwagan.sql` (fresh project; it is the complete schema).
2. **Authentication → Providers → Email**: keep "Confirm email" ON, set minimum password length to 8.
3. **Authentication → URL Configuration**: set Site URL to a page you own (used by the password-reset email).
4. Put `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in GitHub → Settings → Secrets → Actions. Never use the `service_role` key in the app.
5. **Create YOUR account first** in the app (Create an account). The first account ever created becomes the Admin. Everyone after is a Member waiting for approval.

## Who can do what
| | Member | Cashier | Admin |
|---|---|---|---|
| See schedule, own payments | yes | yes | yes |
| Approve registrations, add/archive members | | yes | yes |
| Record payments, set schedule, release payouts | | yes | |
| Authorize / close cycles, users & roles, logo, title | | | yes |

All of this is enforced in the database (RLS + checked functions), not by hiding buttons.

## Security built in
* Row Level Security on every table; the app key can only read what its role allows and write only through checked functions.
* A new account sees no data until a Cashier/Admin approves it. Role and membership can't be changed by the user.
* Confirmed payouts can't be edited or deleted. Every important action is in the audit log.
* Password policy (8+, letter and number), login slow-down after 5 wrong tries, automatic sign-out after 10 idle minutes.
* APK: signed, release build, no app-data backup, HTTPS only, content-security-policy.
* Take your own database backups (Supabase → Database → Backups, or `pg_dump`).

## Builds and updates
Push to `main`. GitHub Actions tests, builds a signed APK and a web bundle, and publishes a Release. The app checks the Release: normal updates install by themselves, only native changes ask for a new APK. See `.github/workflows/android.yml`. The build refuses to run without your own signing key (secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`). **Read SECURITY.md first**: it shows how to keep this source repo private while releases stay public.

## Paying by screenshot (GCash, Maya, banks)
1. Run `supabase/migrations/002_payment_proofs.sql` after 001 (same project). It also creates the private `payment-proofs` picture storage.
2. Cashier: **Home → Payment approvals**: type where members should send money (GCash number, bank account). Members see it.
3. Member: **Home → Pay / Upload proof**: take or choose the receipt screenshot. The phone reads bank, amount, reference number and date and fills the boxes (nothing leaves the phone, and the picture is NOT saved). The member checks the boxes and sends. There is no date box: the date on the receipt is used, or today if none is found.
4. Cashier checks the reference number against their own GCash / bank records and presses Approve. The month then shows as **Paid** for everyone. While waiting, every member sees "name sent ₱ via GCash, waiting for the Cashier".
Safety: the same reference number can't be used twice; one open payment per member per month; pictures are private (only the sender and staff); the reading of the picture is a help, the Cashier's approval is what counts.


## Cashier and Admin are members too
Run `supabase/migrations/003_staff_contributions.sql`. Admin: **Settings → Users & Roles → Own member record** links a Cashier/Admin account to its member record. They then pay with **Pay my contribution** like everyone else, and the OTHER staff member approves it (nobody approves their own payment).


## Group payment account + QR
Run `supabase/migrations/004_security_and_pay_account.sql`. Cashier/Admin: **Home → Payment approvals → Group payment account**: type the GCash/Maya/bank name and number, then add your own *Receive Money* QR from a screenshot. Members see only the Cashier's QR, and only after they tap **Pay by mobile**, with **Download QR** (the number is shown only if the Cashier has not added a QR); they upload it in GCash/Maya (Pay QR → Upload QR). A GCash QR cannot be invented from a number, so it comes from the Cashier's own app.


## iPhone (iOS)
The same app now runs on iPhone. The code already handles the notch / home bar, 16px text boxes (no zoom when typing), the iPhone share sheet (QR, messages) and Capacitor iOS.
1. **Apple Developer account** (USD 99/year) is required to put the app on real iPhones (TestFlight or App Store). Create the app id `com.paluwagan.app` and an **Apple Distribution** certificate + **App Store** provisioning profile.
2. GitHub → Settings → Secrets → Actions: `APPLE_TEAM_ID`, `IOS_CERT_P12_BASE64`, `IOS_CERT_PASSWORD`, `IOS_PROFILE_BASE64` (base64 of the files). For automatic TestFlight upload add `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8` (App Store Connect API key).
3. Run **Actions → Build iPhone app (iOS)**. Without the secrets it only checks that the app builds. With them it makes `paluwagan.ipa` and sends it to TestFlight.
4. Add your TestFlight public link as secret `VITE_IOS_URL`; it goes into the download message you send to members.
On a Mac you can also do: `npm run build && npm run ios:add && npm run ios:sync && npm run ios:open`, then press Run in Xcode.
Normal app updates still arrive over the air on iPhone too (same web bundle as Android). The Android APK is never offered to iPhones.

## Forgot password (Admin gives a temporary password)
Run `supabase/migrations/011_reset_handover_messages.sql` after 001-010.
1. Member: login screen → type mobile number → **Forgot Password? Request reset**. (Same reply whether or not the number exists.)
2. Admin: Home shows **Password reset requests** (or Settings → Users & Roles). Tap **Give temporary password**. It is shown once.
3. Admin taps **Send to …**: the phone share sheet opens (WhatsApp, Messenger, SMS) with a ready message: app download link, mobile number, temporary password.
4. Member logs in and must choose a new password before anything else opens. The old password and old sessions stop working immediately.
Download link in the message: your `VITE_DOWNLOAD_URL`, else the newest Android APK on your GitHub Release, plus `VITE_IOS_URL` for iPhone. Settings → **Send app download link** sends the invitation without a password.
If the **Admin** forgets their own password, another Admin gives one, or reset it in the Supabase dashboard (Authentication → Users).

## Turn over / appoint (Settings → Turn over / Appoint)
* **Cashier**: choose a member who has an account → they become Cashier, you become an **ordinary member** automatically (history and your payout kept).
* **Admin**: appoint a new Cashier (the old one becomes a member), add an **additional Admin**, hand over your own Admin position, or remove another Admin/Cashier. There is always at least one Admin.
* The new holder, the old holder and the other staff get a message about the change. The phone picks up the new role by itself within a minute.

## Messages
Admin and Cashier can start a message to each other and to any member with an account. Members write to the Admin; Admin switch **Users & Roles → Let members also write to the Cashier** adds the Cashier. All enforced in the database.

## Real mode and member logins (migration 012)
* The app is live only: there is no demo data. A build without `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` opens the "Connect to the database" screen, and the GitHub build prints a warning until the secrets are set.
* Run `supabase/migrations/012_member_logins.sql` after 011.
* **Settings → Member logins**: for every member, create a login (username = mobile number + temporary password), change the username, give a new temporary password, or delete the login (the member and history stay). Each new login must choose its own password at first sign-in.
* **Turn over / Appoint** lists all active members; those without a login are greyed out until you create one.
* **Users & Roles**: role and member-record changes are kept only when you tap **Save changes**.

**No GitHub secrets?** The app asks for the Supabase URL and anon key the first time it opens (Connect to the database screen) and keeps them on that phone. Secrets are still the better way for everyone's phone to get them automatically.

## Download links, QR and iPhone
Settings → **Download links & QR (Android / iPhone)** shows a Download button, a shareable link and a QR code for each phone type. The Android link always points to the newest APK. Optional GitHub **Variables** (Settings → Secrets and variables → Actions → Variables): `IOS_URL` (TestFlight / App Store), `WEB_URL` (the app website: iPhones open it in Safari → Share → Add to Home Screen), `DOWNLOAD_URL` (your own Android link). On the website login page the same buttons appear for visitors.

## Run these SQL files in order on Supabase
`001` … `013`, then **`014_lock_internal_functions.sql`** (security fix, required). `015_reset_gina_password.sql` is a one-time reset of Gina's password to the one on the list.
