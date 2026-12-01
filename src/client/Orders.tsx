import { useState } from 'react';
import { CalendarDays, Clock, Loader2, MapPin, Truck, MessageCircle, ReceiptText, WifiOff } from 'lucide-react';
import { useApp } from '../data/store';
import { commitMedia } from '../lib/media';
import { longDate, peso, prettyDate, clock } from '../lib/format';
import { ReceiptPayForm, emptyPay, payEntryError, toGcashPayment, type PayEntry } from '../ui/ReceiptPay';
import { Empty, Field, ImagePicker, Pill, Sheet, StoredImage, Tag, TopBar } from '../ui/kit';
import { DeliveredBanner, SAT, Stars, ratingWord } from '../ui/blocks';
import { OrderTracker, STATUS_FLOW, STATUS_LABEL, StatusStage } from '../ui/Anim';
import type { Order, PayStatus, Satisfaction } from '../types';

const SCHED = { requested: ['gold', 'Requested'], confirmed: ['green', 'Confirmed'], for_negotiation: ['red', 'For Negotiation'] } as const;
const PAYTXT: Record<PayStatus, [string, 'gold' | 'red' | 'green']> = { unpaid: ['Unpaid', 'gold'], pending_verification: ['Verifying payment', 'gold'], paid: ['Paid', 'green'], refunded: ['Refunded', 'red'] };

export function Orders({ onOpen }: { onOpen: (o: Order) => void }) {
  const { snap, drafts } = useApp();
  return (
    <>
      <TopBar title="My Orders" />
      <div className="scroll">
        {drafts.map(d => (
          <div key={d.draft.key} className="card mb-3 !border-dashed !border-gold">
            <div className="flex items-center gap-2 text-[12px] font-bold text-gold-dark"><WifiOff size={14} /> WAITING FOR CONNECTION</div>
            <b className="mt-1 block">{d.summary}</b><div className="mt-1 text-[13px] text-[color:var(--muted)]">{prettyDate(d.draft.date)} · {d.draft.time} · {peso(d.total)}</div>
            <p className="mt-1 text-[12px] text-[color:var(--muted)]">Not confirmed yet — it will be sent automatically when you’re back online.</p>
          </div>
        ))}
        {!snap.orders.length && !drafts.length && <Empty icon={<ReceiptText size={40} />} text="No orders yet. Your delicious history will show up here." />}
        {snap.orders.map(o => {
          const idx = STATUS_FLOW.indexOf(o.status);
          const firstItem = o.items[0];
          const menuPhoto = firstItem ? snap.menu.find(m => m.id === firstItem.menuItemId) : undefined;
          const totalQty = o.items.reduce((sum, item) => sum + item.qty, 0);
          return (
            <button key={o.id} className="card order-history-card mb-3 block w-full text-left" onClick={() => onOpen(o)}>
              <div className="order-history-head"><small className="order-code break-all">#{o.code}</small><Pill status={o.status} /></div>
              <div className="order-history-layout">
                <StoredImage bucket="menu-images" path={menuPhoto?.imagePath ?? null} category={menuPhoto?.category} className="order-history-photo" alt={firstItem?.name ?? 'Food order'} />
                <div className="order-history-content">
                  <div className="order-history-meta"><b>Items Qty:</b> {totalQty}</div>
                  <div className="order-history-meta"><CalendarDays size={14} className="flex-none"/><span><b>Ordered:</b> {prettyDate(o.createdAt.slice(0, 10))}</span></div>
                  <div className="order-history-meta"><Clock size={14} className="flex-none"/><span><b>Schedule:</b> {prettyDate(o.scheduledDate)} · {o.scheduledTime}</span></div>
                </div>
              </div>
              <div className="order-history-products"><b>Products</b>{o.items.map((i,k)=><div key={k} className="order-product-line"><span>{i.name}</span><b>× {i.qty}</b></div>)}</div>
              {o.status !== 'cancelled' && <div className="order-history-progress">{STATUS_FLOW.map((s, i) => <i key={s} className={'h-1.5 flex-1 rounded-full ' + (i <= idx ? (s === 'preparing' ? 'bg-ember' : 'bg-gold') : 'bg-black/10')} />)}</div>}
              {o.proposedDate && <p className="mt-2 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[12px] font-bold text-amber-800">The store proposed a new schedule — tap to respond</p>}
            </button>
          );
        })}
      </div>
    </>
  );
}

