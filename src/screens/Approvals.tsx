import React, { useState } from 'react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Field, Note, Title, monthRange } from '../components/ui';
import { PayAccountForm, PayAccountView } from '../components/PayAccount';
import { can } from '../lib/permissions';
import { fmtDate, fmtMonth, monthOf, payoutDate, peso, todayISO } from '../lib/dates';
import { lastMonth } from '../lib/engine';
import type { PaymentSubmission } from '../types';
import { monthBalance } from '../lib/balance';

function ApprovalCard({ p, contribution }: { p: PaymentSubmission; contribution: number }) {
  const { run, repo, notify, nameOf, snap, today } = useApp(); const [img, setImg] = useState('');
  const before = monthBalance(snap?.payments ?? [], snap?.contributions ?? [], p.cycleId, p.memberId, p.month, contribution);   // what was already approved for this month
  const left = Math.round((before.balance - p.amount) * 100) / 100;
  const name = nameOf(p.memberId), short = left > 0;
  const view = async () => { if (!p.proofPath) return; try { setImg(await repo!.proofUrl(p.proofPath)); } catch (e: any) { notify(e.message || 'Could not open the picture'); } };
  const isCash = p.method === 'Cash';
  const approve = () => {
    if (isCash && !window.confirm(`Did you receive ${peso(p.amount)} in cash from ${name}?`)) return;
    if (short && !window.confirm(`Partial payment: ${peso(p.amount)} of ${peso(before.balance)}. Balance left after this: ${peso(left)}. Approve?`)) return;
    run(r => r.approvePayment(p.id, short), `${name}'s payment approved. It now shows as paid for everyone.`);
  };
  const reject = () => { const why = window.prompt(`Reject ${name}'s payment? Reason (the member will see it):`, ''); if (why !== null) run(r => r.rejectPayment(p.id, why), 'Payment rejected'); };
  return (
    <Card className="mrow">
      <div className="mrow-in"><div className="mrow-info"><b>{name}</b><small className="muted">{fmtMonth(p.month)} · {p.method} · sent {fmtDate(p.submittedAt.slice(0, 10))}</small></div>
        <div className="mrow-act"><strong>{peso(p.amount)}</strong>{isCash && <Pill tone="blue">Cash</Pill>}{p.month > today.slice(0, 7) && <Pill tone="blue">Advance</Pill>}{short && <Pill tone="orange">Partial · balance {peso(left)}</Pill>}</div></div>
      {before.paid > 0 && <small className="muted">Already paid this month: {peso(before.paid)}</small>}
      {isCash ? <small className="muted">Cash payment: approve only after you have received the cash.</small> : <small className="muted">Reference: <b>{p.reference}</b>{p.paidAt ? ` · receipt date ${fmtDate(p.paidAt)}` : ''}</small>}
      {p.proofPath && (img ? <img className="pay-preview" src={img} alt="Receipt" /> : <Btn tone="ghost" onClick={view}>View receipt picture</Btn>)}
      <div className="btn-row"><Btn onClick={approve}>Approve</Btn><Btn tone="ghost" onClick={reject}>Reject</Btn></div>
    </Card>
  );
}

