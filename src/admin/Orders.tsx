import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, Check, ChevronRight, ClipboardList, Copy, MapPin, MessageSquare, Phone, Search, Star, Undo2 } from 'lucide-react';
import { useApp } from '../data/store';
import { marginOf } from '../lib/costing';
import { addDays, clock, longDate, peso, prettyDate, todayISO, iso } from '../lib/format';
import { AdminHeader, DeliveredBanner, SAT, Stars, ratingWord } from '../ui/blocks';
import { commitMedia } from '../lib/media';
import { METHODS } from '../lib/receipt';
import { Calendar, Empty, Field, ImagePicker, Pill, Sheet, StoredImage, Tag, TimeChips, TopBar } from '../ui/kit';
import { OrderTracker, STATUS_FLOW, STATUS_LABEL, StatusStage } from '../ui/Anim';
import type { DayInfo, Order, OrderStatus, PayStatus } from '../types';
import type { Nav } from './AdminApp';

const FILTERS: { id: string; label: string; test: (o: Order) => boolean }[] = [
  { id: 'all', label: 'All', test: () => true },
  { id: 'active', label: 'Active', test: o => !['delivered', 'cancelled'].includes(o.status) },
  { id: 'pending', label: 'Pending', test: o => o.status === 'pending' }, { id: 'ongoing', label: 'Ongoing', test: o => o.status === 'ongoing' },
  { id: 'preparing', label: 'Preparing 🔥', test: o => o.status === 'preparing' }, { id: 'packing', label: 'Packing 📦', test: o => o.status === 'packing' },
  { id: 'delivery', label: 'Delivery 🛵', test: o => o.status === 'delivery' }, { id: 'delivered', label: 'Delivered ✅', test: o => o.status === 'delivered' },
  { id: 'cancelled', label: 'Cancelled', test: o => o.status === 'cancelled' },
];
const PAYTONE: Record<PayStatus, ['gold' | 'red' | 'green', string]> = { unpaid: ['gold', 'Unpaid'], pending_verification: ['red', 'Verify payment'], paid: ['green', 'Paid'], refunded: ['red', 'Refunded'] };

