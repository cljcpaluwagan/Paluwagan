import React, { useEffect, useRef, useState } from 'react';
import { Banknote, Camera, Image as ImageIcon } from 'lucide-react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Field, GrayImage, LoadingModal, Note, ResultModal, Title, monthRange } from '../components/ui';
import { cropImage } from '../lib/image';
import { scanReceipt } from '../lib/ocr';
import { METHODS } from '../lib/receipt';
import { PayAccountView } from '../components/PayAccount';
import { addMonths, fmtDate, fmtMonth, monthOf, peso } from '../lib/dates';
import { lastMonth } from '../lib/engine';
import { can } from '../lib/permissions';
import { monthBalance } from '../lib/balance';

export default function PayProof() {
  const { user, snap, today, run, notify } = useApp();
  const [month, setMonth] = useState(monthOf(today));
  const [preview, setPreview] = useState(''); const [crop, setCrop] = useState(''); const [whole, setWhole] = useState(false);   // crop = zoomed to the reference + date
  const [reading, setReading] = useState(false); const [prog, setProg] = useState(0); const [shown, setShown] = useState(0);
  const [cash, setCash] = useState(false);   // paying in cash: no receipt, the Cashier approves once the cash is received
  const [result, setResult] = useState<{ kind: 'ok' | 'warn' | 'fail'; title: string; text: string; detail?: string } | null>(null); const [msg, setMsg] = useState('');
  const [f, setF] = useState({ method: '', amount: '', reference: '', paidAt: '' });   // paidAt is read from the receipt, there is no box for it
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), url = useRef(''), cropUrl = useRef('');
  useEffect(() => {   // the bar always keeps moving a little, so it never looks frozen while the engine starts; the real progress takes over when it is ahead
    if (!reading) return; setShown(0); const t = window.setInterval(() => setShown(s => Math.min(0.92, s + 0.008)), 250); return () => window.clearInterval(t);
  }, [reading]);
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); if (cropUrl.current) URL.revokeObjectURL(cropUrl.current); }, []);   // the picture only lives while this screen is open
  if (!user || !snap) return null;
  const c = snap.cycle;
  if (!can(user.role, 'payment.submit')) return <Phone title="Pay by bank / e-wallet" active={1} back><Note>Your role cannot send payments here.</Note></Phone>;
  if (!user.memberId) return <Phone title="Pay by bank / e-wallet" active={1} back><Note tone="warn">Your account is not linked to a member record yet. Ask the Admin to link it (Settings → Users &amp; Roles).</Note></Phone>;
  if (!c || (c.status !== 'ACTIVE' && c.status !== 'AWAITING_COMPLETION')) return <Phone title="Pay by bank / e-wallet" active={1} back><Note tone="warn">No payments are being collected right now.</Note></Phone>;
  const staff = user.role !== 'MEMBER';

  const mine = snap.payments.filter(p => p.memberId === user.memberId);
  const taken = new Set([...snap.contributions.filter(k => k.memberId === user.memberId && k.status === 'PAID').map(k => k.month), ...mine.filter(p => p.status === 'PENDING').map(p => p.month)]);   // a month with only a partial payment stays open, so the balance can be paid
  const nowM = monthOf(today), lastM = lastMonth(snap.slots), aheadEnd = [nowM, lastM && lastM < addMonths(nowM, 12) ? lastM : addMonths(nowM, 12)].sort().reverse()[0];   // advance: the coming months (up to the last payout month, at most 12 ahead)
  const months = monthRange(c.startMonth, [c.startMonth, aheadEnd].sort().reverse()[0]).filter(m => !taken.has(m));
  const isAdvance = (m?: string) => !!m && m > nowM;
  const chosen = months.includes(month) ? month : months[0];
  const balOf = (m: string) => monthBalance(snap.payments, snap.contributions, c.id, user.memberId!, m, c.contribution);
  const bal = chosen ? balOf(chosen) : null;   // only shows when an earlier partial payment was approved

  const clearPicture = () => { if (url.current) URL.revokeObjectURL(url.current); if (cropUrl.current) URL.revokeObjectURL(cropUrl.current); url.current = ''; cropUrl.current = ''; setPreview(''); setCrop(''); setWhole(false); };
  /** The picture is only used to read the details. It is never uploaded or saved. */
  const pick = async (picked?: File) => {
    if (!picked) return;
    setMsg(''); setReading(true); setProg(0);
    clearPicture(); url.current = URL.createObjectURL(picked); setPreview(url.current);
    try {
      const r = await scanReceipt(picked, setProg);
      if (r.focus) { try { cropUrl.current = URL.createObjectURL(await cropImage(picked, r.focus)); setCrop(cropUrl.current); } catch { /* keep the whole picture */ } }   // auto zoom to the reference number and date
      setF({ method: r.method ?? '', amount: r.amount !== undefined ? String(r.amount) : '', reference: r.reference ?? '', paidAt: r.paidAt ?? '' });   // fills the boxes (a new picture replaces the old details)
      const found = [r.method, r.amount, r.reference].filter(x => x !== undefined).length;
      const dateTxt = r.paidAt ? ` Receipt date: ${fmtDate(r.paidAt)}.` : ' No date found, so today is used.';
      if (found === 3) { setMsg('Filled in from your receipt. Please check every box before sending.' + dateTxt); setResult({ kind: 'ok', title: 'Receipt read successfully', text: 'The boxes are filled in. Please check the details before you send.' }); }
      else if (found > 0) { setMsg('We could only read part of it. Please fill in the empty boxes.' + dateTxt); setResult({ kind: 'warn', title: 'Only part of it was read', text: 'Please fill in the empty boxes yourself.' }); }
      else { setMsg('Nothing could be read from this picture. Please type the details from your receipt.'); setResult({ kind: 'fail', title: 'Could not read the receipt', text: 'No details were found. Try a clearer, full screenshot, or type the details yourself.' }); }
    } catch (e: any) { setMsg('The picture could not be read automatically. Please type the details from your receipt.'); setResult({ kind: 'fail', title: 'Could not read the receipt', text: 'Please type the details from your receipt.', detail: String(e?.message || '').slice(0, 140) }); }
    finally { setReading(false); }
  };
  const dueNow = bal?.partial ? bal.balance : c.contribution;
  const switchCash = (on: boolean) => { setCash(on); clearPicture(); setMsg(''); setResult(null); setF({ method: on ? 'Cash' : '', amount: on ? String(dueNow) : '', reference: '', paidAt: '' }); };
  const send = async () => {
    const amount = Number(f.amount.replace(/,/g, ''));
    if (!chosen) return notify('Every month is already paid or waiting.');
    const method = cash ? 'Cash' : f.method;
    const reference = cash ? `CASH${today.replace(/-/g, '')}${Math.random().toString(36).slice(2, 8).toUpperCase()}` : f.reference.trim();   // cash has no receipt, so the app makes a unique reference
    if (!method) return notify('Choose the bank or e-wallet you used.');
    if (!(amount > 0)) return notify('Enter the amount you sent.');
    if (!cash && reference.replace(/[^A-Za-z0-9]/g, '').length < 4) return notify('Enter the reference number from your receipt.');
    const due = bal?.partial ? bal.balance : c.contribution;
    if (amount < due && !window.confirm(`${bal?.partial ? `Your balance for this month is ${peso(due)}` : `The monthly contribution is ${peso(due)}`} but you entered ${peso(amount)}. This is a partial payment: ${peso(Math.round((due - amount) * 100) / 100)} will still be due. Send anyway?`)) return;
    const ok = await run(r => r.submitPayment({ cycleId: c.id, month: chosen, method, amount, reference, paidAt: cash ? undefined : f.paidAt || undefined }), cash ? (staff ? 'Cash payment sent. The other staff member will approve it once they receive the cash.' : 'Cash payment sent. The Cashier will approve it once the cash is received.') : staff ? 'Sent. The other staff member will approve it.' : 'Sent to the Cashier. Waiting for approval.');
    if (ok) { setCash(false); clearPicture(); setMsg(''); setF({ method: '', amount: '', reference: '', paidAt: '' }); }
  };
  return (
    <Phone title="Pay by bank / e-wallet" active={1} back>
      <Card className="form"><b>1. Send the money to the Cashier</b>
        <PayAccountView />
        {(snap.payInfo?.trim() || !snap.payAccount) && <small className="pre">{snap.payInfo?.trim() ? snap.payInfo : 'Ask the Cashier where to send your payment (GCash, Maya or bank transfer).'}</small>}
        <small className="muted">Monthly contribution: {peso(c.contribution)}</small>
        {bal?.partial && <Note tone="warn">Balance for {fmtMonth(chosen!)}: <b>{peso(bal.balance)}</b> (already paid {peso(bal.paid)}).</Note>}</Card>
      {cash ? <Card className="form"><b>2. Paying in cash</b>
        <small className="muted">Give the cash to the Cashier, then send this. The Cashier approves it after receiving your cash. No receipt needed.</small>
        <Btn tone="ghost" onClick={() => switchCash(false)}><ImageIcon size={16} /> Use a receipt instead</Btn></Card>
      : <Card className="form"><b>2. Add the screenshot of your receipt</b>
        <small className="muted">The app reads it and fills in the boxes below. The picture is not saved.</small>
        <div className="btn-row"><Btn onClick={() => cam.current?.click()} disabled={reading}><Camera size={16} /> Take photo</Btn><Btn tone="ghost" onClick={() => gal.current?.click()} disabled={reading}><ImageIcon size={16} /> Choose</Btn></div>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={gal} type="file" accept="image/*" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        {reading && <LoadingModal title="Reading your receipt…" hint="Please wait. The boxes will fill in by themselves." progress={Math.max(prog, shown)} moving />}
        {result && <ResultModal {...result} onClose={() => setResult(null)} />}
        {preview ? <>
          <img className={'pay-preview' + (crop && !whole ? ' crop' : '')} src={crop && !whole ? crop : preview} alt={crop && !whole ? 'Reference number and date' : 'Receipt'} />
          {crop && <><small className="muted">{whole ? 'Whole receipt' : 'Zoomed to the reference number and date'}</small><Btn tone="ghost" onClick={() => setWhole(w => !w)}>{whole ? 'Zoom to reference & date' : 'Show whole receipt'}</Btn></>}
        </> : <GrayImage icon={<ImageIcon size={32} />} label="Your receipt will show here" />}
        {msg && <Note>{msg}</Note>}
        <Btn tone="ghost" onClick={() => switchCash(true)} disabled={reading}><Banknote size={16} /> I paid in cash (no receipt)</Btn></Card>}
      <Card className="form"><b>3. Check the details</b>
        <Field label="Payment for month"><select value={chosen ?? ''} onChange={e => setMonth(e.target.value)}>{months.length ? months.map(m => <option key={m} value={m}>{fmtMonth(m)}{isAdvance(m) ? ' · advance' : ''}{balOf(m).partial ? ` · balance ${peso(balOf(m).balance)}` : ''}</option>) : <option value="">All months paid or waiting</option>}</select></Field>
        {isAdvance(chosen) && <Note>Advance payment for <b>{fmtMonth(chosen!)}</b>. It is approved like any other payment and shows as paid for that month.</Note>}
        {cash ? <Field label="Paid by"><input value="Cash" disabled readOnly /></Field> : <Field label="Bank or e-wallet"><select value={f.method} onChange={e => setF({ ...f, method: e.target.value })}><option value="">Choose…</option>{METHODS.map(m => <option key={m}>{m}</option>)}</select></Field>}
        <Field label={cash ? 'Cash amount given (₱)' : 'Amount sent (₱)'}><input inputMode="decimal" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field>
        {!cash && <Field label="Reference number"><input value={f.reference} maxLength={40} autoCapitalize="characters" onChange={e => setF({ ...f, reference: e.target.value })} /></Field>}
        <Btn onClick={send} disabled={reading || !chosen}>Send to the Cashier</Btn>
        <small className="muted">{cash ? 'The Cashier confirms that the cash was received, then approves it.' : staff ? 'The other staff member (Cashier or Admin) checks the reference number against their records and approves it.' : 'The Cashier checks the reference number against their records and approves it.'} Then it shows as paid for everyone.</small></Card>
      {mine.length > 0 && <><Title>My payments</Title>{mine.slice(0, 8).map(p => (
        <Card key={p.id} className="mrow"><div className="mrow-in"><div className="mrow-info"><b>{fmtMonth(p.month)} · {peso(p.amount)}</b><small className="muted">{p.method} · sent {fmtDate(p.submittedAt.slice(0, 10))}{p.status === 'REJECTED' && p.rejectReason ? ` · ${p.rejectReason}` : ''}</small></div>
          <Pill tone={p.status === 'APPROVED' ? 'green' : p.status === 'REJECTED' ? 'orange' : 'blue'}>{p.status === 'APPROVED' ? 'Approved ✓' : p.status === 'REJECTED' ? 'Rejected' : 'Waiting'}</Pill></div></Card>))}</>}
    </Phone>
  );
}
