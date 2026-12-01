import { Capacitor } from '@capacitor/core';
import { APP_BUILD, IOS_URL, WEB_URL } from '../config';
import { fetchRelease, needsNative, type UpdateInfo } from './updateCheck';

let pending = ''; let pendingBundle: any = null;
/** Must run once the app has started. If it does not, the plugin rolls back to the last working version. */
export async function liveUpdateReady() {
  if (!Capacitor.isNativePlatform()) return;
  try { const { CapacitorUpdater } = await import('@capgo/capacitor-updater'); await CapacitorUpdater.notifyAppReady(); } catch { /* ignore */ }
}
/** Downloads the new web bundle from the latest GitHub Release. immediate = reload now. Otherwise it is only downloaded and is switched on by applyPendingNow() when the app goes to the background
 *  (the plugin's own "next launch" only fires after the app is fully closed, which people almost never do, so updates looked like they never applied). Returns the version, or null if nothing to do. */
export type UpdateProgress = (percent: number, status?: string) => void;
export async function applyLiveUpdate(immediate: boolean, onProgress?: UpdateProgress): Promise<string | null> {
  if (!Capacitor.isNativePlatform()) return null;
  const { release: r } = await fetchRelease();
  if (!r || r.build <= APP_BUILD || !r.zipUrl || needsNative(r) || (!immediate && pending === r.version)) return null;
  const { CapacitorUpdater } = await import('@capgo/capacitor-updater');
  onProgress?.(0, 'Preparing update…');
  let listener: { remove: () => Promise<void> } | undefined;
  try {
    if (onProgress) listener = await CapacitorUpdater.addListener('download', (event: any) => onProgress(Math.max(0, Math.min(100, Number(event?.percent) || 0)), 'Downloading update…'));
    const bundle = await CapacitorUpdater.download({ url: r.zipUrl, version: r.version, checksum: r.zipSha });
    onProgress?.(100, 'Applying update…');
    if (immediate) await CapacitorUpdater.set(bundle);
    else { await CapacitorUpdater.next(bundle); pending = r.version; pendingBundle = bundle; }
    return r.version;
  } finally { try { await listener?.remove(); } catch { /* ignore */ } }
}
/** Switches to the bundle that was downloaded in the background. Call when the app is sent to the background or sits on the login screen. */
export async function applyPendingNow() {
  if (!pendingBundle) return;
  const b = pendingBundle; pendingBundle = null;
  try { const { CapacitorUpdater } = await import('@capgo/capacitor-updater'); await CapacitorUpdater.set(b); } catch { /* the plugin keeps the old version */ }
}

export type UpdateResult =
  | { kind: 'updating'; version: string } | { kind: 'apk'; info: UpdateInfo }
  | { kind: 'current' } | { kind: 'error'; message: string };
/** The "Check for updates" button. Tells the truth: "current" only when the newest release really is the one installed. */
export async function checkNow(onProgress?: UpdateProgress): Promise<UpdateResult> {
  const { release: r, error } = await fetchRelease();
  if (!r) return { kind: 'error', message: error };
  if (r.build <= APP_BUILD) return { kind: 'current' };
  const native = Capacitor.isNativePlatform();
  if (!native) return { kind: 'current' };   // the website itself is always the newest
  if (!needsNative(r)) {
    try { const v = await applyLiveUpdate(true, onProgress); if (v) return { kind: 'updating', version: v }; } catch (e: any) {   // the small web update could not be downloaded (weak network, blocked address ...): fall back to the full APK, which the phone installs over the old app
      if (Capacitor.getPlatform() !== 'ios' && r.apkUrl) return { kind: 'apk', info: { build: r.build, version: r.version, url: r.apkUrl, notes: r.notes } };
      return { kind: 'error', message: 'Could not install the update: ' + (e?.message || 'try again') };
    }
    return { kind: 'error', message: 'Version ' + r.version + ' is out but could not be installed. Try again.' };
  }
  const url = Capacitor.getPlatform() === 'ios' ? (IOS_URL || WEB_URL) : r.apkUrl;
  if (!url) return { kind: 'error', message: 'Version ' + r.version + ' is out, but no iPhone link is set yet. Ask the Admin.' };
  return { kind: 'apk', info: { build: r.build, version: r.version, url, notes: r.notes } };
}