export function OrderQueue({ nav }: { nav: Nav }) {
  const { snap } = useApp(); const [f, setF] = useState('all'); const [q, setQ] = useState('');
  const list = useMemo(() => { const t = FILTERS.find(x => x.id === f)!.test; const s = q.trim().toLowerCase(); return snap.orders.filter(o => t(o) && (!s || o.code.toLowerCase().includes(s) || o.customerName.toLowerCase().includes(s) || o.mobile.includes(s))).sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.scheduledTime.localeCompare(b.scheduledTime)); }, [snap.orders, f, q]);
  return (
    <>
      <AdminHeader nav={nav} />
      <div className="scroll">
        <div className="relative"><Search size={18} className="absolute inset-y-0 left-3.5 my-auto text-[#A17A5B]" /><input className="input !pl-11" placeholder="Search order #, name, mobile" value={q} onChange={e => setQ(e.target.value)} /></div>
        <button className="orders-summary mt-3 w-full text-left" onClick={() => setF('all')}>
          <span className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-gradient-to-br from-[#FF922E] to-[#E85A0C] text-white shadow-md"><ClipboardList size={25} /></span>
          <span className="min-w-0 flex-1"><b className="block font-display text-[19px] leading-tight">All Orders</b><small className="mt-1 block text-[11px] font-semibold text-[#81502A]">Active {snap.orders.filter(o => !['delivered','cancelled'].includes(o.status)).length} · Delivered {snap.orders.filter(o => o.status === 'delivered').length} · Cancelled {snap.orders.filter(o => o.status === 'cancelled').length}</small></span>
          <span className="flex items-center gap-1 rounded-full bg-[#FFDCA9] px-3 py-1.5 text-[23px] font-black text-[#6D360F]">{snap.orders.length}<ChevronRight size={20} /></span>
        </button>
        <div className="order-filter-grid mt-3">{FILTERS.map(x => <button key={x.id} className={'order-filter-card' + (f === x.id ? ' on' : '')} onClick={() => setF(x.id)}><span className="truncate">{x.label}</span><span className="count">{snap.orders.filter(x.test).length}</span></button>)}</div>
        {!list.length && <Empty icon={<Check size={36} />} text="No orders here." />}
        <div className="mt-3 space-y-3">{list.map(o => {
          const firstItem = o.items[0];
          const menuPhoto = firstItem ? snap.menu.find(m => m.id === firstItem.menuItemId) : undefined;
          const statusAction = o.status === 'pending' ? 'Accept Order' : ['delivered', 'cancelled'].includes(o.status) ? 'View Details' : 'Update Status';
          return (
            <article key={o.id} className="order-card relative overflow-hidden">
              {o.status === 'preparing' && <span className="absolute inset-x-0 top-0 h-1 stripe" />}
              <div className="order-history-head"><small className="order-code break-all">#{o.code}</small><Pill status={o.status} /></div>
              <div className="order-history-layout">
                <StoredImage bucket="menu-images" path={menuPhoto?.imagePath ?? null} category={menuPhoto?.category} className="order-history-photo" alt={firstItem?.name ?? 'Food order'} />
                <div className="order-history-content min-w-0">
                  <div className="order-history-meta"><b>Items Qty:</b> {o.items.reduce((sum, item) => sum + item.qty, 0)}</div>
                  <div className="order-history-meta"><CalendarClock size={14} className="flex-none"/><span><b>Ordered:</b> {prettyDate(o.createdAt.slice(0, 10))}</span></div>
                  <div className="order-history-meta"><CalendarClock size={14} className="flex-none"/><span><b>Schedule:</b> {prettyDate(o.scheduledDate)} · {o.scheduledTime}</span></div>
                </div>
              </div>
              <div className="order-history-products"><b>Products</b>{o.items.map((i,k)=><div key={k} className="order-product-line"><span>{i.name}</span><b>× {i.qty}</b></div>)}</div>
              <div className="order-list-actions">
                <button className="btn btn-sm order-list-button order-list-button-single" onClick={() => nav.go({ orderId: o.id })}>{statusAction}<ChevronRight size={15}/></button>
              </div>
            </article>);
        })}</div>
      </div>
    </>
  );
}

