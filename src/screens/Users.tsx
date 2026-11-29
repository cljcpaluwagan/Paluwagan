import React, { useEffect, useState } from 'react';
import { shownEmail } from '../lib/login';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Note } from '../components/ui';
import { can } from '../lib/permissions';
import type { Profile, Role } from '../types';

export default function Users() {
  const { user, snap, run, refreshUser } = useApp();
  const [list, setList] = useState<Profile[] | null>(null);
  const load = () => run(async r => { setList(await r.listUsers()); });
  useEffect(() => { if (user && can(user.role, 'users.manage')) load(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) return null;
  if (!can(user.role, 'users.manage')) return <Phone title="Users & Roles" active={3} back><Note tone="warn">Only the Admin can manage users and roles.</Note></Phone>;
  const change = async (p: Profile, role: Role) => {
    if (role === p.role) return;
    if (!window.confirm(`Change ${p.name} from ${p.role} to ${role}?`)) return;
    if (await run(r => r.setRole(p.id, role), 'Role updated')) await load();
  };
  const link = async (p: Profile, memberId: string) => {
    if (await run(r => r.linkMember(p.id, memberId || null), 'Saved')) { await load(); if (p.id === user.id) await refreshUser(); }
  };
  const free = (p: Profile) => (snap?.members ?? []).filter(m => !m.archived && (m.id === p.memberId || !m.linked));
  return (
    <Phone title="Users & Roles" active={3} back>
      <Note>Cashiers can record payments and release payouts. Only Admins can close cycles and manage users. New accounts are Members until you change them. Cashiers and Admins are members too: link each one to their own member record so they can pay their contribution (the other staff member approves it).</Note>
      {!list ? <Card><p className="muted">Loading…</p></Card> : list.map(p => (
        <Card key={p.id} className="mrow"><div className="mrow-in">
          <div className="mrow-info"><b>{p.name}{p.id === user.id ? ' (you)' : ''}</b><small className="muted">{shownEmail(p.email) ?? p.phone ?? '—'}</small></div>
          <div className="mrow-act">
            <Pill tone={p.role === 'ADMIN' ? 'orange' : p.role === 'CASHIER' ? 'blue' : 'green'}>{p.role[0] + p.role.slice(1).toLowerCase()}</Pill>
            <select value={p.role} disabled={p.id === user.id} onChange={e => change(p, e.target.value as Role)}>{(['MEMBER', 'CASHIER', 'ADMIN'] as Role[]).map(r => <option key={r} value={r}>{r[0] + r.slice(1).toLowerCase()}</option>)}</select>
          </div></div>
          {p.role !== 'MEMBER' && <label className="fld"><small>Own member record (for their contribution)</small><select value={p.memberId ?? ''} onChange={e => link(p, e.target.value)}><option value="">Not linked</option>{free(p).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>}
        </Card>))}
    </Phone>
  );
}
