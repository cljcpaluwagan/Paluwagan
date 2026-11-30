import { DEFAULT_SUPABASE_KEY, DEFAULT_SUPABASE_URL } from './connection';
export const DEVELOPER_CREDIT = 'System Developer Dexter M. Mornaol';
export const APP_BUILD = Number(import.meta.env.VITE_BUILD_NUMBER || 0);   // set by GitHub Actions (run number)
export const APP_VERSION = `1.0.${APP_BUILD}`;
export const NATIVE_HASH: string = import.meta.env.VITE_NATIVE_HASH || '';   // changes only when the APK itself must be reinstalled
export const GITHUB_REPO: string = import.meta.env.VITE_GITHUB_REPO || '';  // 'owner/repo' — must be public for update checks
/** The database address and public (anon) key come from the build, or, if the build has none, from what was typed on the "Not connected" screen (kept on this phone). */
const SAVED = (() => { try { return JSON.parse(localStorage.getItem('paluwagan-connection') || '{}'); } catch { return {}; } })();
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || DEFAULT_SUPABASE_URL || (typeof SAVED.url === 'string' ? SAVED.url : '');
export const SUPABASE_ANON_KEY: string = import.meta.env.VITE_SUPABASE_ANON_KEY || DEFAULT_SUPABASE_KEY || (typeof SAVED.key === 'string' ? SAVED.key : '');
/** Members log in with their MOBILE NUMBER. Supabase still needs an email, so the app builds a private one from the number (never shown, never mailed). Use a domain you own. */
export const LOGIN_DOMAIN: string = import.meta.env.VITE_LOGIN_DOMAIN || 'paluwagan.app';
/** Where members download the app. Leave empty to use the latest GitHub Release for Android. IOS_URL = your TestFlight / App Store link. */
export const DOWNLOAD_URL: string = import.meta.env.VITE_DOWNLOAD_URL || '';
export const IOS_URL: string = import.meta.env.VITE_IOS_URL || '';
export const IDLE_MINUTES = 10;   // automatic sign-out when nobody touches the app
const NO_KEYS = !SUPABASE_URL || !SUPABASE_ANON_KEY;
/** The app is REAL: it never falls back to fake demo data. Without the Supabase keys it shows a "not connected" screen. (Developers can still test offline with VITE_ALLOW_DEMO=1.) */
export const DEMO_MODE = NO_KEYS && import.meta.env.VITE_ALLOW_DEMO === '1';
export const NOT_CONNECTED = NO_KEYS && !DEMO_MODE;
