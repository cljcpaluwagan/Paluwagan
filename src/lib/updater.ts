// One-tap app updates on Android: download the new APK inside the app, then open Android's installer.
// The native side is a tiny Capacitor plugin (ApkInstaller) written into the Android project by scripts/patch-android-native.mjs.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

interface ApkInstallerPlugin {
  info(): Promise<{ versionName: string; versionCode: number }>;
  install(o: { url: string; sha256?: string }): Promise<void>;
  addListener(ev: 'progress', cb: (e: { percent: number }) => void): Promise<PluginListenerHandle>;
}
const Native = registerPlugin<ApkInstallerPlugin>('ApkInstaller');
export const isAndroidApp = () => { try { return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'; } catch { return false; } };

let buildCache: number | null | undefined;
/** The installed build number (Android versionCode = the CI run number), or null in a browser. */
export async function installedBuild(): Promise<number | null> {
  if (buildCache !== undefined) return buildCache;
  if (!isAndroidApp()) return (buildCache = null);
  try { buildCache = Number((await Native.info()).versionCode) || null; } catch { buildCache = null; }
  return buildCache;
}

const IN_APP_INSTALL = false;
export type InstallResult = 'started' | 'needs-permission';
/** Downloads the APK (reporting progress) and hands it to Android's installer. */
/** Only GitHub release downloads are installed inside the app (anything else is opened in the browser for the user to judge). */
export const isTrustedApkUrl = (u: string) => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\/\S+\.apk$/.test(u);
export async function downloadAndInstall(url: string, onProgress: (pct: number) => void, sha256?: string | null): Promise<InstallResult> {
  // In-app silent install needs REQUEST_INSTALL_PACKAGES, which makes Google Play Protect block sideloaded APKs. So the download always opens in the browser.
  if (!IN_APP_INSTALL || !isAndroidApp() || !isTrustedApkUrl(url)) { const w = window.open(url, '_system'); if (!w) window.location.href = url; return 'started'; }
  const h = await Native.addListener('progress', e => onProgress(e.percent));
  try { await Native.install({ url, sha256: sha256 || undefined }); return 'started'; }
  catch (e) { if (e instanceof Error && e.message.includes('NEEDS_PERMISSION')) return 'needs-permission'; throw e; }
  finally { void h.remove(); }
}
