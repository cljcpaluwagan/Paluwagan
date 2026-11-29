import React, { useEffect, useRef, useState } from 'react';
import { Download, QrCode, ScanLine } from 'lucide-react';
import { Card } from './Phone';
import { Btn, Field, Note } from './ui';
import { useApp } from '../state/AppContext';
import { METHODS } from '../lib/receipt';
import { checkAccount, checkQrPayload, normalizeNumber } from '../lib/qrph';
import { decodeQrImage, qrDataUrl, saveQr } from '../lib/qr';
import { fmtDate } from '../lib/dates';

/** Members: only the Cashier's QR is shown, and only when the member chooses to pay by mobile. */
export function PayAccountView() {
  const { snap, notify } = useApp(); const a = snap?.payAccount;
  const [img, setImg] = useState(''); const [open, setOpen] = useState(false);
  useEffect(() => { let on = true; setImg(''); if (open && a?.qr) qrDataUrl(a.qr).then(u => { if (on) setImg(u); }).catch(() => { /* no QR shown */ }); return () => { on = false; }; }, [a?.qr, open]);
  if (!a) return null;
  const share = async () => { try { await saveQr(img, `${a.method}-${a.name}`); } catch (e: any) { if (!/cancel/i.test(e?.message || '')) notify('Could not save the QR. Take a screenshot of it instead.'); } };
  if (!a.qr) return <div className="acct"><small className="muted">Send to ({a.method})</small><b>{a.name}</b><strong>{a.number}</strong><small className="muted">The Cashier has not added a QR yet.</small></div>;   // no QR: the number is the only way to pay
  return (
    <>
      <Btn tone={open ? 'ghost' : 'main'} onClick={() => setOpen(o => !o)}><QrCode size={16} /> {open ? 'Hide QR' : `Pay by mobile (${a.method} QR)`}</Btn>
      {open && <div className="qrbox">{img ? <img className="qr-img" src={img} alt={`${a.method} QR of ${a.name}`} /> : <small className="muted">Making the QR…</small>}
        <b>{a.name}</b>
        {img && <Btn onClick={share}><Download size={16} /> Download QR</Btn>}
        <small className="muted">Open {a.method} → Pay QR / Scan → <b>Upload QR</b>, then choose this picture. Check that the name shown is <b>{a.name}</b> before you pay.</small></div>}
      {a.updatedAt && open && <small className="muted">Account details last changed {fmtDate(a.updatedAt.slice(0, 10))}. If this changes without the Cashier telling you, ask first.</small>}
    </>
  );
}

/** Cashier / Admin: type the account once and (optionally) read the QR from a screenshot of their own GCash "Receive Money" QR. */
export function PayAccountForm() {
  const { snap, run, notify } = useApp(); const cur = snap?.payAccount;
  const [method, setMethod] = useState(cur?.method || 'GCash'); const [name, setName] = useState(cur?.name || ''); const [number, setNumber] = useState(cur?.number || '');
  const [qr, setQr] = useState<string | null>(cur?.qr ?? null); const [qrName, setQrName] = useState(''); const [img, setImg] = useState(''); const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { let on = true; setImg(''); if (qr) qrDataUrl(qr).then(u => { if (on) setImg(u); }).catch(() => { /* ignore */ }); return () => { on = false; }; }, [qr]);
  const read = async (f?: File) => {
    if (!f) return; setBusy(true);
    try {
      const text = await decodeQrImage(f); if (!text) return notify('No QR found in that picture. Use a clear screenshot of your Receive Money QR.');
      const c = checkQrPayload(text); if (!c.ok) return notify(c.error);
      setQr(text); setQrName(c.name ?? ''); notify('QR read. Check that the name below is yours, then Save.');
    } catch (e: any) { notify(e.message || 'Could not read the picture'); } finally { setBusy(false); }
  };
  const save = () => {
    const err = checkAccount({ method, name, number }); if (err) return notify(err);
    if (cur && (cur.number !== normalizeNumber(number) || cur.method !== method) && !window.confirm('You are changing where EVERY member sends their money. Members will see the change date. Continue?')) return;
    run(r => r.setPayAccount({ method, name: name.trim(), number, qr }), 'Saved. Members can now download the QR.');
  };
  return (
    <Card className="form"><b>Group payment account</b>
      <small className="muted">Members see this and get a QR they can download. Only the account text is saved, never a picture.</small>
      <Field label="App or bank"><select value={method} onChange={e => setMethod(e.target.value)}>{METHODS.filter(m => m !== 'Other').map(m => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Account name"><input value={name} maxLength={80} placeholder="Juan Dela Cruz" onChange={e => setName(e.target.value)} /></Field>
      <Field label="Number"><input inputMode="numeric" value={number} maxLength={30} placeholder="09XX XXX XXXX" onChange={e => setNumber(e.target.value)} /></Field>
      <Btn tone="ghost" onClick={() => file.current?.click()} disabled={busy}><ScanLine size={16} /> {qr ? 'Replace QR' : 'Add my QR from a screenshot'}</Btn>
      <input ref={file} type="file" accept="image/*" hidden onChange={e => { read(e.target.files?.[0]); e.target.value = ''; }} />
      {img ? <div className="qrbox"><img className="qr-img" src={img} alt="QR preview" />{qrName && <small className="muted">The QR belongs to: <b>{qrName}</b></small>}
        <Btn tone="ghost" onClick={() => { setQr(null); setQrName(''); }}>Remove QR</Btn></div>
        : <Note>In GCash open <b>QR → Receive Money → Save / Screenshot</b>, then add it here. A QR cannot be made from the number alone, because GCash and Maya QR codes carry codes only your own app can give. The app checks the QR and redraws it cleanly.</Note>}
      <Btn onClick={save}><QrCode size={16} /> Save payment account</Btn>
    </Card>
  );
}
