# Security checklist (do these once)

## 1. Keep the source code PRIVATE
1. Create a second, **public, empty** repo only for releases (example `yourname/paluwagan-releases`). It holds the APK and the update bundle only. No code.
2. GitHub → your profile → Settings → Developer settings → **Fine-grained token**: only the releases repo, permission **Contents: Read and write**.
3. In the SOURCE repo → Settings → Secrets → Actions add: `RELEASE_REPO` = `yourname/paluwagan-releases`, `RELEASE_TOKEN` = the token.
4. Now make the source repo **Private** (Settings → Danger zone). The app only reads the public releases repo to check for updates, and it refuses to download from any other address.

## 2. Signing key (IMPORTANT)
The old repo contained a signing key and its password. Anyone who downloaded the repo could build an app that looks like yours. It has been removed, and the build now **fails** unless you set your own key as secrets.
```
keytool -genkeypair -v -keystore release.keystore -alias paluwagan -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 release.keystore      # paste into the secret ANDROID_KEYSTORE_BASE64
```
Secrets: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`. Keep a copy of `release.keystore` and its password somewhere safe OFFLINE; if you lose it nobody can update the app in place.
A new key means members must **uninstall and install the app once**. If the old repo was ever public, also delete its old Releases and, ideally, the old git history.

## 3. Supabase
* Run `supabase/migrations/001` → `002` → `003` → **`004_security_and_pay_account.sql`** in order.
* Authentication → Providers → Email: **Confirm email ON**, min password 8+, enable **leaked password protection** if offered.
* Authentication → **Attack Protection**: turn on **CAPTCHA** (Cloudflare Turnstile / hCaptcha) and keep the default rate limits.
* The `anon` key inside the app is meant to be public. The database is protected by Row Level Security and checked functions. **Never** put the `service_role` key in the app, in GitHub or in chat.
* Turn on **2-factor sign-in** for your Supabase account and your GitHub account. Turn on Database → **Backups**.
* Project Settings → API: do not expose extra schemas.

## 4. Payment safety built in
* Receipt pictures are read on the phone and thrown away. Nothing is uploaded or stored.
* The group GCash / Maya account can only be changed by the Cashier or Admin, every change is in the audit log (last 4 digits), and members see the "last changed" date.
* The QR text is checked (QR Ph format, checksum, reusable not single-use) in the app and again in the database. Only text is stored.
* Nobody approves their own payment. One reference number can be used once. Limits: 12 payments a day and 6 waiting per account.
* Members tell the Cashier if the account name shown in GCash is not the one in the app.
