import React, { useRef, useState } from 'react';
import { Camera, Image as ImageIcon } from 'lucide-react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Field, Note, Title, monthRange } from '../components/ui';
import { shrinkImage } from '../lib/image';
import { readReceiptText } from '../lib/ocr';
import { METHODS, parseReceipt } from '../lib/receipt';
import { fmtDate, fmtMonth, monthOf, peso } from '../lib/dates';
import { can } from '../lib/permissions';

export default function PayProof() {
  const { user, snap, today, run, notify } = useApp();
  const [month, setMonth] = useState(monthOf(today));
  const [file, setFile] = useState<Blob | null>(null); const [preview, setPreview] = useState('');
  const [reading, setReading] = useState(false); const [prog, setProg] = useState(0); const [msg, setMsg] = useState('');
  const [f, setF] = useState({ method: '', amount: '', reference: '', paidAt: '' });
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), url = useRef('');
  if (!user || !snap) return null;
  const c = snap.cycle;
  if (!can(user.role, 'payment.submit')) return <Phone title="Pay by bank / e-wallet" active={1} back><Note>Members send their payment here. Staff record payments in Collection and approve them in Payment approvals.</Note></Phone>;
  if (!c || (c.status !== 'ACTIVE' && c.status !== 'AWAITING_COMPLETION')) return <Phone title="Pay by bank / e-wallet" active={1} back><Note tone="warn">No payments are being collected right now.</Note></Phone>;

  const mine = snap.payments.filter(p => p.memberId === user.memberId);
  const taken = new Set([...snap.contributions.filter(k => k.memberId === user.memberId && k.status === 'PAID').map(k => k.month), ...mine.filter(p => p.status !== 'REJECTED').map(p => p.month)]);
  const months = monthRange(c.startMonth, [c.startMonth, monthOf(today)].sort().reverse()[0]).filter(m => !taken.has(m));
  const chosen = months.includes(month) ? month : months[0];

  const pick = async (picked?: File) => {
    if (!picked) return;
    setMsg(''); setReading(true); setProg(0);
    try {
      const up = await shrinkImage(picked, 1400, 0.8);
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(up); setFile(up); setPreview(url.current);
      try {
        const text = await readReceiptText(await shrinkImage(picked, 1600, 0.9, true), setProg);
        const r = parseReceipt(text);
        setF(prev => ({ method: r.method ?? prev.method, amount: r.amount !== undefined ? String(r.amount) : prev.amount, reference: r.reference ?? prev.reference, paidAt: r.paidAt ?? prev.paidAt }));
        const found = [r.method, r.amount, r.reference].filter(x => x !== undefined).length;
        setMsg(found === 3 ? 'We read your receipt. Please check every box before sending.' : 'We could only read part of it. Please fill in the empty boxes from your receipt.');
      } catch { setMsg('The picture could not be read automatically. Please type the details from your receipt.'); }
    } catch (e: any) { notify(e.message || 'Could not use that picture'); } finally { setReading(false); }
  };
  const send = async () => {
    const amount = Number(f.amount.replace(/,/g, ''));
    if (!chosen) return notify('Every month is already paid or waiting.');
    if (!file) return notify('Add the screenshot of your payment first.');
    if (!f.method) return notify('Choose the bank or e-wallet you used.');
    if (!(amount > 0)) return notify('Enter the amount you sent.');
    if (f.reference.replace(/[^A-Za-z0-9]/g, '').length < 4) return notify('Enter the reference number from your receipt.');
    if (amount < c.contribution && !window.confirm(`The monthly contribution is ${peso(c.contribution)} but you entered ${peso(amount)}. Send anyway?`)) return;
    const ok = await run(r => r.submitPayment({ cycleId: c.id, month: chosen, method: f.method, amount, reference: f.reference.trim(), paidAt: f.paidAt || undefined, proof: file }), 'Sent to the Cashier. Waiting for approval.');
    if (ok) { setFile(null); setPreview(''); setMsg(''); setF({ method: '', amount: '', reference: '', paidAt: '' }); }
  };
  return (
    <Phone title="Pay by bank / e-wallet" active={1} back>
      <Card className="form"><b>1. Send the money</b>
        <small className="pre">{snap.payInfo?.trim() ? snap.payInfo : 'Ask the Cashier where to send your payment (GCash, Maya or bank transfer).'}</small>
        <small className="muted">Monthly contribution: {peso(c.contribution)}</small></Card>
      <Card className="form"><b>2. Add the screenshot of your receipt</b>
        <div className="btn-row"><Btn onClick={() => cam.current?.click()} disabled={reading}><Camera size={16} /> Take photo</Btn><Btn tone="ghost" onClick={() => gal.current?.click()} disabled={reading}><ImageIcon size={16} /> Choose</Btn></div>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={gal} type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        {reading && <><small className="muted">Reading your receipt… {Math.round(prog * 100)}%</small><div className="progress"><i style={{ width: Math.round(prog * 100) + '%' }} /></div></>}
        {preview && <img className="pay-preview" src={preview} alt="Receipt" />}
        {msg && <Note>{msg}</Note>}</Card>
      <Card className="form"><b>3. Check the details</b>
        <Field label="Payment for month"><select value={chosen ?? ''} onChange={e => setMonth(e.target.value)}>{months.length ? months.map(m => <option key={m} value={m}>{fmtMonth(m)}</option>) : <option value="">All months paid or waiting</option>}</select></Field>
        <Field label="Bank or e-wallet"><select value={f.method} onChange={e => setF({ ...f, method: e.target.value })}><option value="">Choose…</option>{METHODS.map(m => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Amount sent (₱)"><input inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Reference number"><input value={f.reference} maxLength={40} autoCapitalize="characters" onChange={e => setF({ ...f, reference: e.target.value })} /></Field>
        <Field label="Date on receipt (optional)"><input type="date" value={f.paidAt} onChange={e => setF({ ...f, paidAt: e.target.value })} /></Field>
        <Btn onClick={send} disabled={reading || !chosen}>Send to the Cashier</Btn>
        <small className="muted">The Cashier checks your picture and approves it. Then it shows as paid for everyone.</small></Card>
      {mine.length > 0 && <><Title>My payments</Title>{mine.slice(0, 8).map(p => (
        <Card key={p.id} className="mrow"><div className="mrow-in"><div className="mrow-info"><b>{fmtMonth(p.month)} · {peso(p.amount)}</b><small className="muted">{p.method} · sent {fmtDate(p.submittedAt.slice(0, 10))}{p.status === 'REJECTED' && p.rejectReason ? ` · ${p.rejectReason}` : ''}</small></div>
          <Pill tone={p.status === 'APPROVED' ? 'green' : p.status === 'REJECTED' ? 'orange' : 'blue'}>{p.status === 'APPROVED' ? 'Approved ✓' : p.status === 'REJECTED' ? 'Rejected' : 'Waiting'}</Pill></div></Card>))}</>}
    </Phone>
  );
}