/** Cashier: a member handed over money in person (or paid without the app). Search them, mark them paid for the record, or send a reminder. */
function RecordPanel() {
  const { snap, user, today, run, notify, nameOf } = useApp();
  const c = snap?.cycle; const [month, setMonth] = useState(monthOf(today)); const [q, setQ] = useState(''); const [method, setMethod] = useState('Cash'); const [custom, setCustom] = useState<string | null>(null);
  if (!snap || !user) return null;
  if (!c || (c.status !== 'ACTIVE' && c.status !== 'AWAITING_COMPLETION')) return <Note tone="warn">No payments are being collected right now.</Note>;
  const end = [lastMonth(snap.slots), monthOf(today)].sort().reverse()[0] || monthOf(today);
  const months = monthRange(c.startMonth < monthOf(today) ? c.startMonth : monthOf(today), end);
  const paidOf = (id: string) => snap.contributions.some(x => x.memberId === id && x.month === month && x.status === 'PAID');
  const waitOf = (id: string) => snap.payments.some(x => x.memberId === id && x.month === month && x.status === 'PENDING');
  const unpaid = snap.eligible.filter(id => !paidOf(id));
  const list = snap.eligible.filter(id => nameOf(id).toLowerCase().includes(q.trim().toLowerCase()));
  const base = `Payment reminder: your ${fmtMonth(month)} contribution of ${peso(c.contribution)} is due on ${fmtDate(payoutDate(month, c.dueDay))}. Please pay the Cashier by GCash or in person. If you already paid, please ignore this.`;
  const text = custom ?? base;
  const mark = (id: string) => {
    if (id === user.memberId) return notify('This is your own contribution. Use Pay my contribution, then approve it in the Approvals tab.');
    const name = nameOf(id);
    if (!window.confirm(`Record ${peso(c.contribution)} received from ${name} for ${fmtMonth(month)} (${method}) as PAID?`)) return;
    run(r => r.setContribution({ cycleId: c.id, memberId: id, month, status: 'PAID', method, paidOn: todayISO() }), `${name} marked as paid for ${fmtMonth(month)}`);
  };
  const remind = (id: string | null) => {
    const who = id ? nameOf(id) : `all ${unpaid.length} unpaid members`;
    if (id === null && unpaid.length === 0) return notify('Everyone has paid for this month.');
    if (!window.confirm(`Send this reminder to ${who}?`)) return;
    run(r => r.sendReminder({ memberId: id, month, text: id && custom === null ? `Hi ${nameOf(id).split(' ')[0]}, ${base[0].toLowerCase()}${base.slice(1)}` : text }), id ? `Reminder sent to ${nameOf(id)}` : 'Reminder sent to everyone');
  };
  return (
    <>
      <Card className="form"><Field label="Month"><select value={month} onChange={e => { setMonth(e.target.value); setCustom(null); }}>{months.map(m => <option key={m} value={m}>{fmtMonth(m)}</option>)}</select></Field>
        <Field label="Received as"><select value={method} onChange={e => setMethod(e.target.value)}>{['Cash', 'GCash', 'Bank Transfer'].map(m => <option key={m}>{m}</option>)}</select></Field></Card>
      <Card className="form"><b>Payment reminder</b>
        <Field label="Message (you can edit it)"><textarea value={text} maxLength={400} onChange={e => setCustom(e.target.value)} /></Field>
        <Btn onClick={() => remind(null)} disabled={unpaid.length === 0}>Remind everyone unpaid ({unpaid.length})</Btn>
        <small className="muted">Everyone gets it in Messages. To remind one person, tap Remind on their name below.</small></Card>
      <Title>Record a payment received</Title>
      <input className="arch-search" value={q} placeholder="Search member name" onChange={e => setQ(e.target.value)} />
      {list.map(id => { const paid = paidOf(id), wait = waitOf(id); return (
        <Card key={id} className="mrow"><div className="mrow-in"><div className="mrow-info"><b>{nameOf(id)}</b><small className="muted">{paid ? `Paid for ${fmtMonth(month)}` : wait ? 'Sent in the app: approve it in the Approvals tab' : `Not paid for ${fmtMonth(month)}`}</small></div>
          <div className="mrow-act"><Pill tone={paid ? 'green' : wait ? 'blue' : 'orange'}>{paid ? '✓ Paid' : wait ? 'Waiting' : 'Pending'}</Pill></div></div>
          {!paid && !wait && <div className="btn-row"><Btn onClick={() => mark(id)}>Mark as paid</Btn><Btn tone="ghost" onClick={() => remind(id)}>Remind</Btn></div>}</Card>); })}
      {list.length === 0 && <Card><p className="muted">No member found.</p></Card>}
    </>
  );
}

export default function Approvals() {
  const { user, snap, run, nameOf } = useApp();
  const [info, setInfo] = useState(snap?.payInfo ?? ''); const [tab, setTab] = useState<'approvals' | 'record' | 'cashier'>('approvals');
  if (!user || !snap) return null;
  if (!can(user.role, 'contribution.confirm')) return <Phone title="Payment approvals" active={1} back><Note tone="warn">Only the Cashier can approve payments.</Note></Phone>;
  const c = snap.cycle;
  const pending = snap.payments.filter(p => p.status === 'PENDING'), decided = snap.payments.filter(p => p.status !== 'PENDING').slice(0, 10);
  return (
    <Phone title="Payment approvals" active={1} back>
      <div className="tabs report-tabs"><span onClick={() => setTab('approvals')}>{tab === 'approvals' ? <b>Approvals{pending.length ? ` (${pending.length})` : ''}</b> : `Approvals${pending.length ? ` (${pending.length})` : ''}`}</span><span onClick={() => setTab('record')}>{tab === 'record' ? <b>Record</b> : 'Record'}</span><span onClick={() => setTab('cashier')}>{tab === 'cashier' ? <b>Cashier</b> : 'Cashier'}</span></div>
      {tab === 'record' ? <RecordPanel /> : tab === 'cashier' ? <>
        <PayAccountForm />
        <Card className="form"><Field label="Extra notes for members (optional)"><textarea value={info} maxLength={600} placeholder="GCash 09XX XXX XXXX – Juan Dela Cruz&#10;BPI 1234 5678 90 – Paluwagan" onChange={e => setInfo(e.target.value)} /></Field>
          <Btn tone="ghost" onClick={() => run(r => r.setPayInfo(info), 'Saved')}>Save</Btn></Card>
        {snap.payAccount && <><Title>What members see</Title><Card className="form"><PayAccountView /></Card></>}
      </> : <>
        <Note>Check each reference number and amount against your own GCash, Maya or bank records before you approve. The numbers were read automatically from the receipt and can be wrong.</Note>
        <Title>Waiting for approval ({pending.length})</Title>
        {c ? pending.map(p => <ApprovalCard key={p.id} p={p} contribution={c.contribution} />) : null}
        {pending.length === 0 && <Card><p className="muted">Nothing is waiting.</p></Card>}
        {decided.length > 0 && <><Title>Recently decided</Title>{decided.map(p => (
          <Card key={p.id} className="mrow"><div className="mrow-in"><div className="mrow-info"><b>{nameOf(p.memberId)} · {peso(p.amount)}</b><small className="muted">{fmtMonth(p.month)} · {p.method}{p.rejectReason ? ` · ${p.rejectReason}` : ''}</small></div>
            <Pill tone={p.status === 'APPROVED' ? 'green' : 'orange'}>{p.status === 'APPROVED' ? 'Approved ✓' : 'Rejected'}</Pill></div></Card>))}</>}
      </>}
    </Phone>
  );
}