function FeedbackSheet({ o, initial, onClose }: { o: Order; initial: number; onClose: () => void }) {
  const { repo, run } = useApp(); const [rating, setRating] = useState(initial || 5); const [sat, setSat] = useState<Satisfaction>('satisfied'); const [text, setText] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Rate your order" onClose={onClose}>
      <div className="text-center"><Stars value={rating} size={38} onChange={setRating} /><p className="mt-1 font-display text-[18px] font-bold text-gold-dark">{ratingWord(rating)}</p></div>
      <p className="label">How was your food?</p>
      <div className="grid grid-cols-3 gap-2">{(Object.keys(SAT) as Satisfaction[]).map(k => <button key={k} onClick={() => setSat(k)} className={'rounded-2xl border py-2.5 text-center text-[13px] font-bold ' + (sat === k ? 'border-gold bg-gold/10 text-gold-dark ring-2 ring-gold/30' : 'bg-white')}><span className="block text-[26px]">{SAT[k].emoji}</span>{SAT[k].label}</button>)}</div>
      <Field label="Comment (optional)"><textarea className="input" rows={3} maxLength={300} value={text} onChange={e => setText(e.target.value)} placeholder="Tell us what you liked…" /></Field>
      <button className="btn mt-5" disabled={busy} onClick={async () => { setBusy(true); await run(() => repo.submitFeedback(o.id, { rating, satisfaction: sat, comment: text }), 'Thank you for your feedback! 💛'); setBusy(false); onClose(); }}>{busy && <Loader2 size={18} className="animate-spin" />}Submit feedback</button>
    </Sheet>
  );
}

