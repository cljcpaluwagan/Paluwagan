import React, { useEffect, useState } from 'react';
import { KeyRound, Pencil, Trash2, UserPlus } from 'lucide-react';
import { Phone, Card, Pill } from '../components/Phone';
import { TempPasswordCard, type Temp } from '../components/TempPassword';
import { useApp } from '../state/AppContext';
import { Btn, Field, Note, Title } from '../components/ui';
import { can } from '../lib/permissions';
import { inviteMessage } from '../lib/share';
import { usernameOf } from '../lib/login';
import type { Member, Profile } from '../types';

/** Admin: the username (mobile number) and temporary password of every member. Create, change, new temporary password, delete. */
export default function Logins() {
  const { user, snap, run, notify } = useApp();
  const [list, setList] = useState<Profile[] | null>(null);
  const [temp, setTemp] = useState<Temp | null>(null);
  const [q, setQ] = useState(''); const [mobile, setMobile] = useState<Record<string, string>>({});
  const load = () => run(async r => { setList(await r.listUsers()); });
  useEffect(() => { if (user && can(user.role, 'users.manage')) load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!user || !snap) return null;
  if (!can(user.role, 'users.manage')) return <Phone title="Member logins" active={3} back><Note tone="warn">Only the Admin can manage logins.</Note></Phone>;
  const byMember = new Map((list ?? []).filter(p => p.memberId).map(p => [p.memberId!, p]));
  const members = snap.members.filter(m => !m.archived && m.name.toLowerCase().includes(q.trim().toLowerCase()));
  const show = async (name: string, username: string, password: string) => setTemp({ name, username, password, message: await inviteMessage({ name, mobile: username, tempPassword: password, groupTitle: snap.title }) });

  const create = async (m: Member) => {
    const num = (mobile[m.id] ?? '').trim(); if (!num) return notify('Type the mobile number first. It is the username.');
    let pw = '';
    if (!await run(async r => { pw = await r.createLogin({ memberId: m.id, mobile: num }); })) return;
    setMobile({ ...mobile, [m.id]: '' }); await load(); await show(m.name, num, pw);
  };
  const edit = async (m: Member, p: Profile) => {
    const n = window.prompt(`New username (mobile number) for ${m.name}`, usernameOf(p)); if (n === null) return;
    if (await run(r => r.updateLogin(p.id, n), 'Username updated')) await load();
  };
  const newPw = async (m: Member, p: Profile) => {
    if (!window.confirm(`Give ${m.name} a new temporary password? The old password stops working.`)) return;
    let pw = ''; if (!await run(async r => { pw = await r.setTempPassword(p.id); })) return; await show(m.name, usernameOf(p), pw);
  };
  const del = async (m: Member, p: Profile) => {
    if (!window.confirm(`Delete the login of ${m.name}? They can no longer sign in. Their member record, payments and payout schedule stay.`)) return;
    if (await run(r => r.deleteLogin(p.id), 'Login deleted')) await load();
  };

  return (
    <Phone title="Member logins" active={3} back>
      <Note>Each member logs in with a <b>username (their mobile number)</b> and a <b>temporary password</b> that you create here. At the first login the app makes them choose their own password.</Note>
      {temp && <TempPasswordCard temp={temp} onDone={() => setTemp(null)} />}
      <Card className="form"><Field label="Search member"><input value={q} placeholder="Member name" onChange={e => setQ(e.target.value)} /></Field></Card>
      <Title>Members ({members.length})</Title>
      {!list ? <Card><p className="muted">Loading…</p></Card> : members.map(m => { const p = byMember.get(m.id); return (
        <Card key={m.id} className="mrow"><div className="mrow-in">
          <div className="mrow-info"><b>{m.name}</b><small className="muted">{p ? `Username: ${usernameOf(p)}` : 'No login yet'}</small></div>
          <Pill tone={p ? (p.role === 'MEMBER' ? 'green' : p.role === 'ADMIN' ? 'orange' : 'blue') : 'orange'}>{p ? p.role[0] + p.role.slice(1).toLowerCase() : 'No login'}</Pill></div>
          {!p ? <><Field label="Username (mobile number)"><input inputMode="tel" maxLength={20} placeholder="09XX XXX XXXX" value={mobile[m.id] ?? ''} onChange={e => setMobile({ ...mobile, [m.id]: e.target.value })} /></Field>
              <Btn onClick={() => create(m)}><UserPlus size={16} /> Create login + temporary password</Btn></>
            : <div className="mrow-btns" style={{ justifyContent: 'flex-start' }}>
              <button className="archive-btn" onClick={() => edit(m, p)}><Pencil size={12} /> Username</button>
              <button className="archive-btn" onClick={() => newPw(m, p)}><KeyRound size={12} /> Temporary password</button>
              {p.role === 'MEMBER' && <button className="archive-btn danger" onClick={() => del(m, p)}><Trash2 size={12} /> Delete</button>}</div>}
        </Card>); })}
    </Phone>
  );
}
