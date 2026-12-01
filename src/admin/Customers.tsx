import { useState } from 'react';
import { MapPin, MessageSquare, Phone, Search, Users } from 'lucide-react';
import { useApp } from '../data/store';
import { initials, peso, prettyDate } from '../lib/format';
import { Empty, Pill, Sheet, StoredImage, TopBar } from '../ui/kit';
import type { Profile } from '../types';
import type { Nav } from './AdminApp';

export function CustomersPage({ nav }: { nav: Nav }) {
  const { snap } = useApp(); const [q, setQ] = useState(''); const [sel, setSel] = useState<Profile | null>(null);
  const stats = (id: string) => { const os = snap.orders.filter(o => o.customerId === id && o.status !== 'cancelled'); return { n: os.length, spent: os.reduce((a, o) => a + o.total, 0), last: os[0]?.scheduledDate }; };
  const list = snap.customers.filter(c => `${c.fullName} ${c.mobile} ${c.location}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => stats(b.id).spent - stats(a.id).spent);
  return (
    <>
      <TopBar title="Customer Info" onBack={() => nav.go({ more: null })} />
      <div className="scroll">
        <div className="relative"><Search size={17} className="absolute inset-y-0 left-3.5 my-auto text-black/40" /><input className="input !pl-10" placeholder="Search name, mobile, location" value={q} onChange={e => setQ(e.target.value)} /></div>
        <p className="mt-3 text-[12px] text-[color:var(--muted)]">{list.length} customers · sorted by total spent</p>
        {!list.length && <Empty icon={<Users size={36} />} text="No customers yet." />}
        {list.map(c => { const s = stats(c.id); return (
          <button key={c.id} onClick={() => setSel(c)} className="card mt-2 flex w-full items-center gap-3 text-left !p-3">
            {c.avatarPath ? <StoredImage bucket="user-uploads" path={c.avatarPath} className="h-11 w-11 flex-none rounded-full" /> : <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-ink font-extrabold text-gold">{initials(c.fullName)}</span>}
            <div className="min-w-0 flex-1"><b className="block truncate">{c.fullName}</b><small className="block truncate text-[12px] text-[color:var(--muted)]">{c.location} · {c.mobile}</small></div>
            <div className="text-right"><b className="block text-[14px]">{peso(s.spent)}</b><small className="text-[11px] text-[color:var(--muted)]">{s.n} orders</small></div></button>); })}
      </div>
      {sel && (() => { const s = stats(sel.id); const os = snap.orders.filter(o => o.customerId === sel.id); return (
        <Sheet title="Customer Details" onClose={() => setSel(null)}>
          <div className="text-center"><span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-ink text-[22px] font-extrabold text-gold">{initials(sel.fullName)}</span><h3 className="mt-2 font-display text-[20px] font-bold">{sel.fullName}</h3></div>
          <div className="card mt-3 text-[14px]"><a href={`tel:${sel.mobile.replace(/[^\d+]/g, '')}`} className="flex items-center gap-2 py-1 text-blue-700"><Phone size={16} />{sel.mobile}</a><p className="flex items-start gap-2 py-1"><MapPin size={16} className="mt-0.5 flex-none" />{sel.location} — {sel.address}</p></div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center"><div className="kpi !p-2.5"><small>Orders</small><b className="!text-[18px]">{s.n}</b></div><div className="kpi !p-2.5"><small>Spent</small><b className="!text-[18px]">{peso(s.spent)}</b></div><div className="kpi dark !p-2.5"><small className="!text-white/60">Last</small><b className="!text-[14px]">{s.last ? prettyDate(s.last) : '—'}</b></div></div>
          <button className="btn mt-3" onClick={() => { setSel(null); nav.go({ more: 'messages', thread: sel.id }); }}><MessageSquare size={17} /> Message customer</button>
          {os.slice(0, 6).map(o => <button key={o.id} onClick={() => { setSel(null); nav.go({ orderId: o.id, tab: 'orders', more: null }); }} className="card mt-2 flex w-full items-center justify-between text-left !p-3"><span className="text-[13px]">#{o.code.slice(-12)}<small className="block text-[11px] text-[color:var(--muted)]">{prettyDate(o.scheduledDate)}</small></span><span className="flex items-center gap-2"><b>{peso(o.total)}</b><Pill status={o.status} /></span></button>)}
        </Sheet>); })()}
    </>
  );
}
