import React, { useState } from 'react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Field, Note, Title } from '../components/ui';
import { PayAccountForm, PayAccountView } from '../components/PayAccount';
import { can } from '../lib/permissions';
import { fmtDate, fmtMonth, peso } from '../lib/dates';
import type { PaymentSubmission } from '../types';
import { monthBalance } from '../lib/balance';

function ApprovalCard({ p, contribution }: { p: PaymentSubmission; contribution: number }) {
  const { run, repo, notify, nameOf, user, snap, today } = useApp(); const [img, setImg] = useState('');
  const before = monthBalance(snap?.payments ?? [], snap?.contributions ?? [], p.cycleId, p.memberId, p.month, contribution);   // what was already approved for this month
  const left = Math.round((before.balance - p.amount) * 100) / 100;
  const name = nameOf(p.memberId), short = left > 0, own = !!user?.memberId && p.memberId === user.memberId;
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
      {own ? <Note>This is your own payment. The other staff member (Cashier or Admin) must approve it.</Note>
        : <div className="btn-row"><Btn onClick={approve}>Approve</Btn><Btn tone="ghost" onClick={reject}>Reject</Btn></div>}
    </Card>
  );
}

export default function Approvals() {
  const { user, snap, run, nameOf } = useApp();
  const [info, setInfo] = useState(snap?.payInfo ?? ''); const [tab, setTab] = useState<'approvals' | 'cashier'>('approvals');
  if (!user || !snap) return null;
  if (!can(user.role, 'contribution.confirm')) return <Phone title="Payment approvals" active={1} back><Note tone="warn">Only the Cashier or Admin can approve payments.</Note></Phone>;
  const c = snap.cycle;
  const pending = snap.payments.filter(p => p.status === 'PENDING'), decided = snap.payments.filter(p => p.status !== 'PENDING').slice(0, 10);
  return (
    <Phone title="Payment approvals" active={1} back>
      <div className="tabs"><span onClick={() => setTab('approvals')}>{tab === 'approvals' ? <b>Approvals{pending.length ? ` (${pending.length})` : ''}</b> : `Approvals${pending.length ? ` (${pending.length})` : ''}`}</span><span onClick={() => setTab('cashier')}>{tab === 'cashier' ? <b>Cashier</b> : 'Cashier'}</span></div>
      {tab === 'cashier' ? <>
        <PayAccountForm />
        <Card className="form"><Field label="Extra notes for members (optional)"><textarea value={info} maxLength={600} placeholder="GCash 09XX XXX XXXX – Juan Dela Cruz&#10;BPI 1234 5678 90 – Paluwagan" onChange={e => setInfo(e.target.value)} /></Field>
          <Btn tone="ghost" onClick={() => run(r => r.setPayInfo(info), 'Saved')}>Save</Btn></Card>
        {snap.payAccount && <><Title>What members see</Title><Card className="form"><PayAccountView /></Card></>}
      </> : <>
        <Note>Check each reference number and amount against your own GCash, Maya or bank records before you approve. The numbers were read automatically from the receipt and can be wrong. Your own payment is approved by the other staff member.</Note>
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
