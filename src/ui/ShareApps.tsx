import { useEffect, useState } from 'react';
import { Copy, ExternalLink, Share2 } from 'lucide-react';
import { useApp } from '../data/store';
import { appLink, copyText, openExternal, shareLink, type AppKind } from '../lib/share';
import { qrDataUrl } from '../lib/qr';
import { TopBar } from './kit';
import type { Nav } from '../admin/AdminApp';

const COPY: Record<AppKind, { title: string; msg: string }> = {
  client: { title: 'Client app (customers)', msg: 'EatMate Bollima – order food on your phone. Open the link and tap Download:' },
  admin: { title: 'Admin app (staff only)', msg: 'EatMate Admin app for staff. Open the link and tap Download:' },
};

/** One card: QR code + share / copy / open buttons for one app's download page. */
export function ShareCard({ app, title }: { app: AppKind; title?: string }) {
  const { toast } = useApp();
  const url = appLink(app), c = COPY[app];
  const [img, setImg] = useState('');
  useEffect(() => { let on = true; qrDataUrl(url).then(u => { if (on) setImg(u); }).catch(() => { /* no QR */ }); return () => { on = false; }; }, [url]);
  const send = async () => { if ((await shareLink(c.title, c.msg, url)) === 'copied') toast('Link copied. Paste it in Messenger, WhatsApp or SMS.', 'ok'); };
  const copy = async () => { const ok = await copyText(url); toast(ok ? 'Link copied ✓' : 'Could not copy the link', ok ? 'ok' : 'err'); };
  return (
    <div className="card mt-3 text-center">
      <b className="font-display text-[17px]">{title ?? c.title}</b>
      {img ? <img src={img} alt={`QR code: ${c.title}`} className="mx-auto mt-3 h-56 w-56 rounded-2xl bg-white p-2" /> : <div className="mx-auto mt-3 h-56 w-56 animate-pulse rounded-2xl bg-black/5" />}
      <p className="mt-2 text-[12px] text-[color:var(--muted)]">Scan with the phone camera, or use the buttons.</p>
      <button className="btn mt-3" onClick={() => openExternal(url)}><ExternalLink size={16} /> Open download page</button>
      <button className="btn-line mt-2" onClick={send}><Share2 size={16} /> Share link</button>
      <button className="btn-line mt-2" onClick={copy}><Copy size={16} /> Copy link</button>
      <p className="mt-2 break-all text-[11px] text-[color:var(--muted)]">{url}</p>
      <p className="mt-1 text-[11px] text-[color:var(--muted)]">If the phone says “File might be harmful”, tap Download anyway, then allow “Install unknown apps”.</p>
    </div>
  );
}

/** Admin → More → Share apps: both QR codes. */
export function ShareAppsPage({ nav }: { nav: Nav }) {
  return (<><TopBar title="Share apps" onBack={() => nav.go({ more: null })} /><div className="scroll">
    <p className="text-[13px] text-[color:var(--muted)]">Send customers the Client link. Send the Admin link only to staff you trust.</p>
    <ShareCard app="client" /><ShareCard app="admin" />
  </div></>);
}
