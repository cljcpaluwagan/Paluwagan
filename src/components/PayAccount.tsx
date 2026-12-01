import React, { useEffect, useRef, useState } from 'react';
import { Copy, Download, QrCode, ScanLine } from 'lucide-react';
import { Card } from './Phone';
import { Btn, Field, GrayImage, LoadingModal, Note } from './ui';
import { useApp } from '../state/AppContext';
import { METHODS } from '../lib/receipt';
import { checkAccount, checkQrPayload, normalizeNumber } from '../lib/qrph';
import { decodeQrImage, qrDataUrl, saveQr } from '../lib/qr';
import { fmtDate } from '../lib/dates';

/** Members: the Cashier's mobile number and QR are shown right away, with a Download QR button (to upload it inside GCash / Maya). */
export function PayAccountView({ compact = false }: { compact?: boolean }) {
  const { snap, notify } = useApp(); const a = snap?.payAccount;
  const [img, setImg] = useState('');
  useEffect(() => { let on = true; setImg(''); if (a?.qr) qrDataUrl(a.qr).then(u => { if (on) setImg(u); }).catch(() => { /* no QR shown */ }); return () => { on = false; }; }, [a?.qr]);
  if (!a) return null;
  const isWallet = /gcash|maya/i.test(a.method);
  const share = async () => { try { await saveQr(img, `${a.method}-${a.name}`); } catch (e: any) { if (!/cancel/i.test(e?.message || '')) notify('Could not save the QR. Take a screenshot of it instead.'); } };
  const copy = async () => {
    try { await navigator.clipboard.writeText(a.number); notify('Number copied.'); return; } catch { /* try the older way below */ }
    try { const t = document.createElement('textarea'); t.value = a.number; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); notify(ok ? 'Number copied.' : 'Could not copy. Please type the number.'); }
    catch { notify('Could not copy. Please type the number.'); }
  };
  return (
    <>
      <div className="acct"><small className="muted">Cashier · {a.method} {isWallet ? 'mobile number' : 'account number'}</small><b>{a.name}</b>
        <div className="copy"><strong>{a.number}</strong><Btn tone="ghost" onClick={copy}><Copy size={14} /> Copy number</Btn></div></div>
      {a.qr ? <div className={'qrbox' + (compact ? ' small' : '')}>{img ? <img className="qr-img" src={img} alt={`${a.method} QR of ${a.name}`} /> : <GrayImage square icon={<QrCode size={36} />} label="Making the QR…" />}
        {img && <Btn onClick={share}><Download size={16} /> Download QR</Btn>}
        <small className="muted">{compact ? <>Scan with {a.method} or any banking app. Check that the name shown is <b>{a.name}</b>.</> : <>Open {a.method} → Pay QR / Scan → <b>Upload QR</b>, then choose the downloaded picture. Check that the name shown is <b>{a.name}</b> before you pay.</>}</small></div>
        : <small className="muted">The Cashier has not added a QR yet. Send to the number above.</small>}
      {!compact && a.updatedAt && <small className="muted">Account details last changed {fmtDate(a.updatedAt.slice(0, 10))}. If this changes without the Cashier telling you, ask first.</small>}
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
      setQr(text); setQrName(c.name ?? ''); if (c.name && !name.trim()) setName(c.name);   // auto fill the account name from the QR
      notify('QR read. Check the name and number, then Save.');
    } catch (e: any) { notify(e.message || 'Could not read the picture'); } finally { setBusy(false); }
  };
  const save = () => {
    const err = checkAccount({ method, name, number }); if (err) return notify(err);
    if (cur && (cur.number !== normalizeNumber(number) || cur.method !== method) && !window.confirm('You are changing where EVERY member sends their money. Members will see the change date. Continue?')) return;
    run(r => r.setPayAccount({ method, name: name.trim(), number, qr }), 'Saved. Members can now copy the number and download the QR.');
  };
  return (
    <Card className="form"><b>Cashier {method} number &amp; QR</b>
      {busy && <LoadingModal title="Reading your QR…" hint="Please wait. The account name will fill in by itself." />}
      <small className="muted">This is what members see when they pay: they can copy the number or download the QR and pay in {method}. Only the account text is saved, never a picture.</small>
      <Field label="App or bank"><select value={method} onChange={e => setMethod(e.target.value)}>{METHODS.filter(m => m !== 'Other').map(m => <option key={m}>{m}</option>)}</select></Field>
      <Field label="Cashier account name"><input value={name} maxLength={80} placeholder="Juan Dela Cruz" onChange={e => setName(e.target.value)} /></Field>
      <Field label={/gcash|maya/i.test(method) ? `Cashier ${method} mobile number` : `Cashier ${method} account number`}><input inputMode="numeric" value={number} maxLength={30} placeholder="09XX XXX XXXX" onChange={e => setNumber(e.target.value)} /></Field>
      <Btn tone="ghost" className="qr-add" onClick={() => file.current?.click()} disabled={busy}><ScanLine size={16} /> {qr ? 'Replace QR' : 'Add my QR from a screenshot'}</Btn>
      <input ref={file} type="file" accept="image/*" hidden onChange={e => { read(e.target.files?.[0]); e.target.value = ''; }} />
      {img ? <div className="qrbox"><img className="qr-img" src={img} alt="QR preview" />{qrName && <small className="muted">The QR belongs to: <b>{qrName}</b></small>}
        <Btn tone="ghost" onClick={() => { setQr(null); setQrName(''); }}>Remove QR</Btn></div>
        : <div className="qrbox"><GrayImage square icon={<QrCode size={36} />} label="No QR yet" /><Note>In GCash open <b>QR → Receive Money → Save / Screenshot</b>, then add it here. A QR cannot be made from the number alone, because GCash and Maya QR codes carry codes only your own app can give. The app checks the QR and redraws it cleanly.</Note></div>}
      <Btn onClick={save}><QrCode size={16} /> Save Cashier account</Btn>
    </Card>
  );
}
