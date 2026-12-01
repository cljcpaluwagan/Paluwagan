import { Capacitor } from '@capacitor/core';

/** Public download page (GitHub Pages, docs/index.html). #client shows the customer app, #admin shows the admin app. */
export const SITE_URL = 'https://myapkstore.github.io/eatmateApps/';
export type AppKind = 'client' | 'admin';
export const appLink = (a: AppKind) => `${SITE_URL}#${a}`;

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* older way below */ }
  try { const t = document.createElement('textarea'); t.value = text; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch { return false; }
}

/** Opens the phone share sheet (WhatsApp, Messenger, SMS ...). Falls back to copying the link. */
export async function shareLink(title: string, text: string, url: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (Capacitor.isNativePlatform()) { const { Share } = await import('@capacitor/share'); await Share.share({ title, text, url, dialogTitle: title }); return 'shared'; }
    if (navigator.share) { await navigator.share({ title, text, url }); return 'shared'; }
  } catch (e) { if (/cancel|abort/i.test(e instanceof Error ? `${e.name} ${e.message}` : '')) return 'failed'; }
  return (await copyText(`${text}\n${url}`)) ? 'copied' : 'failed';
}

export const openExternal = (url: string) => { const w = window.open(url, '_system'); if (!w) window.location.href = url; };