export function OrderDetail({ id, onBack, onChat }: { id: string; onBack: () => void; onChat: () => void }) {
  const { snap, repo, run, toast, refresh } = useApp();
  const o = snap.orders.find(x => x.id === id); const [busy, setBusy] = useState(false); const [pay, setPay] = useState<PayEntry>(emptyPay()); const [payNow, setPayNow] = useState(false); const [rate, setRate] = useState<number | null>(null);
  if (!o) return <><TopBar title="Order" onBack={onBack} /><div className="scroll"><Empty icon={<ReceiptText size={40} />} text="Order not found." /></div></>;
  const idx = STATUS_FLOW.indexOf(o.status); const [sTone, sText] = SCHED[o.scheduleStatus]; const [pText, pTone] = PAYTXT[o.paymentStatus];
  const mine = snap.messages.filter(m => m.orderId === o.id).length; const fb = snap.feedback.find(f => f.orderId === o.id); const delivered = o.status === 'delivered';

  async function sendPayment() {
    const bad = payEntryError(pay, o!.total); if (bad) return toast(bad, 'err');
    setBusy(true);
    try { if (pay.proof) await commitMedia(repo, 'user-uploads', pay.proof); await repo.submitPayment(o!.id, toGcashPayment(pay)); await refresh(); setPay(emptyPay()); toast('Payment sent. The store will verify it.', 'ok'); }
    catch (e) { toast(e instanceof Error ? e.message : 'Could not send the payment', 'err'); } finally { setBusy(false); }
  }

  return (
    <>
      <TopBar title={`Order #${o.code.slice(-12)}`} onBack={onBack} />
      <div className="scroll">
        {delivered ? <DeliveredBanner /> : <StatusStage status={o.status} />}
        {o.status !== 'cancelled' && <div className="mt-3"><OrderTracker status={o.status} /></div>}
        {delivered && (<>
          {fb ? (
            <div className="card mt-3 text-center"><p className="font-display text-[18px] font-bold">Thanks for rating!</p><div className="mt-1"><Stars value={fb.rating} size={26} /></div><p className="mt-1 text-[13px] font-bold text-gold-dark">{SAT[fb.satisfaction].emoji} {SAT[fb.satisfaction].label} · {fb.rating.toFixed(1)} / 5.0 {ratingWord(fb.rating)}</p>{fb.comment && <p className="mx-auto mt-2 max-w-[280px] rounded-xl bg-[#FFF1E0] p-2.5 text-[13px] italic">“{fb.comment}”</p>}</div>
          ) : (<>
            <div className="card mt-3 text-center"><p className="font-display text-[20px] font-bold">Rate Your Order</p><p className="text-[12.5px] text-[color:var(--muted)]">How was your food?</p><div className="mt-2"><Stars value={0} size={36} onChange={n => setRate(n)} /></div></div>
            <div className="card mt-3 flex items-center gap-3 !bg-[#FFF3D6]"><span className="text-[40px]">😋</span><div className="flex-1"><b className="block text-[15px] leading-tight">Your Food Satisfaction</b><small className="text-[12px] leading-tight text-[color:var(--muted)]">Let us know how we did!</small></div><button className="btn btn-sm" onClick={() => setRate(5)}>Give Feedback</button></div>
          </>)}
          <div className="card mt-3 flex items-center gap-3"><span className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-gold/10 text-gold"><Truck size={26} /></span><div className="min-w-0 flex-1 text-[13px]"><b className="block text-[14px]">Delivery Info</b><span className="flex items-start gap-1"><MapPin size={12} className="mt-1 flex-none" /><span>Delivered to: <b>{o.customerName}</b></span></span><span className="block text-[12px] text-[color:var(--muted)]">Delivered at: {o.deliveredAt ? `${prettyDate(o.deliveredAt.slice(0, 10))} ${clock(o.deliveredAt)}` : prettyDate(o.scheduledDate)}</span></div><Tag tone="green">On Time</Tag></div>
        </>)}
        {o.status !== 'cancelled' && (
          <div className="card mt-3">
            {STATUS_FLOW.map((s, i) => (
              <div key={s} className="flex items-center gap-3 py-1.5">
                <span className={'grid h-6 w-6 place-items-center rounded-full text-[11px] font-extrabold ' + (i < idx ? 'bg-gold text-white' : i === idx ? 'bg-ink text-gold ring-2 ring-gold' : 'bg-black/10 text-black/40')}>{i < idx ? '✓' : i + 1}</span>
                <span className={i === idx ? 'font-bold' : i < idx ? '' : 'text-black/40'}>{STATUS_LABEL[s]}{s === 'preparing' && i === idx ? ' 🔥' : ''}</span>
              </div>
            ))}
          </div>
        )}

        <div className="card mt-3">
          <div className="flex items-center justify-between"><b>Schedule</b><Tag tone={sTone}>{sText}</Tag></div>
          <p className="mt-1 text-[14px]">{longDate(o.scheduledDate)} · {o.scheduledTime}</p>
          {o.proposedDate && (
            <div className="mt-3 rounded-xl bg-amber-50 p-3">
              <b className="text-amber-900">The store proposed:</b><p className="text-[14px]">{longDate(o.proposedDate)} · {o.proposedTime}</p>
              <div className="mt-2 flex gap-2"><button className="btn btn-sm" onClick={() => run(() => repo.respondReschedule(o.id, true), 'New schedule confirmed ✓')}>Accept</button><button className="btn-line btn-sm" onClick={() => run(() => repo.respondReschedule(o.id, false), 'Proposal declined')}>Decline</button></div>
              <p className="mt-2 text-[11.5px] text-amber-900/70">Nothing changes until you accept. Accepting re-checks availability.</p>
            </div>
          )}
          {o.scheduleStatus === 'for_negotiation' && !o.proposedDate && <p className="mt-2 text-[12.5px] text-[color:var(--muted)]">That date was full. The store will message you with another time.</p>}
        </div>

        <div className="card mt-3">
          <div className="flex items-center justify-between"><b>Payment · {o.paymentMethod === 'cod' ? 'Cash on Delivery' : o.paymentMethod === 'gcash' ? 'GCash' : 'Cash'}</b><Tag tone={pTone}>{pText}</Tag></div>
          {o.paymentMethod !== 'gcash' && o.paymentStatus === 'unpaid' && o.status !== 'cancelled' && snap.settings.payGcashEnabled && !payNow && (
            <div className="mt-3 rounded-2xl bg-blue-50 p-3 text-blue-900"><b className="text-[14px]">Want to pay now?</b><p className="mt-1 text-[12.5px]">You do not have to wait for the delivery. Pay by GCash or e-wallet now, and once the store approves it your order shows <b>Paid</b> (the rider will not collect cash).</p>
              <button className="btn btn-sm mt-3" onClick={() => setPayNow(true)}>Pay now · {peso(o.total)}</button></div>)}
          {(o.paymentMethod === 'gcash' || payNow) && o.paymentStatus === 'unpaid' && o.status !== 'cancelled' && (
            <div className="mt-3">
              {o.paymentRejectReason && <p className="mb-3 rounded-xl bg-red-50 p-2.5 text-[13px] text-red-800"><b>The store could not verify your last payment:</b> {o.paymentRejectReason}. Please check and send it again.</p>}
              <ReceiptPayForm nested total={o.total} entry={pay} onChange={setPay} ownerFolder={o.customerId} />
              <button className="btn mt-3" disabled={busy} onClick={sendPayment}>{busy ? <Loader2 className="animate-spin" size={16} /> : null} Send payment</button>
              {o.paymentMethod !== 'gcash' && <button className="btn-line btn-sm mt-2" onClick={() => setPayNow(false)}>Cancel · pay cash instead</button>}</div>
          )}
          {o.paymentMethod === 'gcash' && o.paymentStatus === 'pending_verification' && <p className="mt-2 rounded-xl bg-amber-50 p-2.5 text-[13px] text-amber-900">Waiting for the store to verify your payment.{o.paymentRef && <> Reference <b>{o.paymentRef}</b>{o.paymentAmount != null && <> · {peso(o.paymentAmount)}</>}.</>}</p>}
          {o.paymentMethod !== 'gcash' && o.paymentStatus === 'unpaid' && o.status !== 'cancelled' && <p className="mt-2 text-[12.5px] text-[color:var(--muted)]">{o.cashFor ? <>You will hand over <b>{peso(o.cashFor)}</b>. Change to bring: <b>{peso(o.cashFor - o.total)}</b>.</> : <>Pay the rider <b>{peso(o.total)}</b> in cash when your order arrives.</>}</p>}
        </div>

        <div className="card mt-3 text-[14px]">
          <b>Items</b>
          {o.items.map((i, k) => <div key={k} className="mt-2 flex justify-between"><span>{i.name} × {i.qty}</span><span>{peso(i.unitPrice * i.qty)}</span></div>)}
          <div className="mt-3 flex justify-between border-t pt-2"><span>Delivery fee</span><span>{peso(o.deliveryFee)}</span></div>
          <div className="mt-1 flex justify-between text-[17px]"><b>Total</b><b>{peso(o.total)}</b></div>
          <p className="mt-2 text-[11.5px] text-[color:var(--muted)]">Placed {prettyDate(o.createdAt.slice(0, 10))} · {clock(o.createdAt)}</p>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn-dark btn-sm" onClick={onChat}><MessageCircle size={15} /> Message Store{mine ? ` (${mine})` : ''}</button>
          {o.status === 'pending' && <button className="btn-danger btn-sm" onClick={() => { if (confirm('Cancel this order?')) void run(() => repo.cancelOrder(o.id), 'Order cancelled'); }}>Cancel</button>}
        </div>
      </div>
      {rate !== null && <FeedbackSheet o={o} initial={rate} onClose={() => setRate(null)} />}
    </>
  );
}
