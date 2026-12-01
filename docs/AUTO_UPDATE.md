# One-tap auto update (Android)

**What the owner does:** push to GitHub. **What the phones do:** show "New version available" -> **Update now** -> Android asks **Install** -> done.
No Google Drive, no copying APK files.

## One-time setup
1. In Supabase run `supabase/migrations/0012_sizes_bundles_builds.sql` and `0013_security_hardening.sql` (both are also at the end of `setup_all.sql`).
2. In GitHub: repo -> Settings -> Secrets and variables -> Actions -> add
   - `SUPABASE_SERVICE_ROLE_KEY` = Supabase -> Project Settings -> API -> **service_role** key.
     Keep it ONLY here. Never put it in the app, in a `VITE_` variable or in the code (it bypasses all security rules).
   - (already needed) `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `DEBUG_KEYSTORE_BASE64`.
3. The repository must be **public** (or the APK link must be reachable without logging in), because phones download the APK from the GitHub Release.
4. Install the new APK on each phone ONCE the old way. After that, updates come from inside the app.
   The first time the app installs an update, Android asks to allow "Install unknown apps" for EatMate: switch it on, come back, tap **Update now** again.

## How a release works
- Every push to `main` builds both APKs, creates a GitHub Release (`build-<number>`), and writes the new build number + download link
  (+ SHA-256 checksum) into `app_releases`. The phones compare their **build number** (Android versionCode = the GitHub run number) with it.
- You do NOT have to change the version for every release. Change `version` in `package.json` only for bigger releases.
- Updates are optional pop-ups ("Later" allowed). To force one, tick *Force update* in Admin > Settings > Publish app update.
- Without the `SUPABASE_SERVICE_ROLE_KEY` secret the build still works; publish by hand in Admin > Settings > Publish app update.

## Safety
- Android only installs an update signed with the SAME key as the installed app (keep `DEBUG_KEYSTORE_BASE64` permanent).
- The database only accepts APK links of the form `https://github.com/<owner>/<repo>/releases/download/.../*.apk`.
- The phone verifies the SHA-256 checksum (when published) before opening the installer.
