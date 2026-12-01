# Releasing a new version (with in-app update popup)

## One-time setup
1. **Permanent signing key** (required for phones to update in place):
   `bash scripts/make-debug-keystore.sh` → copy the printed base64 into the GitHub secret **DEBUG_KEYSTORE_BASE64**. Back up `eatmate-debug.keystore` somewhere safe (never commit it).
   Without it every build is signed differently and Android refuses the update ("App not installed") — users would have to uninstall first and lose local data.
2. Run `supabase/migrations/0005_app_updates.sql` in Supabase.
3. Your **currently installed** APKs were signed with a random key → uninstall them once and install the first build made with the permanent key.

## Every release
1. Bump `"version"` in `package.json` (e.g. `1.2.0`).
2. Commit, then tag and push: `git tag v1.2.0 && git push origin main --tags`
   → GitHub builds both apps and creates a Release containing
   `EatMate-Client-v1.2.0.apk` and `EatMate-Admin-v1.2.0.apk` (also available as workflow artifacts).
3. Copy each APK link from the Release page (repo must be **public** for phones to download without logging in).
4. In the **Admin app → More → Settings → Publish app update**: choose the app, enter the version, paste the link, add notes, keep **Force update** on → Publish. Do it once for Client and once for Admin.

## What users see
- The app checks quietly when opened (and at most every 6 h when reopened). **Nothing appears if they're up to date.**
- If a higher version exists: a popup with the logo, the version and notes → **Update now** opens the download; they tap Install.
- **Force update** on (default): the popup can't be dismissed. Off: they can tap *Later*, and it asks at most once a day.
- Setting **Minimum allowed** above the installed version always forces the update, even if Force is off.
- Offline phones aren't blocked (they can't check). The check also works on the login screen.