function Propose({ o, onClose }: { o: Order; onClose: () => void }) {
  const { repo, run } = useApp(); const [d, setD] = useState(o.proposedDate ?? addDays(o.scheduledDate, 1)); const [t, setT] = useState(o.proposedTime ?? o.scheduledTime);
  const [month, setMonth] = useState(new Date(d + 'T12:00:00')); const [days, setDays] = useState<Map<string, DayInfo>>(new Map());
  const load = (m: Date) => repo.availability(iso(new Date(m.getFullYear(), m.getMonth(), 1)), iso(new Date(m.getFullYear(), m.getMonth() + 1, 0))).then(r => setDays(new Map(r.map(x => [x.day, x])))).catch(() => undefined);
  useEffect(() => { void load(month); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const info = days.get(d); const full = !!info && (info.closed || info.booked >= info.capacity);
  return (
    <Sheet title="Propose new schedule" onClose={onClose}>
      <p className="mb-3 text-[13px] text-[color:var(--muted)]">The customer must accept before anything changes. A proposal does not reserve a slot.</p>
      <Calendar month={month} onMonth={m => { setMonth(m); void load(m); }} days={days} selected={d} onSelect={setD} />
      <div className="mt-3"><TimeChips value={t} onChange={setT} /></div>
      {full && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-[13px] font-semibold text-amber-800">That date is full or closed — pick another.</p>}
      <button className="btn mt-4" disabled={full || d < todayISO()} onClick={async () => { await run(() => repo.proposeReschedule(o.id, d, t), 'Proposal sent to customer'); onClose(); }}>Send proposal · {longDate(d)}, {t}</button>
    </Sheet>
  );
}

/** Shown when tapping "Mark delivered" on an unpaid order: choose Cash or GCash, work out the total and the change. */
type GcRecord = { wallet: string; ref: string; paidOn: string; proof: string | null };
const emptyRec = (): GcRecord => ({ wallet: 'GCash', ref: '', paidOn: todayISO(), proof: null });
const refOk = (r: string) => r.replace(/[^A-Za-z0-9]/g, '').length >= 6;

/** The admin keeps a copy of the GCash payment: wallet, REFERENCE number, date and (optional) screenshot. Not only "I received it". */
function GcashRecordFields({ rec, onChange, folder }: { rec: GcRecord; onChange: (r: GcRecord) => void; folder?: string }) {
  return (<div className="mt-3 rounded-2xl border bg-white p-3" style={{ borderColor: 'var(--line)' }}>
    <b className="text-[14px]">GCash payment record</b>
    <Field label="Bank or e-wallet"><select className="input" value={rec.wallet} onChange={e => onChange({ ...rec, wallet: e.target.value })}>{METHODS.map(m => <option key={m}>{m}</option>)}</select></Field>
    <Field label="Reference number (from the GCash receipt)"><input className="input" value={rec.ref} maxLength={40} autoCapitalize="characters" placeholder="e.g. 9017 864 730207" onChange={e => onChange({ ...rec, ref: e.target.value })} /></Field>
    <Field label="Date paid"><input className="input" type="date" max={todayISO()} value={rec.paidOn} onChange={e => onChange({ ...rec, paidOn: e.target.value })} /></Field>
    <div className="mt-3"><small className="text-[11px] font-bold uppercase text-[color:var(--muted)]">Screenshot of the receipt (keep a copy)</small>
      <div className="mt-1"><ImagePicker bucket="user-uploads" ownerFolder={folder} value={rec.proof} onChange={p => onChange({ ...rec, proof: p })} label="Attach screenshot" /></div></div>
    {rec.ref && !refOk(rec.ref) && <p className="mt-2 text-[12px] text-red-700">The reference number must have at least 6 letters or digits.</p>}
  </div>);
}
type PayOut = { method: 'cash' | 'gcash'; received: number; change: number; ref?: string; wallet?: string; paidOn?: string; proofPath?: string | null };

function CollectSheet({ o, onClose, onDone }: { o: Order; onClose: () => void; onDone: (p: PayOut) => Promise<void> }) {
  const { profile } = useApp();
  const [method, setMethod] = useState<'cash' | 'gcash'>(o.paymentMethod === 'gcash' ? 'gcash' : 'cash');
  const [rx, setRx] = useState(o.cashFor ? String(o.cashFor) : ''); const [sure, setSure] = useState(false); const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState<GcRecord>(emptyRec()); const has = !!o.paymentRef;
  const received = Number(rx) || 0; const change = Math.round(Math.max(0, received - o.total) * 100) / 100;
  const quick = [...new Set([o.total, ...[50, 100, 200, 500, 1000].map(n => Math.ceil(o.total / n) * n)])].filter(n => n >= o.total).slice(0, 4);
  const ok = method === 'gcash' ? sure && (has || refOk(rec.ref)) : received >= o.total;
  const go = async () => {
    setBusy(true);
    try { await onDone(method === 'cash' ? { method, received, change } : { method, received: o.total, change: 0, ref: has ? o.paymentRef! : rec.ref, wallet: has ? (o.paymentWallet ?? 'GCash') : rec.wallet, paidOn: has ? (o.paymentPaidOn ?? undefined) : rec.paidOn, proofPath: has ? null : rec.proof }); }
    finally { setBusy(false); }
  };
  return (
    <Sheet title="Collect payment" onClose={onClose}>
      <div className="rounded-2xl bg-black/[.04] p-3 text-[14px]">
        {o.items.map((i, k) => <div key={k} className="flex justify-between py-0.5"><span>{i.name} × {i.qty}</span><span>{peso(i.unitPrice * i.qty)}</span></div>)}
        <div className="mt-1 flex justify-between border-t pt-1.5" style={{ borderColor: 'var(--line)' }}><span>Items amount</span><b>{peso(o.subtotal)}</b></div>
        <div className="flex justify-between"><span>Delivery fee</span><b>{peso(o.deliveryFee)}</b></div>
        <div className="mt-1 flex items-center justify-between border-t pt-2 text-[17px]" style={{ borderColor: 'var(--line)' }}><b>Total to collect</b><b className="text-gold-dark">{peso(o.total)}</b></div>
      </div>
      <p className="label">Customer paid by</p>
      <div className="grid grid-cols-2 gap-2">{(['cash', 'gcash'] as const).map(m => <button key={m} onClick={() => { setMethod(m); setSure(false); }} className={'rounded-2xl border py-3 text-[15px] font-extrabold ' + (method === m ? 'border-gold bg-gold/10 text-gold-dark ring-2 ring-gold/30' : 'bg-white')}>{m === 'cash' ? '💵 Cash' : '📱 GCash'}</button>)}</div>
      {method === 'cash' ? (<>
        <Field label="Cash received (₱)"><input className="input !text-[20px] font-bold" type="number" inputMode="decimal" min="0" autoFocus value={rx} onChange={e => setRx(e.target.value)} placeholder={String(o.total)} /></Field>
        <div className="mt-2 flex flex-wrap gap-2">{quick.map((n, i) => <button key={n} className="chip" onClick={() => setRx(String(n))}>{i === 0 ? 'Exact' : peso(n)}</button>)}</div>
        <div className={'mt-3 flex items-center justify-between rounded-2xl p-3 ' + (received && received < o.total ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800')}>
          <b>{received && received < o.total ? 'Short by' : 'Change to give'}</b><b className="text-[24px]">{peso(received && received < o.total ? o.total - received : change)}</b>
        </div>
      </>) : (<>
        {has ? <div className="mt-3 rounded-2xl border bg-white p-3 text-[13px]" style={{ borderColor: 'var(--line)' }}>
          <b className="text-[14px]">Customer's payment</b>
          <div className="mt-2 grid grid-cols-3 gap-2"><div className="rounded-xl bg-black/[.04] p-2">{o.paymentWallet ?? 'GCash'} ref<b className="block break-all">{o.paymentRef}</b></div><div className="rounded-xl bg-black/[.04] p-2">Amount<b className="block">{o.paymentAmount != null ? peso(o.paymentAmount) : '—'}</b></div><div className="rounded-xl bg-black/[.04] p-2">Date<b className="block">{o.paymentPaidOn ? longDate(o.paymentPaidOn) : '—'}</b></div></div>
          {o.paymentProofPath && <StoredImage bucket="user-uploads" path={o.paymentProofPath} className="mt-2 max-h-56 w-full rounded-xl bg-black/5 object-contain" alt="Payment proof" />}
        </div> : <GcashRecordFields rec={rec} onChange={setRec} folder={profile?.id} />}
        <label className="mt-3 flex items-start gap-3 rounded-2xl border bg-white p-3 text-[14px]"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#F0560E]" checked={sure} onChange={e => setSure(e.target.checked)} /><span>I checked the reference{has ? ` ${o.paymentRef}` : ''} and received <b>{peso(o.total)}</b> in my GCash.</span></label>
      </>)}
      <button className="btn mt-4" disabled={!ok || busy} onClick={go}>Confirm payment & mark delivered</button>
    </Sheet>
  );
}

/** Mark a GCash order as paid WITHOUT delivering (customer paid outside the app): the reference and proof are saved too. */
function RecordPaymentSheet({ o, onClose, onDone }: { o: Order; onClose: () => void; onDone: (p: PayOut) => Promise<void> }) {
  const { profile } = useApp(); const [rec, setRec] = useState<GcRecord>(emptyRec()); const [sure, setSure] = useState(false); const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Record GCash payment" onClose={onClose}>
      <p className="text-[13px] text-[color:var(--muted)]">Save the reference number (and a screenshot) so you keep a copy of this payment of <b>{peso(o.total)}</b>.</p>
      <GcashRecordFields rec={rec} onChange={setRec} folder={profile?.id} />
      <label className="mt-3 flex items-start gap-3 rounded-2xl border bg-white p-3 text-[14px]"><input type="checkbox" className="mt-1 h-5 w-5 accent-[#F0560E]" checked={sure} onChange={e => setSure(e.target.checked)} /><span>I received <b>{peso(o.total)}</b> in my GCash.</span></label>
      <button className="btn mt-4" disabled={!sure || !refOk(rec.ref) || busy} onClick={async () => { setBusy(true); try { await onDone({ method: 'gcash', received: o.total, change: 0, ref: rec.ref, wallet: rec.wallet, paidOn: rec.paidOn, proofPath: rec.proof }); } finally { setBusy(false); } }}>Save & mark paid</button>
    </Sheet>
  );
}

export function OrderProcess({ id, nav }: { id: string; nav: Nav }) {
  const { snap, repo, run, toast } = useApp(); const [propose, setPropose] = useState(false); const [collect, setCollect] = useState(false); const [record, setRecord] = useState(false);
  const o = snap.orders.find(x => x.id === id); const back = () => nav.go({ orderId: null });
  if (!o) return <><TopBar title="Order" onBack={back} /><div className="scroll"><Empty icon={<Check size={36} />} text="Order not found." /></div></>;
  const idx = STATUS_FLOW.indexOf(o.status); const next = STATUS_FLOW[idx + 1] as OrderStatus | undefined; const prev = STATUS_FLOW[idx - 1] as OrderStatus | undefined; const closed = o.status === 'delivered' || o.status === 'cancelled';
  const blocked = o.status === 'pending' && o.scheduleStatus === 'for_negotiation';
  const rev = o.items.reduce((a, i) => a + i.unitPrice * i.qty, 0); const cost = o.items.reduce((a, i) => a + i.unitCost * i.qty, 0); const m = marginOf(rev, cost);
  const [pt, ptxt] = PAYTONE[o.paymentStatus];
  const verb: Record<string, string> = { ongoing: 'Accept order', preparing: 'Start cooking 🔥', packing: 'Start packing', delivery: 'Out for delivery', delivered: 'Mark delivered' };

  async function advance() {
    if (!next) return;
    if (next === 'delivered' && o!.paymentStatus !== 'paid') { setCollect(true); return; }   // collect payment first (cash + change, or GCash)
    await run(async () => {
      if (o!.status === 'pending' && o!.scheduleStatus === 'requested') await repo.confirmSchedule(o!.id);   // accepting confirms the held slot (server re-checks capacity)
      await repo.setOrderStatus(o!.id, next);
    }, `${STATUS_LABEL[next]} ✓`);
  }
  async function recordWith(p: PayOut) { await run(async () => { if (p.proofPath) await commitMedia(repo, 'user-uploads', p.proofPath); await repo.collectPayment(o!.id, p); }, 'Payment saved ✓'); setRecord(false); }
  async function deliverWith(p: PayOut) { await run(async () => { if (p.proofPath) await commitMedia(repo, 'user-uploads', p.proofPath); await repo.collectPayment(o!.id, p); await repo.setOrderStatus(o!.id, 'delivered'); }, 'Delivered & paid ✓'); setCollect(false); }
  const call = o.mobile.replace(/[^\d+]/g, ''); const fb = snap.feedback.find(f => f.orderId === o.id);
  return (
    <>
      <TopBar title={`Order #${o.code.slice(-12)}`} onBack={back} right={<Pill status={o.status} />} />
      <div className="scroll">
        {o.status === 'delivered' ? <DeliveredBanner /> : <StatusStage status={o.status} />}
        {o.status !== 'cancelled' && <div className="mt-3"><OrderTracker status={o.status} /></div>}

        {!closed && next && <button className="btn mt-3" disabled={blocked} onClick={advance}>{verb[next]} <ChevronRight size={18} /></button>}
        {blocked && <p className="mt-2 rounded-xl bg-amber-50 p-3 text-[13px] font-semibold text-amber-800">This date is full. Confirm the schedule or propose another date before accepting.</p>}
        {!closed && <div className="mt-2 flex gap-2">{prev && o.status !== 'pending' && <button className="btn-line btn-sm" onClick={() => run(() => repo.setOrderStatus(o.id, prev), `Back to ${STATUS_LABEL[prev]}`)}><Undo2 size={15} /> Back a step</button>}
          <button className="btn-danger btn-sm ml-auto" onClick={() => { if (confirm('Cancel this order?')) void run(() => repo.cancelOrder(o.id), 'Order cancelled'); }}>Cancel order</button></div>}

        <div className="card mt-4 flex items-stretch gap-3">
          <div className="min-w-0 flex-1">
            <small className="text-[11px] font-bold uppercase tracking-wider text-[color:var(--muted)]">Customer</small>
            <p className="mt-0.5 truncate font-display text-[22px] font-bold leading-tight">{o.customerName}</p>
            <a href={`tel:${call}`} className="mt-1.5 flex items-center gap-2 text-[14px] font-semibold text-blue-700"><Phone size={15} className="flex-none" />{o.mobile}</a>
            <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.address)}`} target="_blank" rel="noreferrer" className="mt-1 flex items-start gap-2 text-[14px]"><MapPin size={15} className="mt-0.5 flex-none" />{o.address}</a>
          </div>
          <div className="flex w-[112px] flex-none flex-col justify-center gap-2">
            <button className="btn-line btn-sm !px-2" onClick={() => { void navigator.clipboard?.writeText(`${o.customerName}\n${o.mobile}\n${o.address}`); toast('Delivery details copied', 'ok'); }}><Copy size={14} /> Copy</button>
            <button className="btn-line btn-sm !px-2" onClick={() => nav.go({ orderId: null, tab: 'more', more: 'messages', thread: o.customerId })}><MessageSquare size={14} /> Message</button>
          </div>
        </div>

        {o.status === 'delivered' && (
          <div className="card mt-3 !border-[#F7DFA6] !bg-[#FFF8E8] !p-3">
            <div className="flex items-center justify-between gap-2"><span className="flex min-w-0 items-center gap-1.5 text-[13.5px] font-extrabold leading-tight"><Star size={17} className="flex-none fill-[#FFB21A] text-[#F29A0E]" /><span>Customer Feedback &amp; Ratings</span></span><Tag tone={fb ? 'green' : 'gold'}>{fb ? 'Submitted' : 'Waiting'}</Tag></div>
            {fb ? (<>
              <div className="mt-2 grid grid-cols-[72px_1fr] items-center gap-2">
                <div className="text-center"><span className="block text-[38px] leading-none">{SAT[fb.satisfaction].emoji}</span><small className="mt-1 inline-block rounded-md bg-green-600 px-2 py-px text-[10px] font-extrabold text-white">{SAT[fb.satisfaction].label}</small></div>
                <div className="rounded-2xl bg-white p-2.5 text-center shadow-sm"><Stars value={fb.rating} size={19} /><b className="mt-0.5 block text-[19px] leading-tight">{fb.rating.toFixed(1)} / 5.0</b><i className="text-[15px] font-extrabold not-italic text-gold-dark">{ratingWord(fb.rating)}</i></div>
              </div>
              {fb.comment && <p className="mt-2 rounded-xl bg-[#FFEBD2] p-2.5 text-[13px] italic">“{fb.comment}”</p>}
              <small className="mt-1 block text-right text-[11px] text-[color:var(--muted)]">{prettyDate(fb.createdAt.slice(0, 10))} · {clock(fb.createdAt)}</small>
            </>) : <div className="mt-2 text-center"><div className="flex justify-center"><Stars value={0} size={24} /></div><p className="mt-1 text-[13px] text-[color:var(--muted)]">The customer has not rated this order yet.</p></div>}
          </div>)}

        <div className="card mt-3"><div className="flex items-center justify-between"><b>Schedule</b><Tag tone={o.scheduleStatus === 'confirmed' ? 'green' : o.scheduleStatus === 'requested' ? 'gold' : 'red'}>{o.scheduleStatus.replace('_', ' ')}</Tag></div>
          <p className="mt-1">{longDate(o.scheduledDate)} · {o.scheduledTime}</p>
          {o.proposedDate && <p className="mt-2 rounded-xl bg-amber-50 p-2.5 text-[13px] text-amber-900">Proposed to customer: <b>{longDate(o.proposedDate)} · {o.proposedTime}</b> — waiting for their answer.</p>}
          {!closed && o.scheduleStatus !== 'confirmed' && <div className="mt-3 flex gap-2"><button className="btn btn-sm" onClick={() => run(() => repo.confirmSchedule(o.id), 'Schedule confirmed ✓')}>Confirm schedule</button><button className="btn-line btn-sm" onClick={() => setPropose(true)}><CalendarClock size={15} /> Propose other</button></div>}
          {!closed && o.scheduleStatus === 'confirmed' && <button className="btn-line btn-sm mt-3" onClick={() => setPropose(true)}><CalendarClock size={15} /> Reschedule</button>}</div>

        <div className="card mt-3"><div className="flex items-center justify-between"><b>Payment · {o.paymentMethod === 'cod' ? 'Cash on Delivery' : o.paymentMethod === 'gcash' ? 'GCash' : 'Cash'}</b><Tag tone={pt}>{ptxt}</Tag></div>
          {o.cashFor != null && o.paymentStatus !== 'paid' && <div className="mt-2 rounded-xl bg-amber-50 p-2.5 text-[13px] font-semibold text-amber-900">Customer will hand over <b>{peso(o.cashFor)}</b> → bring change <b>{peso(o.cashFor - o.total)}</b></div>}
          {o.cashReceived != null && <div className="mt-2 grid grid-cols-2 gap-2 text-[13px]"><div className="rounded-xl bg-black/[.04] p-2">Cash received<b className="block text-[16px]">{peso(o.cashReceived)}</b></div><div className="rounded-xl bg-green-50 p-2 text-green-800">Change given<b className="block text-[16px]">{peso(o.changeGiven ?? 0)}</b></div></div>}
          {o.paymentRef && <div className="mt-3 grid grid-cols-3 gap-2 text-[12px]"><div className="rounded-xl bg-black/[.04] p-2">{o.paymentWallet ?? 'GCash'} ref<b className="block break-all text-[13px]">{o.paymentRef}</b></div><div className="rounded-xl bg-black/[.04] p-2">Amount sent<b className="block text-[14px]">{o.paymentAmount != null ? peso(o.paymentAmount) : '—'}</b></div><div className="rounded-xl bg-black/[.04] p-2">Date paid<b className="block text-[13px]">{o.paymentPaidOn ? longDate(o.paymentPaidOn) : '—'}</b></div></div>}
          {o.paymentRejectReason && o.paymentStatus === 'unpaid' && <p className="mt-2 rounded-xl bg-red-50 p-2.5 text-[12.5px] text-red-800">Rejected: {o.paymentRejectReason}</p>}
          {o.paymentProofPath && <div className="mt-3"><small className="text-[11px] font-bold uppercase text-[color:var(--muted)]">GCash screenshot from customer</small><StoredImage bucket="user-uploads" path={o.paymentProofPath} className="mt-1 max-h-72 w-full rounded-xl bg-black/5" alt="Payment proof" /></div>}
          {o.paymentMethod === 'gcash' && !o.paymentProofPath && o.paymentStatus === 'unpaid' && <p className="mt-2 text-[12.5px] text-[color:var(--muted)]">No screenshot yet. Check your GCash app before marking paid.</p>}
          <div className="mt-3 flex flex-wrap gap-2">{o.paymentStatus !== 'paid' && <button className="btn btn-sm" onClick={() => { if (o.paymentMethod === 'gcash' && !o.paymentRef) { setRecord(true); return; } if (o.paymentMethod !== 'gcash' || confirm(o.paymentRef ? `Approve this payment?\nReference ${o.paymentRef} · ${peso(o.paymentAmount ?? o.total)}\nCheck it in your GCash history first.` : `Confirm you received ${peso(o.total)} in GCash?`)) void run(() => repo.setPaymentStatus(o.id, 'paid'), 'Marked as paid ✓'); }}>{o.paymentMethod === 'gcash' ? 'Approve payment' : 'Mark paid'}</button>}
            {o.paymentMethod === 'gcash' && o.paymentStatus === 'pending_verification' && <button className="btn-line btn-sm !border-red-300 !text-red-700" onClick={() => { const why = window.prompt('Why is the payment rejected? (the customer will see this)', 'Reference number not found in my GCash'); if (why !== null) void run(() => repo.rejectPayment(o.id, why), 'Payment rejected. The customer can send it again.'); }}>Reject</button>}
            {o.paymentStatus === 'paid' && <button className="btn-line btn-sm" onClick={() => run(() => repo.setPaymentStatus(o.id, 'refunded'), 'Marked refunded')}>Refund</button>}{o.paymentStatus !== 'unpaid' && <button className="btn-line btn-sm" onClick={() => run(() => repo.setPaymentStatus(o.id, 'unpaid'), 'Set to unpaid')}>Set unpaid</button>}</div></div>

        <div className="card mt-3 text-[14px]"><b>Items & profit</b>
          {o.items.map((i, k) => <div key={k} className="mt-2 flex items-center justify-between"><span>{i.name} × {i.qty}<small className="block text-[11px] text-[color:var(--muted)]">cost {peso(i.unitCost)} each</small></span><span className="text-right"><b>{peso(i.unitPrice * i.qty)}</b><small className="block text-[11px] text-green-700">+{peso((i.unitPrice - i.unitCost) * i.qty)}</small></span></div>)}
          <div className="mt-3 flex justify-between border-t pt-2"><span>Delivery fee</span><span>{peso(o.deliveryFee)}</span></div><div className="flex justify-between text-[16px]"><b>Total</b><b>{peso(o.total)}</b></div>
          <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-ink p-3 text-center text-white"><div><small className="block text-[10px] text-white/55">FOOD COST</small><b>{peso(cost)}</b></div><div><small className="block text-[10px] text-white/55">GROSS PROFIT</small><b className="text-gold">{peso(m.profit + o.deliveryFee)}</b></div><div><small className="block text-[10px] text-white/55">MARGIN</small><b>{m.marginPct.toFixed(0)}%</b></div></div>
          {o.note && <p className="mt-3 rounded-xl bg-black/5 p-2.5 text-[13px]">📝 {o.note}</p>}</div>
      </div>
      {propose && <Propose o={o} onClose={() => setPropose(false)} />}
      {collect && <CollectSheet o={o} onClose={() => setCollect(false)} onDone={deliverWith} />}
      {record && <RecordPaymentSheet o={o} onClose={() => setRecord(false)} onDone={recordWith} />}
    </>
  );
}
