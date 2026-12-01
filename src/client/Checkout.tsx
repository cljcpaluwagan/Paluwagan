import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Loader2, Smartphone, Trash2, Banknote } from 'lucide-react';
import { useApp } from '../data/store';
import { addDays, errMsg, iso, longDate, peso, todayISO, uid } from '../lib/format';
import { ReceiptPayForm, emptyPay, payEntryActive, payEntryError, toGcashPayment, type PayEntry } from '../ui/ReceiptPay';
import { Calendar, Field, Stepper, StoredImage, TimeChips, TopBar } from '../ui/kit';
import type { DayInfo, Order, PayMethod } from '../types';
import type { Cart } from './Home';
import { useBackClose } from '../lib/backStack';

/** Cash on delivery: the customer says how much they will hand over, so the rider brings the right change. */
function CashPanel({ total, value, onChange }: { total: number; value: number | null; onChange: (n: number | null) => void }) {
  const quick = [...new Set([...[100, 500, 1000].map(n => Math.ceil(total / n) * n), Math.ceil(total / 1000) * 1000 + 1000])].filter(n => n > total).slice(0, 3);
  const bad = value != null && value < total;
  return (
    <div className="card">
      <b>Cash on Delivery</b>
      <p className="mt-1 text-[13px] text-[color:var(--muted)]">Pay the rider in cash when your order arrives. Tell us how much you will hand over so we bring your change.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={'chip ' + (value == null ? '!border-gold !bg-gold/15 font-extrabold' : '')} onClick={() => onChange(null)}>Exact ({peso(total)})</button>
        {quick.map(n => <button key={n} type="button" className={'chip ' + (value === n ? '!border-gold !bg-gold/15 font-extrabold' : '')} onClick={() => onChange(n)}>{peso(n)}</button>)}
      </div>
      <Field label="Or type the amount you will hand over (₱)"><input className="input" type="number" inputMode="decimal" min={total} placeholder={String(total)} value={value ?? ''} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))} /></Field>
      <div className={'mt-3 flex items-center justify-between rounded-2xl p-3 ' + (bad ? 'bg-red-50 text-red-800' : 'bg-green-50 text-green-800')}>
        <b>{bad ? 'Must be at least the total' : 'Change we will bring'}</b><b className="text-[20px]">{bad ? peso(total) : peso(Math.max(0, (value ?? total) - total))}</b>
      </div>
    </div>
  );
}

