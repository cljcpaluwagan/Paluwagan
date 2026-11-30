import React, { useEffect, useState } from 'react';
import { Copy, Download, Share2, Smartphone, Apple, Globe } from 'lucide-react';
import { Phone, Card } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Note, Title } from '../components/ui';
import { copyText, downloadLinks, shareText } from '../lib/share';
import { qrDataUrl, saveQr } from '../lib/qr';
import { SITE_URL } from '../config';
import { openUrl } from '../lib/updateCheck';

/** One card per phone type: a big download button, a link anyone can share, and a QR code that opens the same link. */
function LinkCard({ icon, title, url, hint, message }: { icon: React.ReactNode; title: string; url: string; hint?: string; message: string }) {
  const { notify } = useApp();
  const [img, setImg] = useState('');
  useEffect(() => { let on = true; setImg(''); if (url) qrDataUrl(url).then(u => { if (on) setImg(u); }).catch(() => { /* no QR */ }); return () => { on = false; }; }, [url]);
  const send = async () => { const r = await shareText(title, message); if (r === 'copied') notify('Link copied. Paste it in WhatsApp, Messenger or SMS.'); };
  const copy = async () => notify((await copyText(url)) ? 'Link copied.' : 'Could not copy.');
  const save = async () => { try { await saveQr(img, title); } catch (e: any) { if (!/cancel/i.test(e?.message || '')) notify('Could not save the QR. Take a screenshot of it instead.'); } };
  if (!url) return <Card className="form"><b>{icon} {title}</b><small className="muted">{hint}</small></Card>;
  return (
    <Card className="form"><b>{icon} {title}</b>
      {img && <img className="applink-qr" src={img} alt={`QR code: ${title}`} />}
      <small className="muted center">Scan with the phone camera, or use the buttons.</small>
      <Btn onClick={() => openUrl(url)}><Download size={16} /> Download</Btn>
      <Btn tone="ghost" onClick={send}><Share2 size={16} /> Share link</Btn>
      <Btn tone="ghost" onClick={copy}><Copy size={16} /> Copy link</Btn>
      {img && <Btn tone="ghost" onClick={save}>Save QR picture</Btn>}
      {hint && <small className="muted">{hint}</small>}
    </Card>
  );
}

export default function AppLinks() {
  const { snap } = useApp();
  if (!snap) return null;
  const l = downloadLinks(), group = snap.title || 'Paluwagan';
  return (
    <Phone title="Download links & QR" active={3} back>
      <Title>Share the app</Title>
      <LinkCard icon={<Globe size={16} />} title="Download page (easiest to share)" url={SITE_URL}
        message={`${group} app: ${SITE_URL}\nOpen the link and tap Download.`}
        hint="Share this one link. Members open it and tap the Download button." />
      <LinkCard icon={<Smartphone size={16} />} title="Android (APK)" url={l.android}
        message={`${group} app (Android): ${l.android}\nOpen the file, allow "Install unknown apps" if the phone asks, then log in with your username.`}
        hint={l.android ? 'This link always gives the newest version. If the phone asks, allow "Install unknown apps" for your browser.' : 'No download address yet. Set VITE_GITHUB_REPO (or VITE_DOWNLOAD_URL) in the build.'} />
      <LinkCard icon={<Apple size={16} />} title="iPhone (iOS)" url={l.ios}
        message={l.iosKind === 'web' ? `${group} app (iPhone): ${l.ios}\nOpen it in Safari, tap Share, then "Add to Home Screen".` : `${group} app (iPhone): ${l.ios}`}
        hint={l.iosKind === 'web' ? 'Open in Safari, tap Share, then "Add to Home Screen". This is the web version of the app.' : l.iosKind === 'store' ? undefined : 'No iPhone link yet. Set VITE_IOS_URL (TestFlight / App Store) or VITE_WEB_URL (the app website) in the build.'} />
      <Note>These links contain no password. Send each member their username and temporary password separately.</Note>
    </Phone>
  );
}
