import React, { useState } from 'react';
import { CheckCircle, Gift } from 'lucide-react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { fmtDate, fmtMonth, monthOf, peso } from '../lib/dates';
import { monthStats, progress, sortSlots } from '../lib/engine';
import { can } from '../lib/permissions';
import { Stat, Title } from '../components/ui';

export default function Reports() {
  const { user, snap, nameOf, go, today } = useApp();
  const [tab, setTab] = useState<'sum' | 'sched' | 'tx'>('sum');
  if (!snap || !user) return null;
  const c = snap.cycle, staff = can(user.role, 'finance.view');
  if (!c) return <Phone title="Reports" active={2} back><Card><p className="muted">No cycle data yet.</p></Card></Phone>;
  const p = progress(c, snap.eligible, snap.slots, snap.payouts);
  const T = (k: typeof tab, t: string) => <span onClick={() => setTab(k)}>{tab === k ? <b>{t}</b> : t}</span>;
  const ms = monthStats(c, snap.eligible, snap.slots, snap.payouts, snap.contributions, monthOf(today));   // this month only - resets every month
  const mine = snap.payouts.filter(x => staff || x.memberId === user.memberId);
  const waiting = snap.payments.filter(x => x.status === 'PENDING');   // staff: everyone's, member: only their own
  const groups = sortSlots(snap.slots).reduce<{ date: string; month: string; slots: typeof snap.slots }[]>((g, s) => { const last = g[g.length - 1]; if (last && last.date === s.date) last.slots.push(s); else g.push({ date: s.date, month: s.month, slots: [s] }); return g; }, []);   // same payout date = one card
  return (
    <Phone title="Reports" active={2} back>
      <div className="tabs report-tabs">{T('sum', 'Summary')}{T('sched', 'Payout Schedule')}{T('tx', 'Transactions')}</div>
      {tab === 'sum' && <>
        <Card className="cycle"><header>Cycle Overview<small>{c.name} · {c.status.replace(/_/g, ' ')}</small></header>
          <div className="chart-row"><div className="donut" style={{ border: 0, background: `conic-gradient(#0bb37a ${p.pct}%, #f3a11a 0)`, boxShadow: 'inset 0 0 0 16px var(--donut-hole)' }}><b>{p.pct}%</b></div>
            <div><p>🟢 Paid out ({p.paid})</p><p>🟠 Awaiting ({p.awaiting})</p><small className="muted">Based on confirmed releases</small></div></div></Card>
        <div className="stats"><Stat a="Eligible" b={p.eligible} /><Stat a="Scheduled" b={p.scheduled} /><Stat a="Remaining months" b={p.remainingMonths} /></div>
        <Title>{fmtMonth(ms.month)} · resets every month</Title>
        <div className="stats"><Stat a="Scheduled amount" b={peso(ms.scheduledAmount)} /><Stat a="Released" b={peso(ms.releasedAmount)} /><Stat a="Collected" b={peso(ms.collectedAmount)} /></div>
        <small className="muted" style={{ display: 'block', textAlign: 'center', margin: '4px 0 10px' }}>{peso(c.contribution)} per member · cycle grand total {peso(p.scheduledAmount)}</small>
        {staff && <><Title>Recent Activities</Title><Card className="activities">{snap.audit.slice(0, 6).map(a => (
          <div className="activity" key={a.id}><span>{a.action.startsWith('payout') ? <Gift /> : <CheckCircle />}</span><div><b>{a.action.replace(/[._]/g, ' ')}</b><small>{a.userName ?? 'User'} • {fmtDate(a.at.slice(0, 10))}</small></div></div>))}
          {snap.audit.length === 0 && <p className="muted">No activity yet.</p>}</Card></>}
      </>}
      {tab === 'sched' && groups.map(g => <Card key={g.date}><div className="between"><b>{fmtMonth(g.month)}</b><span>{fmtDate(g.date)}</span></div>
        {g.slots.map(s => <div className="between" key={s.id} style={{ marginTop: 8 }}><span>{nameOf(s.memberId)}</span><small className="muted">{s.status === 'RELEASED' ? '✓ Released' : 'Not yet released'}</small></div>)}</Card>)}
      {tab === 'tx' && <>
        <Title>For approval ({waiting.length})</Title>
        {waiting.length ? waiting.map(x => <Card key={x.id} className="mrow" onClick={user.role === 'CASHIER' ? () => go('approvals') : undefined}><div className="mrow-in"><div className="mrow-info"><b>{nameOf(x.memberId)}</b><small className="muted">{fmtMonth(x.month)} · {x.method} · sent {fmtDate(x.submittedAt.slice(0, 10))}</small></div>
          <div className="mrow-act"><strong>{peso(x.amount)}</strong><Pill tone="blue">For approval</Pill></div></div></Card>) : <Card><p className="muted">Nothing is waiting for approval.</p></Card>}
        <Title>Payouts released ({mine.length})</Title>
        {mine.length ? mine.map(x => <Card key={x.id}><div className="between"><b>{nameOf(x.memberId)}</b><strong>{peso(x.amount)}</strong></div><small className="muted">Scheduled {fmtDate(x.scheduledDate)} • Released {fmtDate(x.releasedOn)}{x.ref ? ' • Ref ' + x.ref : ''}</small></Card>) : <Card><p className="muted">No confirmed payouts yet.</p></Card>}
      </>}
    </Phone>
  );
}
