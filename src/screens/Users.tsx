import React, { useEffect, useState } from 'react';
import { KeyRound, Share2, Copy, ArrowRightLeft } from 'lucide-react';
import { shownEmail } from '../lib/login';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Note, Title } from '../components/ui';
import { can } from '../lib/permissions';
import { copyText, inviteMessage, shareText } from '../lib/share';
import { fmtDate } from '../lib/dates';
import type { Profile, Role } from '../types';

interface Temp { name: string; password: string; message: string }

export default function Users() {
  const { user, snap, run, refreshUser, notify, go } = useApp();
  const [list, setList] = useState<Profile[] | null>(null);
  const [temp, setTemp] = useState<Temp | null>(null);
  const load = () => run(async r => { setList(await r.listUsers()); });
  useEffect(() => { if (user && can(user.role, 'users.manage')) load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) return null;
  if (!can(user.role, 'users.manage')) return <Phone title="Users & Roles" active={3} back><Note tone="warn">Only the Admin can manage users and roles.</Note></Phone>;
  const change = async (p: Profile, role: Role) => {
    if (role === p.role) return;
    if (!window.confirm(`Change ${p.name} from ${p.role} to ${role}?${role === 'MEMBER' ? ' They become an ordinary member.' : ''}`)) return;
    if (await run(r => r.setRole(p.id, role), 'Role updated')) await load();
  };
  const link = async (p: Profile, memberId: string) => {
    if (await run(r => r.linkMember(p.id, memberId || null), 'Saved')) { await load(); if (p.id === user.id) await refreshUser(); }
  };
  /** The Admin gives a temporary password. It is shown ONCE, with a ready message (and the app download link) to send to the member. */
  const reset = async (id: string, name: string) => {
    if (!window.confirm(`Give ${name} a temporary password? Their old password stops working.`)) return;
    let pw = '';
    if (!await run(async r => { pw = await r.setTempPassword(id); })) return;
    const p = list?.find(x => x.id === id);
    const mobile = p?.phone || (p ? shownEmail(p.email)?.split('@')[0] : undefined);
    setTemp({ name, password: pw, message: await inviteMessage({ name, mobile, tempPassword: pw, groupTitle: snap?.title }) });
  };
  const send = async () => { if (!temp) return; const r = await shareText('Paluwagan temporary password', temp.message); if (r === 'copied') notify('Message copied. Paste it in WhatsApp, Messenger or SMS.'); };
  const copy = async () => { if (temp) notify((await copyText(temp.message)) ? 'Message copied.' : 'Could not copy.'); };
  const free = (p: Profile) => (snap?.members ?? []).filter(m => !m.archived && (m.id === p.memberId || !m.linked));
  const requests = snap?.resetRequests ?? [];
  const msgOn = !!snap?.msgCashier;
  return (
    <Phone title="Users & Roles" active={3} back>
      {temp && <Card className="form"><b>Temporary password for {temp.name}</b>
        <div className="acct"><small className="muted">Shown only now. Send it to the member.</small><strong>{temp.password}</strong></div>
        <small className="pre muted">{temp.message}</small>
        <Btn onClick={send}><Share2 size={16} /> Send to {temp.name.split(' ')[0]}</Btn>
        <Btn tone="ghost" onClick={copy}><Copy size={16} /> Copy message</Btn>
        <Btn tone="ghost" onClick={() => setTemp(null)}>Done</Btn>
        <small className="muted">When {temp.name.split(' ')[0]} logs in with this password, the app makes them choose a new one.</small></Card>}

      <Title>Password reset requests ({requests.length})</Title>
      {requests.length === 0 ? <Card><p className="muted">No one is waiting for a password. A member who forgot it taps <b>Request reset</b> on the login screen and appears here.</p></Card>
        : requests.map(q => <Card key={q.id} className="mrow"><div className="mrow-in">
          <div className="mrow-info"><b>{q.name}</b><small className="muted">Asked {fmtDate(q.requestedAt.slice(0, 10))}</small></div>
          <Btn onClick={() => reset(q.userId, q.name)}><KeyRound size={14} /> Give temporary password</Btn></div></Card>)}

      <Title>Turn over</Title>
      <Card className="form"><small className="muted">Pick a new Cashier or an additional Admin from the members. Whoever hands over becomes an ordinary member.</small>
        <Btn onClick={() => go('handover')}><ArrowRightLeft size={16} /> Turn over / Appoint</Btn></Card>

      <Title>Messages</Title>
      <Card className="form"><label className="chk"><input type="checkbox" checked={msgOn} onChange={e => run(r => r.setMsgCashier(e.target.checked), e.target.checked ? 'Members can now write to the Cashier too' : 'Members can write to the Admin only')} /> Let members also write to the Cashier</label>
        <small className="muted">Off: members write to the Admin only. The Admin and Cashier can always write to each other and to members.</small></Card>

      <Title>All users</Title>
      <Note>Cashiers can record payments and release payouts. Only Admins can close cycles and manage users. New accounts are Members until you change them. Cashiers and Admins are members too: link each one to their own member record so they can pay their contribution (the other staff member approves it).</Note>
      {!list ? <Card><p className="muted">Loading…</p></Card> : list.map(p => (
        <Card key={p.id} className="mrow"><div className="mrow-in">
          <div className="mrow-info"><b>{p.name}{p.id === user.id ? ' (you)' : ''}</b><small className="muted">{shownEmail(p.email) ?? p.phone ?? '—'}</small></div>
          <div className="mrow-act">
            <Pill tone={p.role === 'ADMIN' ? 'orange' : p.role === 'CASHIER' ? 'blue' : 'green'}>{p.role[0] + p.role.slice(1).toLowerCase()}</Pill>
            <select value={p.role} disabled={p.id === user.id} onChange={e => change(p, e.target.value as Role)}>{(['MEMBER', 'CASHIER', 'ADMIN'] as Role[]).map(r => <option key={r} value={r}>{r[0] + r.slice(1).toLowerCase()}</option>)}</select>
          </div></div>
          {p.id !== user.id && <button className="archive-btn" onClick={() => reset(p.id, p.name)}>Reset password</button>}
          {p.role !== 'MEMBER' && <label className="fld"><small>Own member record (for their contribution)</small><select value={p.memberId ?? ''} onChange={e => link(p, e.target.value)}><option value="">Not linked</option>{free(p).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
        </Card>))}
    </Phone>
  );
}
