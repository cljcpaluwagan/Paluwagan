import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, KeyRound, UserPlus, UserMinus } from 'lucide-react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Field, Note, Title } from '../components/ui';
import { can } from '../lib/permissions';
import type { Profile } from '../types';

type Pick = '' | string;
/** Turn over / appoint. Cashier: hand the Cashier job to a member (you become an ordinary member). Admin: appoint a new Cashier, add another Admin, or hand over your own Admin role. */
export default function Handover() {
  const { user, snap, run, refreshUser, go, notify } = useApp();
  const [cands, setCands] = useState<Profile[] | null>(null);
  const [cashier, setCashier] = useState<Pick>(''); const [admin, setAdmin] = useState<Pick>(''); const [giveUp, setGiveUp] = useState<Pick>('');
  const load = () => run(async r => { setCands(await r.listCandidates()); });
  useEffect(() => { if (user && can(user.role, 'staff.handover')) load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!user || !snap) return null;
  if (!can(user.role, 'staff.handover')) return <Phone title="Turn over" active={3} back><Note tone="warn">Only the Admin or the Cashier can turn over a position.</Note></Phone>;
  const isAdmin = user.role === 'ADMIN';
  const dir = snap.directory ?? [], cashiers = dir.filter(d => d.role === 'CASHIER'), admins = dir.filter(d => d.role === 'ADMIN' && d.id !== user.id);
  const name = (id: string) => cands?.find(c => c.id === id)?.name ?? 'this member';
  const noLogin = (cands ?? []).filter(c => !c.hasLogin).length;
  // every active member is listed; those without a login are greyed out until the Admin creates one
  const options = <>{(cands ?? []).map(c => c.hasLogin ? <option key={c.memberId} value={c.id}>{c.name}</option> : <option key={c.memberId} value={'x' + c.memberId} disabled>{c.name} (no login yet)</option>)}</>;

  const appoint = async (id: string, role: 'CASHIER' | 'ADMIN', stepDown: boolean, ask: string, done: string) => {
    if (!id) return notify('Choose a member first.');
    if (!window.confirm(ask)) return;
    if (await run(r => r.appointStaff(id, role, stepDown), done)) { setCashier(''); setAdmin(''); setGiveUp(''); const u = await refreshUser(); if (u && u.role !== user.role) go('home', true); else await load(); }
  };
  const remove = async (id: string, nm: string, what: string) => {
    if (!window.confirm(`Remove ${nm} as ${what}? They become an ordinary member.`)) return;
    await run(r => r.setRole(id, 'MEMBER'), `${nm} is now an ordinary member`);
  };

  return (
    <Phone title="Turn over / Appoint" active={3} back>
      <Note>Choose from the <b>members</b> (a member needs a login first). Whoever hands over a position becomes an <b>ordinary member</b> automatically and keeps their payments and payout schedule. Admin and Cashier are told by message.</Note>
      <Card className="form"><b>Now</b>
        <small className="muted">Admin: {dir.filter(d => d.role === 'ADMIN').map(d => d.name).join(', ') || '—'}</small>
        <small className="muted">Cashier: {cashiers.map(d => d.name).join(', ') || 'none'}</small></Card>
      {cands && cands.length === 0 && <Note tone="warn">There are no other active members to choose from.</Note>}
      {noLogin > 0 && <Card className="form"><small className="muted">{noLogin} member(s) cannot be chosen yet because they have no login (username and password).</small>{isAdmin ? <Btn tone="ghost" onClick={() => go('logins')}><KeyRound size={16} /> Create their logins</Btn> : <small className="muted">Ask the Admin to create their login first.</small>}</Card>}

      {!isAdmin && <>
        <Title>Hand over the Cashier position</Title>
        <Card className="form"><Field label="New Cashier"><select value={cashier} onChange={e => setCashier(e.target.value)}><option value="">Choose a member…</option>{options}</select></Field>
          <Btn disabled={!cashier} onClick={() => appoint(cashier, 'CASHIER', true, `Make ${name(cashier)} the Cashier? You will become an ordinary member right away.`, 'Done. You are now an ordinary member.')}><ArrowRightLeft size={16} /> Hand over to this member</Btn>
          <small className="muted">After this you can no longer record payments or release payouts. The new Cashier can.</small></Card></>}

      {isAdmin && <>
        <Title>New Cashier</Title>
        <Card className="form"><Field label="Appoint as Cashier"><select value={cashier} onChange={e => setCashier(e.target.value)}><option value="">Choose a member…</option>{options}</select></Field>
          <Btn disabled={!cashier} onClick={() => appoint(cashier, 'CASHIER', false, `Make ${name(cashier)} the Cashier? ${cashiers.length ? cashiers.map(c => c.name).join(', ') + ' becomes an ordinary member.' : ''}`, 'New Cashier appointed')}><UserPlus size={16} /> Appoint Cashier</Btn>
          <small className="muted">There is one Cashier. The current Cashier becomes an ordinary member automatically.</small></Card>

        <Title>Additional Admin</Title>
        <Card className="form"><Field label="Add as Admin"><select value={admin} onChange={e => setAdmin(e.target.value)}><option value="">Choose a member…</option>{options}</select></Field>
          <Btn disabled={!admin} onClick={() => appoint(admin, 'ADMIN', false, `Add ${name(admin)} as an additional Admin? You stay Admin too.`, 'Additional Admin added')}><UserPlus size={16} /> Add Admin</Btn></Card>

        <Title>Hand over my Admin position</Title>
        <Card className="form"><Field label="New Admin (you become an ordinary member)"><select value={giveUp} onChange={e => setGiveUp(e.target.value)}><option value="">Choose a member…</option>{options}</select></Field>
          <Btn tone="danger" disabled={!giveUp} onClick={() => appoint(giveUp, 'ADMIN', true, `Make ${name(giveUp)} the Admin and step down? You will become an ordinary member right away.`, 'Done. You are now an ordinary member.')}><ArrowRightLeft size={16} /> Hand over and step down</Btn></Card>

        {(admins.length > 0 || cashiers.length > 0) && <><Title>Remove from position</Title>
          {[...admins.map(a => ({ ...a, what: 'Admin' })), ...cashiers.map(a => ({ ...a, what: 'Cashier' }))].map(s =>
            <Card key={s.id} className="mrow"><div className="mrow-in"><div className="mrow-info"><b>{s.name}</b><Pill tone={s.role === 'ADMIN' ? 'orange' : 'blue'}>{s.what}</Pill></div>
              <button className="archive-btn danger" onClick={() => remove(s.id, s.name, s.what)}><UserMinus size={12} /> Remove</button></div></Card>)}</>}
      </>}
    </Phone>
  );
}
