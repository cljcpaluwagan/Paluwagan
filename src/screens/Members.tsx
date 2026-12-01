import React, { useState } from 'react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Field, Note, Title } from '../components/ui';
import { can } from '../lib/permissions';
import { clean, validName } from '../lib/validate';
import { fmtDate, fmtMonth, monthOf, peso } from '../lib/dates';
import { payoutStage } from '../lib/engine';
import { stageText } from '../lib/stage';
import { shownEmail } from '../lib/login';
import { PayAccountView } from '../components/PayAccount';
import type { Member, Registration } from '../types';

type Tab = 'waiting' | 'active' | 'paid' | 'archived';

function RegCard({ reg, free }: { reg: Registration; free: Member[] }) {
  const { run } = useApp(); const [pick, setPick] = useState('');
  return (
    <Card className="mrow">
      <div className="mrow-in"><div className="mrow-info"><b>{reg.name}</b><small className="muted">{[shownEmail(reg.email), reg.phone].filter(Boolean).join(' · ') || '—'}</small></div><Pill tone="orange">New · needs approval</Pill></div>
      <Field label="Link this account to"><select value={pick} onChange={e => setPick(e.target.value)}><option value="">Create a new member</option>{free.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field>
      <div className="btn-row"><Btn onClick={() => run(r => r.approveRegistration(reg.id, pick || undefined), 'Approved')}>Approve</Btn>
        <Btn tone="ghost" onClick={() => { const why = window.prompt(`Reject ${reg.name}? Reason (optional):`, ''); if (why !== null) run(r => r.rejectRegistration(reg.id, why), 'Rejected'); }}>Reject</Btn></div>
    </Card>
  );
}

export default function Members() {
  const { user, snap, today, run, notify, nameOf, go } = useApp();
  const [tab, setTab] = useState<Tab>('active'); const [name, setName] = useState('');
  if (!user || !snap) return null;
  const manage = can(user.role, 'member.manage'), admin = can(user.role, 'member.decide');
  const inCycle = new Set(snap.eligible);
  const payoutOf = new Map(snap.payouts.map(p => [p.memberId, p]));
  const slotOf = new Map(snap.slots.map(s => [s.memberId, s]));
  const waitingMembers = snap.members.filter(m => m.pendingDecision && !m.archived);
  const active = snap.members.filter(m => !m.archived && !m.pendingDecision && !payoutOf.has(m.id));
  const paid = snap.members.filter(m => !m.archived && payoutOf.has(m.id));
  const archived = snap.members.filter(m => m.archived);
  const cashier = can(user.role, 'contribution.confirm');
  const pendingPays = (snap.payments ?? []).filter(x => x.status === 'PENDING');   // payments sent by members, waiting for the Cashier's approval
  const forRelease = snap.slots.filter(sl => sl.status !== 'RELEASED' && sl.month <= monthOf(today))
    .map(sl => ({ sl, i: payoutStage(sl, snap.eligible, snap.contributions, today) })).filter(x => x.i.stage === 'PROCESSING' || x.i.stage === 'WAITING_DATE');   // everyone has paid: the payout only needs releasing
  const waitingCount = (manage ? snap.registrations.length : 0) + waitingMembers.length + pendingPays.length + forRelease.length;
  const hasHistory = (id: string) => inCycle.has(id) || payoutOf.has(id) || snap.contributions.some(x => x.memberId === id) || snap.payments.some(x => x.memberId === id) || !!snap.members.find(x => x.id === id)?.linked;
  const rename = (m: Member) => { const n = window.prompt('Edit member name', m.name); if (n === null) return; const v = clean(n); if (!validName(v)) return notify('Enter the full name (2 to 80 letters).'); if (v !== m.name) run(r => r.renameMember(m.id, v), 'Name updated'); };
  const remove = (m: Member) => { if (window.confirm(`Delete ${m.name} for good? This cannot be undone.`)) run(r => r.deleteMember(m.id), 'Member deleted'); };
  const acts = (m: Member, archivedRow = false) => manage ? <div className="mrow-btns">
    <button className="archive-btn" onClick={() => rename(m)}>✎ Edit</button>
    {archivedRow ? <button className="archive-btn" onClick={() => run(r => r.restoreMember(m.id), 'Member restored')}>Restore</button>
      : <button className="archive-btn" onClick={() => window.confirm(`Archive ${m.name}? Their history and any owed payout are kept.`) && run(r => r.archiveMember(m.id), 'Member archived')}>Archive</button>}
    {!hasHistory(m.id) && <button className="archive-btn danger" onClick={() => remove(m)}>Delete</button>}</div> : null;
  const add = async () => {
    const n = clean(name); if (!validName(n)) return notify('Enter the full name (2 to 80 letters).');
    if (await run(r => r.addMember(n), snap.cycle && snap.cycle.status !== 'CLOSED' ? 'Added. Admin must decide current or next cycle.' : 'Member added')) setName('');
  };
  const T = (k: Tab, label: string, n: number) => <span onClick={() => setTab(k)}>{tab === k ? <b>{label} {n}</b> : `${label} ${n}`}</span>;

  const row = (m: Member, info: React.ReactNode, pill: React.ReactNode, extra?: React.ReactNode) => (
    <Card key={m.id} className="mrow"><div className="mrow-in">
      <div className="mrow-info"><b>{m.name}</b><small className="muted">{info}{m.linked ? ' · has an account' : ''}</small></div>
      <div className="mrow-act">{pill}{extra}</div></div></Card>);

  return (
    <Phone title="Members" active={3} back>
      {snap.payAccount && <Card className="form"><b>Cashier · {snap.payAccount.method} number &amp; QR</b><PayAccountView compact /></Card>}
      {manage && <Card className="form"><Field label="Add member"><input value={name} placeholder="Full name" maxLength={80} onChange={e => setName(e.target.value)} /></Field>
        <Btn disabled={!name.trim()} onClick={add}>Add member</Btn></Card>}
      <div className="tabs four">{T('waiting', 'Waiting', waitingCount)}{T('active', 'Active', active.length)}{T('paid', 'Paid', paid.length)}{T('archived', 'Archived', archived.length)}</div>

      {tab === 'waiting' && <>
        <Note>Waiting = things that need someone to act. <b>For approval</b>: new sign-ups and payments sent by members. <b>For release</b>: everyone has paid, the payout is ready to be released. <b>Decision</b>: a new member joined while a cycle is running.</Note>

        <Title>For approval ({(manage ? snap.registrations.length : 0) + pendingPays.length})</Title>
        {manage && snap.registrations.map(r => <RegCard key={r.id} reg={r} free={snap.members.filter(m => !m.archived && !m.linked)} />)}
        {pendingPays.map(x => <Card key={x.id} className="mrow" onClick={cashier ? () => go('approvals') : undefined}><div className="mrow-in"><div className="mrow-info"><b>{nameOf(x.memberId)}</b><small className="muted">Payment {fmtMonth(x.month)} · {x.method} · {peso(x.amount)}</small>{cashier && <small className="muted">Tap to approve or reject</small>}</div><Pill tone="blue">For approval</Pill></div></Card>)}
        {(manage ? snap.registrations.length : 0) + pendingPays.length === 0 && <Card><p className="muted">Nothing is waiting for approval.</p></Card>}

        <Title>For release ({forRelease.length})</Title>
        {forRelease.map(({ sl, i }) => <Card key={sl.id} className="mrow" onClick={cashier ? () => go('schedule') : undefined}><div className="mrow-in"><div className="mrow-info"><b>{nameOf(sl.memberId)}</b><small className="muted">Payout {fmtDate(sl.date)} · {stageText(i).long}</small>{can(user.role, 'payout.release') && <small className="muted">Tap to open the Payout Schedule and release</small>}</div><Pill tone={i.stage === 'PROCESSING' ? 'orange' : 'blue'}>{i.stage === 'PROCESSING' ? 'Ready for release' : 'Waiting for date'}</Pill></div></Card>)}
        {forRelease.length === 0 && <Card><p className="muted">No payout is ready for release yet.</p></Card>}

        <Title>Cycle decision ({waitingMembers.length})</Title>
        {waitingMembers.map(m => (
          <Card key={m.id} className="mrow"><div className="mrow-in"><div className="mrow-info"><b>{m.name}</b><small className="muted">Joined while a cycle is running</small></div><Pill tone="orange">Awaiting decision</Pill></div>
            {admin ? <div className="btn-row"><Btn onClick={() => run(r => r.decideMember(m.id, 'CURRENT'), 'Added to the current cycle. The Cashier must schedule them.')}>Current cycle</Btn><Btn tone="ghost" onClick={() => run(r => r.decideMember(m.id, 'NEXT'), 'Set for the next cycle')}>Next cycle</Btn></div>
              : <small className="muted">The Admin decides if they join this cycle or the next.</small>}</Card>))}
        {waitingMembers.length === 0 && <Card><p className="muted">No member is waiting for a decision.</p></Card>}
      </>}

      {tab === 'active' && <>
        <Note>Members who are active and have not received their payout yet.</Note>
        {active.map(m => { const s = slotOf.get(m.id); const t = s ? stageText(payoutStage(s, snap.eligible, snap.contributions, today)) : null;
          return row(m, s ? `Payout: ${fmtMonth(s.month)}` : inCycle.has(m.id) ? 'In current cycle' : 'Not in current cycle', t ? <Pill tone={t.tone}>{t.short}</Pill> : <Pill>Active</Pill>, acts(m));})}
        {active.length === 0 && <Card><p className="muted">No active members waiting for a payout.</p></Card>}
      </>}

      {tab === 'paid' && <>
        <Note>Members who already received their payout in this cycle.</Note>
        {paid.map(m => { const p = payoutOf.get(m.id)!; return row(m, `Received ${fmtDate(p.releasedOn)} · ${peso(p.amount)}${p.ref ? ' · Ref ' + p.ref : ''}`, <Pill>Released ✓</Pill>, acts(m));})}
        {paid.length === 0 && <Card><p className="muted">No payouts released yet.</p></Card>}
      </>}

      {tab === 'archived' && <>
        <Note>Archived members keep their full history. If they are still owed a payout in the running cycle, it stays on the schedule.</Note>
        {archived.map(m => { const owed = inCycle.has(m.id) && !payoutOf.has(m.id); return row(m, owed ? 'Still owed a payout in this cycle' : payoutOf.has(m.id) ? `Received ${fmtDate(payoutOf.get(m.id)!.releasedOn)}` : 'History kept', <Pill tone={owed ? 'orange' : 'blue'}>{owed ? 'Payout owed' : 'Archived'}</Pill>, acts(m, true)); })}
        {archived.length === 0 && <Card><p className="muted">No archived members.</p></Card>}
      </>}
    </Phone>
  );
}
