import { Capacitor } from '@capacitor/core';
import { DOWNLOAD_URL, GITHUB_REPO, IOS_URL, SITE_URL, WEB_URL } from '../config';

/** Opens the phone's share sheet (WhatsApp, Messenger, SMS ...). Falls back to the browser share, then to copying. Returns what happened. */
export async function shareText(title: string, text: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (Capacitor.isNativePlatform()) { const { Share } = await import('@capacitor/share'); await Share.share({ title, text, dialogTitle: title }); return 'shared'; }
    if (navigator.share) { await navigator.share({ title, text }); return 'shared'; }
  } catch (e: any) { if (/cancel|abort/i.test(e?.message || e?.name || '')) return 'failed'; /* otherwise try copying */ }
  return (await copyText(text)) ? 'copied' : 'failed';
}
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older way below */ }
  try { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch { return false; }
}

/** Permanent download links. The Android link always points to the NEWEST APK (so a QR printed today still works after every update). */
export interface DownloadLinks { android: string; ios: string; iosKind: 'store' | 'web' | 'none' }
export function downloadLinks(): DownloadLinks {
  const android = DOWNLOAD_URL || (GITHUB_REPO ? `https://github.com/${GITHUB_REPO}/releases/latest/download/paluwagan.apk` : '');
  const ios = IOS_URL || WEB_URL;
  return { android, ios, iosKind: IOS_URL ? 'store' : WEB_URL ? 'web' : 'none' };
}
export async function downloadLines(): Promise<string[]> {
  const l = downloadLinks(), out: string[] = [];
  if (SITE_URL) out.push(`Download page: ${SITE_URL}`);
  if (l.android) out.push(`${l.ios ? 'Android: ' : 'Download the app: '}${l.android}`);
  if (l.ios) out.push(`iPhone${l.iosKind === 'web' ? ' (open in Safari, tap Share, then Add to Home Screen)' : ''}: ${l.ios}`);
  return out;
}

/** The message the Admin sends to a member (WhatsApp / SMS / Messenger). tempPassword is optional: without it this is just the download invitation. */
export async function inviteMessage(a: { name?: string; mobile?: string; tempPassword?: string; groupTitle?: string }): Promise<string> {
  const lines = await downloadLines();
  const head = `Hello${a.name ? ' ' + a.name : ''}! ${a.groupTitle || 'Paluwagan'} app.`;
  const body: string[] = [head];
  if (lines.length) body.push('', ...lines);
  body.push('', `Log in with your username${a.mobile ? ' (' + a.mobile + ')' : ''}.`);
  if (a.tempPassword) body.push(`Temporary password: ${a.tempPassword}`, 'You will be asked to choose your own new password right after you log in. Please do not share this message.');
  return body.join('\n');
}
