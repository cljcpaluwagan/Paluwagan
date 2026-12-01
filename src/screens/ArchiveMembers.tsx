import React, { useState } from 'react';
import { Phone, Card, Pill } from '../components/Phone';
import { useApp } from '../state/AppContext';
import { Note } from '../components/ui';
import { can } from '../lib/permissions';

/** Archiving lives here (Settings), not on the member list. History and any owed payout are kept. */
export default function ArchiveMembers() {
  const { user, snap, run } = useApp(); const [q, setQ] = useState('');
  if (!user || !snap) return null;
  if (!can(user.role, 'member.manage')) return <Phone title="Archive Members" active={3} back><Note tone="warn">Only the Cashier or Admin can archive members.</Note></Phone>;
  const owed = new Set(snap.eligible.filter(id => !snap.payouts.some(p => p.memberId === id)));
  const list = snap.members.filter(m => !m.archived && m.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Phone title="Archive Members" active={3} back>
      <Note>Archived members keep their full history. If they are still owed a payout in the running cycle, it stays on the schedule.</Note>
      <input className="arch-search" value={q} placeholder="Search name" onChange={e => setQ(e.target.value)} />
      {list.map(m => (
        <Card key={m.id} className="mrow"><div className="mrow-in"><div className="mrow-info"><b>{m.name}</b><small className="muted">{owed.has(m.id) ? 'Payout still owed' : 'Payout received'}</small></div>
          <div className="mrow-act"><button className="archive-btn" onClick={() => window.confirm(`Archive ${m.name}? Their history and any owed payout are kept.`) && run(r => r.archiveMember(m.id), 'Member archived')}>Archive</button></div></div></Card>))}
      {list.length === 0 && <Card><p className="muted">No members found.</p></Card>}
    </Phone>
  );
}
