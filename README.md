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
