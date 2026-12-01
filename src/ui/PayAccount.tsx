import { useEffect, useRef, useState } from 'react';
import { Copy, Download, Loader2, QrCode, ScanLine } from 'lucide-react';
import { useApp } from '../data/store';
import { peso } from '../lib/format';
import { Field } from './kit';
import { checkQrPayload } from '../lib/qrph';
import { copyText } from '../lib/share';
import { decodeQrImage, qrDataUrl, saveQr } from '../lib/qr';

export interface GcashAccount { name: string; number: string; qr: string }

function useQrImage(qr: string) {
  const [img, setImg] = useState('');
  useEffect(() => { let on = true; setImg(''); if (qr) qrDataUrl(qr).then(u => { if (on) setImg(u); }).catch(() => { /* no QR shown */ }); return () => { on = false; }; }, [qr]);
  return img;
}

/** Customers: the store's GCash name, number and QR, with Copy number and Download QR (to upload inside GCash). Admin preview passes `account`. */
export function PayAccountView({ amount, account }: { amount?: number; account?: GcashAccount }) {
  const { snap, toast } = useApp(); const st = snap.settings;
  const a: GcashAccount = account ?? { name: st.gcashName, number: st.gcashNumber, qr: st.gcashQr };
  const img = useQrImage(a.qr);
  const share = async () => { try { await saveQr(img, `GCash-${a.name || 'EatMate'}`); } catch (e) { if (!/cancel/i.test(e instanceof Error ? e.message : '')) toast('Could not save the QR. Take a screenshot of it instead.', 'err'); } };
  const copy = async () => toast((await copyText(a.number)) ? 'Number copied ✓' : 'Could not copy. Please type the number.', 'ok');
  return (
    <div className="card !border-blue-200 !bg-blue-50 text-blue-900">
      <b>Pay with GCash</b>
      {amount != null && <p className="mt-1 text-[13px]">Send exactly <b>{peso(amount)}</b>. Your order is marked paid only after the store checks your payment.</p>}
      {(a.name || a.number) && (
        <div className="mt-3 overflow-hidden rounded-2xl bg-white p-3">
          <small className="text-[11px] font-bold uppercase text-blue-900/60">GCash · {a.name || 'EatMate'}</small>
          <div className="mt-1 flex items-center justify-between gap-2"><strong className="min-w-0 break-all text-[17px] tracking-wide">{a.number || '—'}</strong>{a.number && <button type="button" className="btn-line btn-sm flex-none !px-2.5 !py-2" onClick={copy} aria-label="Copy number" title="Copy number"><Copy size={16} /></button>}</div>
        </div>)}
      {a.qr ? (
        <div className="mt-3 text-center">
          {img ? <img src={img} alt={`GCash QR of ${a.name || 'the store'}`} className="mx-auto h-60 w-60 rounded-2xl bg-white p-2" /> : <div className="mx-auto grid h-60 w-60 place-items-center rounded-2xl bg-white/70"><QrCode className="text-blue-900/40" size={36} /></div>}
          {img && <button type="button" className="btn btn-sm mx-auto mt-3" onClick={share}><Download size={15} /> Download QR</button>}
          <p className="mt-2 text-[12px] text-blue-900/80">Open GCash → <b>QR / Scan</b> → <b>Upload QR</b>, then pick the downloaded picture{a.name ? <>. Check that the name shown is <b>{a.name}</b></> : ''}.</p>
        </div>) : <p className="mt-3 text-[12.5px] text-blue-900/80">Send to the GCash number above.</p>}
    </div>
  );
}

/** Admin: type the GCash name + number once and read the QR from a screenshot of the store's own "Receive Money" QR. Only the QR text is saved. */
export function GcashSetup({ value, onChange }: { value: GcashAccount; onChange: (v: GcashAccount) => void }) {
  const { toast } = useApp(); const img = useQrImage(value.qr); const file = useRef<HTMLInputElement>(null); const [busy, setBusy] = useState(false); const [qrName, setQrName] = useState('');
  const read = async (f?: File) => {
    if (!f) return; setBusy(true);
    try {
      const text = await decodeQrImage(f); if (!text) return toast('No QR found in that picture. Use a clear screenshot of your Receive Money QR.', 'err');
      const c = checkQrPayload(text); if (!c.ok) return toast(c.error, 'err');
      setQrName(c.name ?? ''); onChange({ ...value, qr: text, name: value.name.trim() ? value.name : (c.name ?? '') });
      toast('QR read. Check the name and number, then Save.', 'ok');
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not read the picture', 'err'); } finally { setBusy(false); }
  };
  return (
    <div>
      <Field label="GCash account name"><input className="input" maxLength={80} placeholder="Juan Dela Cruz" value={value.name} onChange={e => onChange({ ...value, name: e.target.value })} /></Field>
      <Field label="GCash mobile number"><input className="input" inputMode="tel" maxLength={30} placeholder="09XX XXX XXXX" value={value.number} onChange={e => onChange({ ...value, number: e.target.value })} /></Field>
      <button type="button" className="btn-line btn-sm mt-3" disabled={busy} onClick={() => file.current?.click()}>{busy ? <Loader2 className="animate-spin" size={16} /> : <ScanLine size={16} />} {value.qr ? 'Replace QR' : 'Add my QR from a screenshot'}</button>
      <input ref={file} type="file" accept="image/*" hidden onChange={e => { void read(e.target.files?.[0]); e.target.value = ''; }} />
      {img ? <div className="mt-3 text-center"><img src={img} alt="QR preview" className="mx-auto h-48 w-48 rounded-2xl bg-white p-2 ring-1 ring-black/10" />{qrName && <small className="mt-1 block text-[12px] text-[color:var(--muted)]">This QR belongs to: <b>{qrName}</b></small>}
        <button type="button" className="btn-line btn-sm mt-2" onClick={() => { setQrName(''); onChange({ ...value, qr: '' }); }}>Remove QR</button></div>
        : <p className="mt-3 rounded-xl bg-black/[.04] p-3 text-[12.5px] leading-relaxed text-[color:var(--muted)]">In GCash open <b>QR → Receive Money → Save / Screenshot</b>, then add it here. A QR cannot be made from the number alone, because GCash codes carry data only your own app can give. EatMate checks the QR and redraws it clean for customers. Only its text is saved, never your picture.</p>}
    </div>
  );
}
