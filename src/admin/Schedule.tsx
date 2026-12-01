import { useEffect, useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import { useApp } from '../data/store';
import { iso, longDate, todayISO, peso } from '../lib/format';
import { Calendar, Empty, Pill, Stepper, Tag, TopBar } from '../ui/kit';
import type { DayInfo } from '../types';
import type { Nav } from './AdminApp';

export function SchedulePage({ nav }: { nav: Nav }) {
  const { snap, repo, run } = useApp();
  const [month, setMonth] = useState(new Date()); const [sel, setSel] = useState(todayISO()); const [days, setDays] = useState<Map<string, DayInfo>>(new Map());
  const [cap, setCap] = useState(snap.settings.defaultCapacity);
  const load = () => repo.availability(iso(new Date(month.getFullYear(), month.getMonth(), 1)), iso(new Date(month.getFullYear(), month.getMonth() + 1, 0))).then(r => setDays(new Map(r.map(d => [d.day, d])))).catch(() => undefined);
  useEffect(() => { void load(); }, [month, snap.orders, snap.settings.defaultCapacity]); // eslint-disable-line react-hooks/exhaustive-deps
  const info = days.get(sel); useEffect(() => { setCap(info?.capacity ?? snap.settings.defaultCapacity); }, [sel, info?.capacity, snap.settings.defaultCapacity]);
  const booked = info?.booked ?? 0; const closed = info?.closed ?? false; const pctFull = Math.min(100, cap ? (booked / cap) * 100 : 100);
  const dayOrders = snap.orders.filter(o => o.scheduledDate === sel && o.status !== 'cancelled');
  const requests = snap.orders.filter(o => o.scheduleStatus === 'for_negotiation' && !['cancelled', 'delivered'].includes(o.status));

  return (
    <>
      <TopBar title="Schedule Control" />
      <div className="scroll">
        <Calendar admin month={month} onMonth={setMonth} days={days} selected={sel} onSelect={setSel} />
        <div className="card mt-3">
          <div className="flex items-center justify-between"><b className="font-display text-[17px]">{longDate(sel)}</b>{closed ? <Tag tone="red">Closed</Tag> : booked >= cap ? <Tag tone="red">Fully booked</Tag> : <Tag tone="green">Available</Tag>}</div>
          <div className="mt-3 text-center"><span className="text-[36px] font-extrabold">{booked}</span><span className="text-[20px] text-black/40"> / {cap}</span><div className="text-[12px] text-[color:var(--muted)]">booked orders</div></div>
          <div className="bar mt-2"><i style={{ width: pctFull + '%', background: pctFull >= 100 ? '#d9483b' : undefined }} /></div>
          <div className="mt-4 flex items-center justify-between"><span className="text-[14px] font-semibold">Maximum orders this day</span><Stepper value={cap} onChange={setCap} max={99} /></div>
          {cap < booked && <p className="mt-2 text-[12px] font-semibold text-amber-700">Already {booked} booked — existing orders keep their slot, but no new ones can be added.</p>}
          <div className="mt-4 flex flex-wrap gap-2"><button className="btn btn-sm" onClick={() => run(() => repo.setDay(sel, cap, closed), 'Limit saved ✓')}>Set Limit</button>
            <button className="btn-dark btn-sm" onClick={() => run(() => repo.setDay(sel, cap, !closed), closed ? 'Date re-opened' : 'Date closed')}>{closed ? <><Unlock size={16} /> Open Date</> : <><Lock size={16} /> Close Date</>}</button></div>
        </div>

        {dayOrders.length > 0 && <><div className="sect"><div><small>On this date</small><h2>Orders ({dayOrders.length})</h2></div></div>
          {dayOrders.map(o => <button key={o.id} onClick={() => nav.go({ orderId: o.id })} className="card mb-2 flex w-full items-center gap-3 text-left !p-3"><div className="min-w-0 flex-1"><b className="block truncate">{o.customerName}</b><small className="text-[12px] text-[color:var(--muted)]">{o.scheduledTime} · {peso(o.total)}</small></div>{o.scheduleStatus === 'for_negotiation' && <Tag tone="red">Negotiation</Tag>}<Pill status={o.status} /></button>)}</>}

        <div className="sect"><div><small>Customer requests</small><h2>For Negotiation ({requests.length})</h2></div></div>
        {!requests.length && <Empty icon={<Unlock size={32} />} text="No schedule requests need attention." />}
        {requests.map(o => <button key={o.id} onClick={() => nav.go({ orderId: o.id })} className="card mb-2 block w-full text-left"><div className="flex justify-between"><b>{o.customerName}</b><small className="text-[12px]">#{o.code.slice(-8)}</small></div><p className="text-[13px]">Wants {longDate(o.scheduledDate)} · {o.scheduledTime}</p>{o.proposedDate && <p className="text-[12.5px] font-semibold text-amber-700">You proposed {longDate(o.proposedDate)} · {o.proposedTime} — awaiting reply</p>}<span className="mt-1 inline-block text-[12px] font-bold text-gold-dark">Open to confirm or propose →</span></button>)}
      </div>
    </>
  );
}
