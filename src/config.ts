import { DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from './connection';
export const DEVELOPER_CREDIT = 'System Developer Dexter M. Mornaol';
export const APP_BUILD = Number(import.meta.env.VITE_BUILD_NUMBER || 0);   // set by GitHub Actions (run number)
export const APP_VERSION = `1.0.${APP_BUILD}`;
export const NATIVE_HASH: string = import.meta.env.VITE_NATIVE_HASH || '';   // changes only when the APK itself must be reinstalled
export const GITHUB_REPO: string = import.meta.env.VITE_GITHUB_REPO || 'cljcpaluwagan/Paluwagan';  // permanent update source; GitHub Actions env overrides if repo is forked
/** The database address and public (anon) key come from the build (GitHub secrets) or from connection.ts. Nothing is typed in the app. */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL;
export const SUPABASE_ANON_KEY: string = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY;
/** Members log in with their MOBILE NUMBER. Supabase still needs an email, so the app builds a private one from the number (never shown, never mailed). Use a domain you own. */
export const LOGIN_DOMAIN: string = import.meta.env.VITE_LOGIN_DOMAIN || 'paluwagan.app';
/** Where members download the app. Leave empty to use the latest GitHub Release for Android. IOS_URL = your TestFlight / App Store link. */
export const DOWNLOAD_URL: string = import.meta.env.VITE_DOWNLOAD_URL || '';
/** The public download page (GitHub Pages, docs/index.html). The Download button, QR and Share link open this nice page instead of a bare file download. */
export const SITE_URL: string = import.meta.env.VITE_SITE_URL || 'https://cljcpaluwagan.github.io/Paluwagan/';
export const IOS_URL: string = import.meta.env.VITE_IOS_URL || '';
/** Optional: the web address of the app (e.g. your Netlify / Vercel site). iPhones without a TestFlight link can open it in Safari and use Share -> Add to Home Screen. */
export const WEB_URL: string = import.meta.env.VITE_WEB_URL || '';
export const IDLE_MINUTES = 10;   // automatic sign-out when nobody touches the app
/** The app is always live. Without a database key (GitHub secrets or connection.ts) it shows the "Connect to the database" screen instead of opening any sample data. */
export const NOT_CONNECTED = !SUPABASE_URL || !SUPABASE_ANON_KEY;
