import React, { useEffect, useState } from 'react';
import { KeyRound, ArrowRightLeft, Save } from 'lucide-react';
import { shownEmail } from '../lib/login';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Btn, Note, Title } from '../components/ui';
import { can } from '../lib/permissions';
import { inviteMessage } from '../lib/share';
import { TempPasswordCard, type Temp } from '../components/TempPassword';
import { fmtDate } from '../lib/dates';
import type { Profile, Role } from '../types';

export default function Users() {
  const { user, snap, run, refreshUser, notify, go } = useApp();
  const [list, setList] = useState<Profile[] | null>(null);
  const [temp, setTemp] = useState<Temp | null>(null);
  const load = () => run(async r => { setList(await r.listUsers()); });
  useEffect(() => { if (user && can(user.role, 'users.manage')) load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) return null;
  if (!can(user.role, 'users.manage')) return <Phone title="Users & Roles" active={3} back><Note tone="warn">Only the Admin can manage users and roles.</Note></Phone>;
  // changes are only kept when the Admin taps Save
  const [draft, setDraft] = useState<Record<string, { role?: Role; memberId?: string }>>({});
  const edit = (id: string, d: { role?: Role; memberId?: string }) => setDraft(x => ({ ...x, [id]: { ...x[id], ...d } }));
  const dirty = (p: Profile) => { const d = draft[p.id]; return !!d && ((d.role !== undefined && d.role !== p.role) || (d.memberId !== undefined && d.memberId !== (p.memberId ?? ''))); };
  const save = async (p: Profile) => {
    const d = draft[p.id] ?? {};
    if (d.role !== undefined && d.role !== p.role) {
      if (!window.confirm(`Change ${p.name} from ${p.role} to ${d.role}?${d.role === 'MEMBER' ? ' They become an ordinary member.' : ''}`)) return;
      if (!await run(r => r.setRole(p.id, d.role!), 'Role saved')) return;
    }
    if (d.memberId !== undefined && d.memberId !== (p.memberId ?? '')) { if (!await run(r => r.linkMember(p.id, d.memberId || null), 'Saved')) return; if (p.id === user.id) await refreshUser(); }
    setDraft(x => { const n = { ...x }; delete n[p.id]; return n; }); await load();
  };
  /** The Admin gives a temporary password. It is shown ONCE, with a ready message (and the app download link) to send to the member. */
  const reset = async (id: string, name: string) => {
    if (!window.confirm(`Give ${name} a temporary password? Their old password stops working.`)) return;
    let pw = '';
    if (!await run(async r => { pw = await r.setTempPassword(id); })) return;
    const p = list?.find(x => x.id === id);
    const mobile = p?.phone || (p ? shownEmail(p.email)?.split('@')[0] : undefined);
    setTemp({ name, username: mobile, password: pw, message: await inviteMessage({ name, mobile, tempPassword: pw, groupTitle: snap?.title }) });
  };
  const free = (p: Profile) => (snap?.members ?? []).filter(m => !m.archived && (m.id === p.memberId || !m.linked));
  const requests = snap?.resetRequests ?? [];
  const msgOn = !!snap?.msgCashier;
  return (
    <Phone title="Users & Roles" active={3} back>
      {temp && <TempPasswordCard temp={temp} onDone={() => setTemp(null)} />}

      <Title>Password reset requests ({requests.length})</Title>
      {requests.length === 0 ? <Card><p className="muted">No one is waiting for a password. A member who forgot it taps <b>Request reset</b> on the login screen and appears here.</p></Card>
        : requests.map(q => <Card key={q.id} className="mrow"><div className="mrow-in">
          <div className="mrow-info"><b>{q.name}</b><small className="muted">Asked {fmtDate(q.requestedAt.slice(0, 10))}</small></div>
          <Btn onClick={() => reset(q.userId, q.name)}><KeyRound size={14} /> Give temporary password</Btn></div></Card>)}

      <Title>Logins</Title>
      <Card className="form"><small className="muted">Create, change or delete the username (mobile number) and temporary password of each member.</small>
        <Btn onClick={() => go('logins')}><KeyRound size={16} /> Member logins</Btn></Card>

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
            <select value={draft[p.id]?.role ?? p.role} disabled={p.id === user.id} onChange={e => edit(p.id, { role: e.target.value as Role })}>{(['MEMBER', 'CASHIER', 'ADMIN'] as Role[]).map(r => <option key={r} value={r}>{r[0] + r.slice(1).toLowerCase()}</option>)}</select>
          </div></div>
          {p.id !== user.id && <button className="archive-btn" onClick={() => reset(p.id, p.name)}>Reset password</button>}
          {dirty(p) && <Btn onClick={() => save(p)}><Save size={16} /> Save changes</Btn>}
          {p.role !== 'MEMBER' && <label className="fld"><small>Own member record (for their contribution)</small><select value={draft[p.id]?.memberId ?? p.memberId ?? ''} onChange={e => edit(p.id, { memberId: e.target.value })}><option value="">Not linked</option>{free(p).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
        </Card>))}
    </Phone>
  );
}
