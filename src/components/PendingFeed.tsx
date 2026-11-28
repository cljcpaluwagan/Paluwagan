import React from 'react';
import { Card, Pill } from './Phone';
import { Title } from './ui';
import { useApp } from '../state/AppContext';
import { fmtMonth, peso } from '../lib/dates';

/** Everyone sees who has sent money and is waiting for the Cashier. (Not the reference number, not the picture.) */
export default function PendingFeed({ month }: { month?: string }) {
  const { snap } = useApp();
  const items = (snap?.feed ?? []).filter(f => f.status === 'PENDING' && (!month || f.month === month));
  if (!items.length) return null;
  return (
    <>
      <Title>Payments waiting for approval</Title>
      <Card className="feed">{items.map(f => (
        <div className="feed-row" key={f.id}><span className="mini-avatar">{f.memberName[0]}</span>
          <div><b>{f.memberName}</b><small>sent {peso(f.amount)} via {f.method} · {fmtMonth(f.month)} · waiting for the Cashier</small></div>
          <Pill tone="orange">Waiting</Pill></div>))}
      </Card>
    </>
  );
}