export function Checkout({ cart, setCart, onClose, onPlaced }: { cart: Cart; setCart: (c: Cart) => void; onClose: () => void; onPlaced: (o: Order | null) => void }) {
  const { snap, profile, repo, submitOrder, toast } = useApp();
  const [step, setStep] = useState(0);
  const [date, setDate] = useState(addDays(todayISO(), 1)); const [time, setTime] = useState('10:00 AM');
  const [month, setMonth] = useState(new Date(date + 'T12:00:00'));
  const [days, setDays] = useState<Map<string, DayInfo>>(new Map());
  const canCash = snap.settings.payCashEnabled, canGcash = snap.settings.payGcashEnabled;
  const [method, setMethod] = useState<PayMethod>(canCash ? 'cod' : 'gcash'); const [cashFor, setCashFor] = useState<number | null>(null); const [pay, setPay] = useState<PayEntry>(emptyPay()); const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (method === 'gcash' && !canGcash) setMethod('cod'); else if (method !== 'gcash' && !canCash) setMethod('gcash'); }, [canCash, canGcash, method]);   // the store may switch an option off while you shop
  useBackClose(true, onClose);                 // Back on the cart step closes checkout
  useBackClose(step >= 1, () => setStep(0));    // Back on Schedule -> Cart
  useBackClose(step >= 2, () => setStep(1));    // Back on Payment -> Schedule
  const key = useRef(uid());                                   // one idempotency key per checkout attempt → no duplicate orders on retry

  const lines = snap.menu.filter(m => cart[m.id] > 0);
  const sub = lines.reduce((a, m) => a + m.price * cart[m.id], 0); const fee = snap.settings.deliveryFee; const total = sub + fee;
  useEffect(() => { const from = iso(new Date(month.getFullYear(), month.getMonth(), 1)), to = iso(new Date(month.getFullYear(), month.getMonth() + 1, 0)); repo.availability(from, to).then(r => setDays(new Map(r.map(d => [d.day, d])))).catch(() => undefined); }, [repo, month]);
  const info = days.get(date); const full = !!info && (info.closed || info.booked >= info.capacity);
  const slots = info ? Math.max(0, info.capacity - info.booked) : null;
  const unavailable = lines.filter(m => !m.available);
  const profileOk = !!profile && profile.fullName && profile.mobile && profile.address;
  const cashBad = method !== 'gcash' && cashFor != null && cashFor < total;
  const payBad = method === 'gcash' && payEntryActive(pay) ? payEntryError(pay, total) : null;   // the payment details are optional (pay later from My Orders), but if you start, they must be right
  const valid = useMemo(() => lines.length > 0 && unavailable.length === 0 && date >= todayISO() && !cashBad && !payBad, [lines.length, unavailable.length, date, cashBad, payBad]);

  async function place() {
    if (busy || !valid) return; setBusy(true);
    try {
      const o = await submitOrder({ key: key.current, date, time, method, cashFor: method !== 'gcash' && cashFor && cashFor > total ? cashFor : null, note: note.trim(), pay: method === 'gcash' && payEntryActive(pay) ? toGcashPayment(pay) : null, proofPath: null, items: lines.map(m => ({ id: m.id, qty: cart[m.id] })) }, lines.map(m => `${m.name} × ${cart[m.id]}`).join(', '), total);
      if (o && method === 'gcash' && payEntryActive(pay) && o.paymentStatus !== 'pending_verification') toast('Order placed, but the payment details were not accepted (for example the reference was already used). Open My Orders to send them again.', 'info');
      setCart({}); onPlaced(o);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  }

  const titles = ['Your Cart', 'Select Schedule', 'Payment Method'];
  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[color:var(--paper)]">
      <TopBar title={titles[step]} onBack={() => (step ? setStep(step - 1) : onClose())} />
      <div className="flex gap-1.5 bg-white px-4 pb-3 pt-2.5">{[0, 1, 2].map(i => <i key={i} className={'h-1.5 flex-1 rounded-full ' + (i <= step ? 'bg-gold' : 'bg-black/10')} />)}</div>
      <div className="scroll !pb-40">
        {step === 0 && <>
          {!lines.length && <p className="py-16 text-center text-[color:var(--muted)]">Your cart is empty.</p>}
          {(() => {
            // same dish in several sizes/pcs -> ONE card with a list; everything else keeps its own card
            const groups: { key: string; name: string; items: typeof lines }[] = [];
            for (const m of lines) { const k = m.groupName ? 'g:' + m.groupName : 'i:' + m.id; const g = groups.find(x => x.key === k); if (g) g.items.push(m); else groups.push({ key: k, name: m.groupName ?? m.name, items: [m] }); }
            const remove = (id: string) => { const { [id]: _gone, ...rest } = cart; setCart(rest); };
            return groups.map(g => {
              const first = g.items[0]; const single = !first.groupName;
              const qty = g.items.reduce((a, m) => a + cart[m.id], 0); const sum = g.items.reduce((a, m) => a + m.price * cart[m.id], 0);
              return (
                <div key={g.key} className="card mb-3 !p-3">
                  <div className="flex items-start gap-3">
                    <StoredImage bucket="menu-images" path={first.imagePath} category={first.category} className="h-16 w-16 flex-none rounded-xl" />
                    <div className="min-w-0 flex-1"><b className="block truncate text-[16px]">{g.name}</b>
                      <span className="text-[12.5px] text-[color:var(--muted)]">{single ? `${peso(first.price)} each` : `${qty} item${qty === 1 ? '' : 's'} · ${g.items.length} size${g.items.length === 1 ? '' : 's'}`}</span>
                      {g.items.some(m => !m.available) && <span className="pill p-red ml-2">Sold out</span>}</div>
                    <b className="flex-none font-display text-[16px]">{peso(sum)}</b>
                  </div>
                  <div className="mt-2 divide-y divide-black/5">
                    {g.items.map(m => (
                      <div key={m.id} className="flex items-center gap-2 py-2">
                        <div className="min-w-0 flex-1 leading-tight">
                          {m.sizeLabel ? <span className="inline-block rounded-full bg-[#FFF0D6] px-2.5 py-0.5 text-[13px] font-extrabold">{m.sizeLabel}</span> : <b className="text-[14px]">Qty</b>}
                          <small className="block text-[12px] text-[color:var(--muted)]">{peso(m.price)} each{!m.available && g.items.length > 1 ? ' · sold out' : ''}</small>
                        </div>
                        <Stepper value={cart[m.id]} min={1} onChange={n => setCart({ ...cart, [m.id]: n })} />
                        <b className="w-[74px] flex-none text-right text-[14px]">{peso(m.price * cart[m.id])}</b>
                        <button className="flex-none text-red-600" onClick={() => remove(m.id)} aria-label={`Remove ${m.sizeLabel ?? m.name}`}><Trash2 size={18} /></button>
                      </div>))}
                  </div>
                </div>);
            });
          })()}
          {unavailable.length > 0 && <p className="note-bad rounded-xl bg-red-50 p-3 text-[13px] font-semibold text-red-700">Remove sold-out items to continue.</p>}
          <label className="label">Note to the kitchen (optional)</label><input className="input" maxLength={200} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. less spicy" />
        </>}

        {step === 1 && <>
          <Calendar month={month} onMonth={setMonth} days={days} selected={date} onSelect={setDate} />
          <div className="sect"><h2>Delivery time</h2></div><TimeChips value={time} onChange={setTime} />
          <div className={'mt-4 flex items-start gap-2 rounded-2xl p-3 text-[13px] font-semibold ' + (full ? 'bg-amber-50 text-amber-800' : 'bg-green-50 text-green-800')}>
            <Check size={18} className="mt-0.5 flex-none" />
            <span>{info?.closed ? 'The store is closed on this date. You can still send a request — the store may propose another day.' : full ? 'Fully booked. Your order will be sent as a schedule request for negotiation; it does not reserve a slot.' : slots !== null ? `${slots} of ${info!.capacity} slots available for ${longDate(date)}.` : `Selected: ${longDate(date)}.`}</span>
          </div>
        </>}

        {step === 2 && <>
          <div className="mb-3 grid gap-2 rounded-2xl bg-black/[.05] p-1" style={{ gridTemplateColumns: `repeat(${(canCash ? 1 : 0) + (canGcash ? 1 : 0)}, minmax(0, 1fr))` }} role="tablist" aria-label="Payment method">
            {canCash && <button type="button" role="tab" aria-selected={method !== 'gcash'} onClick={() => setMethod('cod')} className={'flex items-center justify-center gap-2 rounded-xl py-3 text-[14px] font-extrabold ' + (method !== 'gcash' ? 'bg-white shadow ring-2 ring-gold/40' : 'text-[color:var(--muted)]')}><Banknote size={18} /> Cash on Delivery</button>}
            {canGcash && <button type="button" role="tab" aria-selected={method === 'gcash'} onClick={() => setMethod('gcash')} className={'flex items-center justify-center gap-2 rounded-xl py-3 text-[14px] font-extrabold ' + (method === 'gcash' ? 'bg-white shadow ring-2 ring-gold/40' : 'text-[color:var(--muted)]')}><Smartphone size={18} /> GCash</button>}
          </div>
          {method !== 'gcash' && <CashPanel total={total} value={cashFor} onChange={setCashFor} />}
          {method === 'gcash' && <ReceiptPayForm total={total} entry={pay} onChange={setPay} ownerFolder={profile?.id} />}
          <div className="card mt-4 text-[14px]">
            <div className="flex justify-between"><span>Subtotal</span><b>{peso(sub)}</b></div><div className="mt-1 flex justify-between"><span>Delivery fee</span><b>{peso(fee)}</b></div>
            <div className="mt-2 flex justify-between border-t pt-2 text-[17px]"><b>Total</b><b>{peso(total)}</b></div>
            <p className="mt-2 text-[12px] text-[color:var(--muted)]">Delivery {longDate(date)} · {time}. Final prices are confirmed by the server.</p>
          </div>
          {!profileOk && <p className="mt-3 rounded-xl bg-red-50 p-3 text-[13px] font-semibold text-red-700">Complete your name, mobile and address in Profile before ordering.</p>}
        </>}
      </div>

      <div className="absolute inset-x-0 bottom-0 border-t border-black/10 bg-white px-4 pt-3" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 12px)' }}>
        {step < 2 ? <>
          <div className="mb-2 flex justify-between text-[14px]"><span>Subtotal ({lines.reduce((a, m) => a + cart[m.id], 0)} items)</span><b>{peso(sub)}</b></div>
          <button className="btn" disabled={!valid} onClick={() => setStep(step + 1)}>{step === 0 ? 'Proceed to Checkout' : 'Continue to Payment'}</button>
        </> : <button className="btn" disabled={busy || !valid || !profileOk} onClick={place}>{busy && <Loader2 className="animate-spin" size={18} />}{full ? 'Send Schedule Request' : 'Place Order'} · {peso(total)}</button>}
      </div>
    </div>
  );
}
