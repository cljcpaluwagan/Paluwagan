import { Capacitor } from '@capacitor/core';
import { APP_BUILD, GITHUB_REPO, IOS_URL, NATIVE_HASH, WEB_URL } from '../config';
export interface UpdateInfo { build: number; version: string; url: string; notes: string }
export interface Release { build: number; version: string; apkUrl: string; zipUrl?: string; zipSha?: string; nativeHash?: string; notes: string }

/** Latest GitHub Release (tag "build-<number>"): the APK, the web bundle (dist.zip) and the native fingerprint in the notes.
 *  Never fails silently: when it cannot read the release it says why, so the app does not wrongly claim "up to date". */
export async function fetchRelease(): Promise<{ release: Release | null; error: string }> {
  const no = (error: string) => ({ release: null, error });
  if (!GITHUB_REPO) return no('This app build has no update address (VITE_GITHUB_REPO is empty).');
  try {
    const r = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (r.status === 404) return no('The update page was not found. The releases repo must be PUBLIC and have at least one release.');
    if (r.status === 403 || r.status === 429) return no('GitHub is limiting update checks on this network. Wait a few minutes or try another connection.');
    if (!r.ok) return no(`The update server answered with error ${r.status}.`);
    const j = await r.json();
    const build = Number(String(j.tag_name || '').replace(/\D/g, ''));
    const apk = (j.assets || []).find((a: any) => String(a.name).endsWith('.apk'));
    const zip = (j.assets || []).find((a: any) => a.name === 'dist.zip');
    if (!build || !apk) return no('The newest release has no app file yet. The build may still be running.');
    const trusted = (u: unknown) => typeof u === 'string' && u.startsWith(`https://github.com/${GITHUB_REPO}/releases/download/`);   // never download from anywhere else
    if (!trusted(apk.browser_download_url) || (zip && !trusted(zip.browser_download_url))) return no('The release files are not from the trusted address. Update refused.');
    const body = String(j.body || '');
    // the updater plugin (6.x) refuses a download without the SHA-256 of the zip: take it from GitHub's own file digest, else from the release notes
    const sha = (/^sha256:([0-9a-f]{64})$/i.exec(String(zip?.digest || ''))?.[1] || /dist:([0-9a-f]{64})/i.exec(body)?.[1] || '').toLowerCase() || undefined;
    return { release: { build, version: `1.0.${build}`, apkUrl: apk.browser_download_url, zipUrl: zip?.browser_download_url, zipSha: sha, nativeHash: /native:([0-9a-f]{8,})/.exec(body)?.[1], notes: body.slice(0, 300) }, error: '' };
  } catch { return no('No internet, or this network blocks GitHub.'); }
}
export async function latestRelease(): Promise<Release | null> { return (await fetchRelease()).release; }
/** true = the new release changed native parts (icon, plugins...) so the APK must be reinstalled. false = the web bundle alone is enough. */
export const needsNative = (r: Release) => !r.zipUrl || !r.zipSha || !r.nativeHash || !NATIVE_HASH || r.nativeHash !== NATIVE_HASH;

/** Only returns something when a NEW APK is really needed. Ordinary updates are applied in the background (liveUpdate.ts). */
export async function checkForUpdate(): Promise<UpdateInfo | null> {
  const r = await latestRelease();
  if (!r || r.build <= APP_BUILD || !needsNative(r)) return null;
  if (Capacitor.getPlatform() === 'ios') { const u = IOS_URL || WEB_URL; return u ? { build: r.build, version: r.version, url: u, notes: r.notes } : null; }   // an iPhone cannot install the Android APK: send it to TestFlight / the App Store
  return { build: r.build, version: r.version, url: r.apkUrl, notes: r.notes };
}
export async function openUrl(url: string) {
  try { const { Browser } = await import('@capacitor/browser'); await Browser.open({ url }); } catch { window.open(url, '_blank'); }
}
