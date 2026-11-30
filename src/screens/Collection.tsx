import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Users } from 'lucide-react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { fmtMonth, monthOf, peso } from '../lib/dates';
import { lastMonth } from '../lib/engine';
import { Btn, Field, NumInput, monthRange } from '../components/ui';
import { monthBalance } from '../lib/balance';
import { can } from '../lib/permissions';

export default function Collection() {
  const { user, snap, today, run, nameOf, go, notify } = useApp();
  const [period, setPeriod] = useState(monthOf(today));
  const [pay, setPay] = useState<null | { id: string; max: number }>(null); const [amt, setAmt] = useState(0); const [method, setMethod] = useState('Cash');
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => { chips.current?.querySelector<HTMLElement>('button.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); }, [period]);
  if (!snap || !user) return null;
  const c = snap.cycle; const staff = can(user.role, 'contribution.confirm');
  if (!c) return <Phone title="Do Collection" active={1} back right="home"><Card><p className="muted">No payout cycle yet. An Admin must create one.</p></Card></Phone>;
  const end = [lastMonth(snap.slots), monthOf(today)].sort().reverse()[0] || monthOf(today);
  const months = monthRange(c.startMonth < monthOf(today) ? c.startMonth : monthOf(today), end);
  const paidOf = (id: string) => snap.contributions.find(x => x.memberId === id && x.month === period && x.status === 'PAID');
  const paid = snap.eligible.filter(id => paidOf(id)).length, total = snap.eligible.length, pct = total ? Math.round(paid / total * 100) : 0;
  const balOf = (id: string) => monthBalance(snap.payments, snap.contributions, c.id, id, period, c.contribution);   // partial payments, only where there is one
  const partialSum = snap.eligible.reduce((t, id) => { const b = balOf(id); return t + (b.partial ? b.paid : 0); }, 0);
  const open = c.status === 'ACTIVE' || c.status === 'AWAITING_COMPLETION';
  const sentWaiting = (id: string) => snap.feed.some(x => x.memberId === id && x.month === period && x.status === 'PENDING');
  const toggle = (id: string) => {
    if (!staff || !open) return;
    if (id === user.memberId) return notify('This is your own contribution. Use Pay my contribution, then approve it in Payment approvals.');
    if (paidOf(id)) {   // already paid: allow an undo
      if (!window.confirm(`Mark ${nameOf(id)} as NOT paid for ${fmtMonth(period)}? This also cancels the approved payment(s) for that month.`)) return;
      return void run(r => r.setContribution({ cycleId: c.id, memberId: id, month: period, status: 'PENDING' }), 'Marked pending');
    }
    const b = balOf(id), left = b.partial ? b.balance : c.contribution;   // manual approval: ask the amount and how it was paid
    setAmt(left); setMethod('Cash'); setPay({ id, max: left });
  };
  const confirmPay = async () => {
    if (!pay || amt <= 0) return;
    const ok = await run(r => r.recordPayment({ cycleId: c.id, memberId: pay.id, month: period, method, amount: amt }), amt >= pay.max ? `${nameOf(pay.id)} confirmed paid` : `${peso(amt)} recorded for ${nameOf(pay.id)}`);
    if (ok) setPay(null);
  };
  return (
    <Phone title="Do Collection" active={1} back right="home">
      <Card className="period"><CalendarDays /><div><small>Collection Period</small>
        <div className="month-chips" ref={chips} role="tablist" aria-label="Collection period">{months.map(m => <button key={m} type="button" role="tab" aria-selected={m === period} className={m === period ? 'on' : ''} onClick={() => setPeriod(m)}>{fmtMonth(m)}</button>)}</div></div></Card>
      <Card className="progress-card"><Users /><div><small>Group Progress</small><b>{paid} / {total} Members</b><div className="progress"><i style={{ width: pct + '%' }} /></div></div><strong>{pct}%</strong></Card>
      <div className="member-list">{snap.eligible.map(id => { const m = snap.members.find(x => x.id === id); const p = paidOf(id); return (
        <div className="member" key={id} onClick={() => toggle(id)}>
          <div className="mini-avatar">{nameOf(id).split(' ').map(x => x[0]).join('').slice(0, 2)}</div><b>{nameOf(id)}{m?.archived ? ' (archived)' : ''}</b><strong>{peso(c.contribution)}</strong>
          <Pill tone={p ? 'green' : sentWaiting(id) ? 'blue' : 'orange'}>{p ? '✓ Paid' : sentWaiting(id) ? 'Sent · waiting' : balOf(id).partial ? `Balance ${peso(balOf(id).balance)}` : staff && open ? 'Tap to confirm' : 'Pending'}</Pill></div>); })}</div>
      <Card className="totals"><div><small>Total Collected</small><b>{peso(paid * c.contribution + partialSum)}</b></div><div><small>Expected Amount</small><b>{peso(total * c.contribution)}</b></div></Card>
      {staff && open && <Card className="note-steps"><b>Manual approval (cash / mobile banking)</b><small className="muted">1. Tap a member that says “Tap to confirm”.<br />2. Enter the amount they paid and choose how (Cash, GCash, Maya, Mobile Banking…).<br />3. Press Confirm. Tap a ✓ Paid member again to undo.</small></Card>}
      {staff && open && user.memberId && <button className="wide" onClick={() => go('payproof')}>Pay my contribution</button>}
      <button className="wide" onClick={() => go('reports')}>▥　View Details</button>
      {pay && createPortal(<div className="modal-back" role="dialog" aria-label="Confirm payment" onClick={() => setPay(null)}>
        <div className="modal-box" onClick={e => e.stopPropagation()} style={{ alignItems: 'stretch', textAlign: 'left' }}>
          <b>Confirm payment</b><small className="muted">{nameOf(pay.id)} · {fmtMonth(period)} · due {peso(pay.max)}</small>
          <Field label="Amount paid (₱)"><NumInput value={amt} min={1} max={pay.max} onChange={setAmt} /></Field>
          <Field label="Paid through"><select value={method} onChange={e => setMethod(e.target.value)}>{['Cash', 'GCash', 'Maya', 'Mobile Banking', 'Bank Transfer', 'Other'].map(m => <option key={m}>{m}</option>)}</select></Field>
          {amt < pay.max && amt > 0 && <small className="muted">Less than {peso(pay.max)}: it is saved as a partial payment. Balance {peso(pay.max - amt)}.</small>}
          <Btn disabled={amt <= 0} onClick={confirmPay}>Confirm {amt > 0 ? peso(amt) : ''}</Btn><Btn tone="ghost" onClick={() => setPay(null)}>Cancel</Btn></div></div>, document.body)}
    </Phone>
  );
}
