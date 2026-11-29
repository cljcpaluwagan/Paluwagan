import { Capacitor } from '@capacitor/core';
import { DOWNLOAD_URL, GITHUB_REPO, IOS_URL } from '../config';
import { latestRelease } from './updateCheck';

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

/** The download link(s) members get: your own link (VITE_DOWNLOAD_URL), else the newest Android APK on GitHub; plus the iPhone link (VITE_IOS_URL) when you have one. */
export async function downloadLines(): Promise<string[]> {
  const out: string[] = [];
  let android = DOWNLOAD_URL;
  if (!android && GITHUB_REPO) { const r = await latestRelease(); android = r?.apkUrl || `https://github.com/${GITHUB_REPO}/releases/latest`; }
  if (android) out.push(`${IOS_URL ? 'Android: ' : 'Download the app: '}${android}`);
  if (IOS_URL) out.push(`iPhone: ${IOS_URL}`);
  return out;
}

/** The message the Admin sends to a member (WhatsApp / SMS / Messenger). tempPassword is optional: without it this is just the download invitation. */
export async function inviteMessage(a: { name?: string; mobile?: string; tempPassword?: string; groupTitle?: string }): Promise<string> {
  const lines = await downloadLines();
  const head = `Hello${a.name ? ' ' + a.name : ''}! ${a.groupTitle || 'Paluwagan'} app.`;
  const body: string[] = [head];
  if (lines.length) body.push('', ...lines);
  body.push('', `Log in with your mobile number${a.mobile ? ' (' + a.mobile + ')' : ''}.`);
  if (a.tempPassword) body.push(`Temporary password: ${a.tempPassword}`, 'You will be asked to choose your own new password right after you log in. Please do not share this message.');
  return body.join('\n');
}
