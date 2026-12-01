import { useMemo, useRef, useState } from 'react';
import { Check, LayoutGrid, Minus, Plus, Search, Star, ShoppingBag, ShoppingCart, Users, UtensilsCrossed, X } from 'lucide-react';
import { useApp } from '../data/store';
import { EMOJI, peso } from '../lib/format';
import { bundleRegular } from '../lib/bundles';
import { Logo, Sheet, Stepper, StoredImage, TopBar } from '../ui/kit';
import { StatusStage } from '../ui/Anim';
import { useBackClose } from '../lib/backStack';
import { Chef, NotifyBell } from '../ui/blocks';
import type { MenuItem, Order } from '../types';

export type Cart = Record<string, number>;
const ACTIVE = ['pending', 'ongoing', 'preparing', 'packing', 'delivery'];

/** One menu card: a single dish, a dish with sizes (tap a size), or a package/promo. */
function DishCard({ items, menu, rating, inCart, onAdd, onView }: { items: MenuItem[]; menu: MenuItem[]; rating: { avg: number; n: number } | null; inCart: number; onAdd: (items: MenuItem[]) => void; onView: (m: MenuItem) => void }) {
  const sized = items.length > 1 || !!items[0].groupName;
  const [selId, setSelId] = useState(() => (items.find(i => i.available) ?? items[0]).id);
  const m = items.find(i => i.id === selId) ?? items[0];
  const title = sized ? m.groupName! : m.name; const regular = m.bundle ? bundleRegular(m.bundle, menu) : 0; const saves = Math.max(0, regular - m.price);
  const anyAvail = items.some(i => i.available);
  return (
    <article className={'menu-card-modern relative overflow-hidden rounded-[24px] border bg-white p-3 ' + (anyAvail ? '' : 'opacity-55')}>
      {m.bundle && <span className="absolute left-0 top-3 z-10 rounded-r-full bg-gradient-to-r from-[#E8281E] to-[#B80F0A] px-3 py-0.5 text-[11px] font-black uppercase tracking-wider text-white shadow">Promo</span>}
      <button className="block w-full text-left" onClick={() => onView(m)}><b className="block break-words font-display text-[21px] font-black leading-tight">{title}</b></button>
      <div className="mt-2 flex items-start gap-3">
        <button className="menu-card-image flex-none self-start" onClick={() => onView(m)} aria-label={`View ${title}`}><StoredImage bucket="menu-images" path={m.imagePath} category={m.category} className="h-[112px] w-[112px] rounded-[18px]" alt={title} /></button>
        <div className="min-w-0 flex-1">
          <p className="line-clamp-3 text-[13px] leading-snug text-ink/75">{m.description}</p>
          {sized && <div className="mt-1.5 flex flex-wrap gap-1.5">{items.map(i => <button key={i.id} disabled={!i.available} onClick={() => setSelId(i.id)} className={'rounded-full border px-2.5 py-1 text-[12px] font-extrabold ' + (i.id === m.id ? 'border-gold bg-gold text-white' : 'border-[#F1DFC6] bg-[#FFF8EE] text-ink') + (i.available ? '' : ' line-through opacity-50')}>{i.sizeLabel}</button>)}</div>}
          {sized && m.portion && <p className="mt-1 flex items-center gap-1 text-[12px] font-semibold text-gold-dark"><Users size={13} />{m.portion}</p>}
          {m.bundle && <p className="mt-1 line-clamp-3 text-[12px] leading-snug text-ink/70">Includes: {m.bundle.map(p => `${p.qty > 1 ? p.qty + '× ' : ''}${menu.find(x => x.id === p.id)?.name ?? 'item'}`).join(' + ')}</p>}
          {!m.bundle && <span className="mt-1.5 inline-flex w-fit items-center gap-1 rounded-full bg-[#FFF0D6] px-2.5 py-1 text-[12.5px] font-extrabold"><Star size={14} className="fill-[#F29A0E] text-[#F29A0E]" />{rating ? <>{rating.avg.toFixed(1)} <span className="font-medium text-ink/70">({rating.n} review{rating.n > 1 ? 's' : ''})</span></> : <span className="font-semibold text-ink/60">New</span>}</span>}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#F1DFC6] pt-2">
        <span><b className="block font-display text-[22px] font-black leading-none">{peso(m.price)}</b>{saves > 0 && <small className="text-[11px] font-bold text-green-700">Save {peso(saves)} <s className="font-medium text-ink/45">{peso(regular)}</s></small>}</span>
        <button disabled={!m.available} className="inline-flex items-center gap-1.5 rounded-2xl px-3.5 py-2 text-[15px] font-extrabold text-white shadow-lg active:scale-95 disabled:!bg-black/15 disabled:shadow-none" style={{ background: 'linear-gradient(180deg,#FF8A2A,#F0560E)' }} onClick={() => onAdd(items)}>{m.available ? <><ShoppingCart size={16} strokeWidth={2.6} /> Add{inCart > 0 && <span className="ml-0.5 rounded-full bg-white/25 px-1.5 text-[11px]">{inCart}</span>}</> : 'Sold out'}</button>
      </div>
    </article>
  );
}


/** Add-to-cart popup: pick a size, set quantity, and tick other sizes of the same dish to add several at once. */
function AddSheet({ items, cart, setCart, rating, onClose, onBuy }: { items: MenuItem[]; cart: Cart; setCart: (c: Cart) => void; rating: { avg: number; n: number } | null; onClose: () => void; onBuy: () => void }) {
  useBackClose(true, onClose);
  const sized = items.length > 1 || !!items[0].groupName;
  const first = items.find(i => i.available) ?? items[0];
  const [sel, setSel] = useState(first.id);
  const [qtys, setQtys] = useState<Record<string, number>>({ [first.id]: 1 });
  const cur = items.find(i => i.id === sel) ?? first;
  const title = sized ? cur.groupName ?? cur.name : cur.name;
  const set = (id: string, n: number) => setQtys(q => ({ ...q, [id]: Math.max(0, Math.min(50, n)) }));
  const pickSize = (id: string) => { setSel(id); if (!(qtys[id] > 0)) set(id, 1); };
  const count = items.reduce((a, i) => a + (qtys[i.id] || 0), 0);
  const total = items.reduce((a, i) => a + i.price * (qtys[i.id] || 0), 0);
  const canAdd = items.some(i => i.available && (qtys[i.id] || 0) > 0);
  const addToCart = (buy = false) => {
    const next = { ...cart };
    for (const i of items) { const n = qtys[i.id] || 0; if (n > 0 && i.available) next[i.id] = Math.min(50, (next[i.id] || 0) + n); }
    setCart(next); onClose(); if (buy) onBuy();
  };
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet !p-4" onClick={e => e.stopPropagation()} role="dialog" aria-label={`Add ${title}`}>
        <div className="flex gap-3">
          <StoredImage bucket="menu-images" path={cur.imagePath} category={cur.category} className="h-[110px] w-[110px] flex-none rounded-[18px]" alt={title} />
          <div className="min-w-0 flex-1">
            <b className="block font-display text-[24px] font-black leading-tight">{title}</b>
            <span className="text-[15px] text-ink/60">{cur.category}</span>
            <span className="mt-1 flex w-fit items-center gap-1 rounded-full bg-[#FFF0D6] px-2.5 py-1 text-[12.5px] font-extrabold"><Star size={14} className="fill-[#F29A0E] text-[#F29A0E]" />{rating ? `${rating.avg.toFixed(1)} (${rating.n})` : 'New'}</span>
            <b className="mt-1 block font-display text-[26px] font-black leading-none">{peso(cur.price)}</b>
          </div>
          <button onClick={onClose} aria-label="Close" className="h-9 w-9 flex-none self-start rounded-full text-white shadow" style={{ background: 'linear-gradient(180deg,#FF8A2A,#F0560E)' }}><X size={20} className="mx-auto" /></button>
        </div>

        {sized && <>
          <p className="mt-4 flex items-center gap-2 text-[14px] font-bold"><UtensilsCrossed size={16} className="text-[#F0560E]" />Select Size / Pcs</p>
          <div className="mt-3 grid grid-cols-2 gap-x-2.5 gap-y-3 min-[400px]:grid-cols-4">
            {items.map(i => (
              <button key={i.id} disabled={!i.available} onClick={() => pickSize(i.id)} className={'relative rounded-2xl border px-2 py-2 text-center leading-tight disabled:opacity-40 ' + (i.id === sel ? 'border-transparent text-white shadow-md' : 'border-[#F1DFC6] bg-[#FFF8EE] text-ink')} style={i.id === sel ? { background: 'linear-gradient(180deg,#FF8A2A,#F0560E)' } : undefined}>
                {(qtys[i.id] || 0) > 0 && <span className="absolute -right-1.5 -top-2 grid h-6 min-w-6 place-items-center rounded-full border-2 border-white bg-[#D91E18] px-1 text-[12px] font-extrabold leading-none text-white shadow">{qtys[i.id]}</span>}
                <b className="block text-[14px]">{i.sizeLabel ?? i.name}</b><span className="text-[13px] font-semibold">{peso(i.price)}</span>
              </button>))}
          </div>
        </>}

        {!(sized && items.length > 1) && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl bg-[#FFF1DC] px-3 py-2">
            <b className="min-w-0 flex-1 text-[14px]">Quantity</b>
            <Stepper value={qtys[sel] || 0} min={0} onChange={n => set(sel, n)} />
            <b className="w-[78px] flex-none text-right font-display text-[16px]">{peso(cur.price * (qtys[sel] || 0))}</b>
          </div>)}

        {sized && items.length > 1 && <>
          <p className="mt-4 flex items-center gap-2 text-[14px] font-bold"><span className="grid h-5 w-5 place-items-center rounded-full bg-[#F0560E] text-white"><Check size={13} /></span>Add More Items <span className="font-medium text-ink/60">(Multiple Select)</span></p>
          <div className="mt-2 flex flex-col gap-1.5">
            {items.map(i => { const n = qtys[i.id] || 0; const on = n > 0; return (
              <div key={i.id} className={'flex items-center gap-2 rounded-xl p-2 ' + (on ? 'bg-[#FFE6CC]' : 'bg-white')}>
                <button disabled={!i.available} aria-label={on ? 'Remove' : 'Select'} onClick={() => on ? set(i.id, 0) : set(i.id, 1)} className={'grid h-6 w-6 flex-none place-items-center rounded-md border-2 disabled:opacity-40 ' + (on ? 'border-[#F0560E] bg-[#F0560E] text-white' : 'border-black/30 bg-white')}>{on && <Check size={14} strokeWidth={3} />}</button>
                <StoredImage bucket="menu-images" path={i.imagePath} category={i.category} className="h-10 w-10 flex-none rounded-lg" alt="" />
                <div className="min-w-0 flex-1 leading-tight"><b className="block text-[14px]">{i.sizeLabel ?? i.name}</b><small className="text-[11.5px] text-ink/60">{peso(i.price)} each{!i.available ? ' · sold out' : ''}</small></div>
                <div className="flex flex-none items-center gap-1">
                  <button disabled={n <= 0} onClick={() => set(i.id, n - 1)} aria-label="Less" className="grid h-7 w-7 place-items-center rounded-full bg-[#F0560E]/20 text-[#F0560E] disabled:opacity-40"><Minus size={14} /></button>
                  <b className="w-5 text-center text-[14px]">{n}</b>
                  <button disabled={!i.available || n >= 50} onClick={() => set(i.id, n + 1)} aria-label="More" className="grid h-7 w-7 place-items-center rounded-full bg-[#F0560E] text-white disabled:opacity-40"><Plus size={14} /></button>
                </div>
                <b className="w-[62px] flex-none text-right font-display text-[13px]">{peso(i.price * n)}</b>
              </div>); })}
          </div>
        </>}

        <div className="mt-4 rounded-2xl bg-[#FFE6C2] px-3 py-2 leading-tight"><div className="flex items-baseline justify-between"><b className="text-[14px]">Total Amount <small className="font-medium text-ink/60">({count} item{count === 1 ? '' : 's'})</small></b><b className="font-display text-[24px] text-[#D91E18]">{peso(total)}</b></div></div>
        <div className="mt-3 flex gap-2.5">
          <button disabled={!canAdd} onClick={() => addToCart(false)} aria-label="Add to Cart" className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border-2 border-[#F0560E] bg-white px-3 py-3 text-[15px] font-extrabold text-[#F0560E] active:scale-95 disabled:opacity-40"><ShoppingCart size={19} strokeWidth={2.6} />Add to Cart<span className="ml-0.5 grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[12px] font-extrabold bg-[#F0560E] text-white">{count}</span></button>
          <button disabled={!canAdd} onClick={() => addToCart(true)} className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl px-3 py-3 text-[15px] font-extrabold text-white shadow-lg active:scale-95 disabled:opacity-40" style={{ background: 'linear-gradient(180deg,#FF8A2A,#F0560E)' }}><ShoppingBag size={19} strokeWidth={2.6} />Buy Now<span className="ml-0.5 grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[12px] font-extrabold bg-white text-[#D91E18]">{count}</span></button>
        </div>
      </div>
    </div>
  );
}

export function Home({ cart, setCart, openCart, openOrder, openChat }: { cart: Cart; setCart: (c: Cart) => void; openCart: () => void; openOrder: (o: Order) => void; openChat: () => void }) {
  const { snap, profile, unread } = useApp();
  const ratingOf = (ids: string[]) => { const rs = snap.feedback.filter(f => f.itemIds?.some(i => ids.includes(i))); return rs.length ? { avg: rs.reduce((a, f) => a + f.rating, 0) / rs.length, n: rs.length } : null; };
  const avg = snap.feedback.length ? snap.feedback.reduce((a, f) => a + f.rating, 0) / snap.feedback.length : 0;
  const menuTop = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState(''); const [cat, setCat] = useState('All'); const [view, setView] = useState<MenuItem | null>(null); const [adding, setAdding] = useState<MenuItem[] | null>(null);
  const cats = useMemo(() => ['All', ...Array.from(new Set(snap.menu.map(m => m.category)))], [snap.menu]);
  const list = snap.menu.filter(m => (cat === 'All' || m.category === cat) && m.name.toLowerCase().includes(q.toLowerCase()));
  const qty = Object.values(cart).reduce((a, b) => a + b, 0);
  const total = snap.menu.reduce((a, m) => a + m.price * (cart[m.id] || 0), 0);
  const live = snap.orders.find(o => ACTIVE.includes(o.status));
  const firstName = (profile?.fullName.split(' ')[0] || 'Friend').replace(/^./, c => c.toUpperCase());
  const goMenu = () => menuTop.current?.scrollIntoView({ behavior: 'smooth' });
  // sizes (Small/Medium/Large) of one dish become ONE card; packages stay single cards
  const cards = useMemo(() => { const seen = new Set<string>(); const out: MenuItem[][] = []; for (const m of list) { if (m.groupName) { if (seen.has(m.groupName)) continue; seen.add(m.groupName); out.push(list.filter(x => x.groupName === m.groupName).sort((x, y) => x.price - y.price)); } else out.push([m]); } return out; }, [list]);
  const add = (m: MenuItem, n = 1) => setCart({ ...cart, [m.id]: Math.min(50, (cart[m.id] || 0) + n) });

  return (
    <>
      <TopBar title="EatMate Bollima" left={<Logo size={36} />} right={<NotifyBell count={profile ? unread(profile.id) : 0} onClick={openChat} />} />
      <div className="scroll">
        {snap.settings.bannerPath ? (
          <div className="relative min-h-[120px] overflow-hidden rounded-[22px] bg-[#FFE7C9]" style={{ border: '1px solid #F7DFA6', boxShadow: '0 6px 16px rgba(190,120,20,.18)' }}>
            <StoredImage bucket="menu-images" path={snap.settings.bannerPath} className="block h-auto w-full" alt="EatMate banner" />
            <button onClick={goMenu} className="absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-[16px] font-extrabold italic text-white active:scale-[.97]" style={{ background: 'linear-gradient(180deg,#F2362B,#B80F0A)', border: '2.5px solid #fff', boxShadow: '0 0 0 5px rgba(255,255,255,.55), 0 0 22px 6px rgba(255,255,255,.65), 0 10px 20px rgba(90,8,4,.55)', textShadow: '0 1px 2px rgba(0,0,0,.4)' }}>
              <ShoppingCart size={22} strokeWidth={2.6} /> Order Now!
            </button>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-[28px] p-5 text-white" style={{ background: 'linear-gradient(135deg,#FF9A3C,#F0560E)', boxShadow: '0 12px 28px rgba(240,86,14,.35)', minHeight: 170 }}>
            <div className="relative">
              <h2 className="max-w-[230px] font-display text-[25px] font-bold leading-tight">{snap.settings.bannerTitle}</h2>
              <p className="mt-1 max-w-[230px] text-[12.5px] font-semibold text-white/90">{snap.settings.bannerSubtitle}</p>
              <button className="btn-white btn-sm mt-3" onClick={goMenu}>Order Now →</button>
            </div>
            <span className="absolute -bottom-3 -right-2 text-[96px] drop-shadow-xl">🍔</span><span className="absolute right-[88px] top-3 text-[38px]">🍗</span>
          </div>
        )}

        <div className="client-welcome relative mt-4 flex items-center overflow-visible rounded-[22px] py-3 pl-1 pr-4" style={{ background: 'linear-gradient(100deg,#FFF3CF 0%,#FFE9B8 55%,#FFF4DA 100%)', border: '1px solid #F7DFA6', boxShadow: '0 6px 16px rgba(190,120,20,.14)' }}>
          <Chef className="-my-4 h-auto w-[142px] flex-none" />
          <div className="relative min-w-0 flex-1 pl-1 text-center">
            <div className="font-display text-[22px] font-bold leading-none text-ink">Welcome back,</div>
            <div className="relative mx-auto mt-0.5 inline-block font-display text-[40px] font-black italic leading-none text-[#D91E18]" style={{ textShadow: '0 2px 0 rgba(255,255,255,.7)' }}>
              {firstName}!
              <svg viewBox="0 0 120 8" className="absolute -bottom-1 left-1 h-2 w-[92%]" preserveAspectRatio="none"><path d="M2 5 Q30 1 60 4 T118 3" fill="none" stroke="#F5B71B" strokeWidth="3" strokeLinecap="round" /></svg>
            </div>
            <p className="mt-2 text-[12px] font-medium italic leading-tight text-ink/80">Craving something delicious today?</p>
          </div>
          <svg viewBox="0 0 24 24" className="absolute bottom-2 right-3 h-6 w-6" fill="none" stroke="#D91E18" strokeWidth="2.2" strokeLinejoin="round"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.600-7 10-7 10z" /></svg>
        </div>

        {live && <button className="mt-4 block w-full text-left" onClick={() => openOrder(live)}><div className="mb-1 text-[11px] font-bold uppercase tracking-widest text-gold-dark">Your order · tap to track</div><StatusStage status={live.status} compact /></button>}

        <div className="client-menu-search relative mt-4"><Search size={17} className="absolute inset-y-0 left-3.5 my-auto text-black/40" /><input className="input !pl-10" placeholder="Search menu…" value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="client-menu-heading mt-5 flex items-center gap-3.5" ref={menuTop}>
          <span className="grid h-[78px] w-[78px] flex-none place-items-center rounded-full shadow-xl" style={{ background: 'radial-gradient(circle at 30% 25%,#FF9A3C,#F0560E 75%)' }}>
            <svg viewBox="0 0 48 48" className="h-[46px] w-[46px]" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="24" cy="24" r="10" fill="rgba(255,255,255,.18)" /><circle cx="24" cy="24" r="6" /><path d="M8 8v9a3 3 0 0 0 3 3v20M14 8v12M11 8v12" /><path d="M40 8c-4 2-6 7-6 12 0 3 2 4 4 4h2v16" /></svg>
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between"><small className="text-[12px] font-extrabold uppercase tracking-[.1em] text-gold">Made with love</small>
              <svg viewBox="0 0 40 30" className="h-7 w-9 flex-none" aria-hidden="true"><path d="M12 26s-9-5.5-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.500-9 12-9 12z" fill="#FF8A2A" /><path d="M27 22s-6.500-4-6.500-8.500a3.600 3.600 0 0 1 6.500-2.200 3.600 3.600 0 0 1 6.500 2.200C33.500 18 27 22 27 22z" fill="#F0560E" opacity=".85" /></svg></div>
            <h2 className="font-display text-[34px] font-black leading-[1.05] text-ink">Popular Menu</h2>
            <svg viewBox="0 0 220 10" className="-mt-0.5 h-2.5 w-[88%]" preserveAspectRatio="none" aria-hidden="true"><path d="M2 7 Q55 1 110 5 T218 3" fill="none" stroke="#F0560E" strokeWidth="3.4" strokeLinecap="round" /></svg>
          </div>
        </div>
        <div className="client-category-strip -mx-4 mt-4 flex gap-2.5 overflow-x-auto px-4 pb-1.5">
          {cats.map(c => (
            <button key={c} onClick={() => setCat(c)} className={'flex flex-none items-center gap-2 rounded-full border px-4 py-2.5 text-[15px] font-extrabold shadow-md transition active:scale-95 ' + (cat === c ? 'border-transparent text-white' : 'border-[#F1DFC6] bg-white text-ink')} style={cat === c ? { background: 'linear-gradient(180deg,#FF8A2A,#F0560E)' } : undefined}>
              {c === 'All' ? <LayoutGrid size={19} strokeWidth={2.6} /> : <span className="text-[21px] leading-none">{EMOJI[c] ?? '🍴'}</span>}{c}
            </button>))}
        </div>

        {!list.length && <p className="py-10 text-center text-[14px] font-semibold text-[color:var(--muted)]">{snap.menu.length ? 'No dishes match your search.' : 'No dishes available yet — please check back soon.'}</p>}
        <div className="client-menu-list mt-3 flex flex-col gap-3.5">
          {cards.map(items => <DishCard key={items[0].groupName ?? items[0].id} items={items} menu={snap.menu} rating={ratingOf(items.map(i => i.id))} inCart={items.reduce((a, i) => a + (cart[i.id] || 0), 0)} onAdd={setAdding} onView={setView} />)}
        </div>
      </div>

      {qty > 0 && <button className="absolute inset-x-4 bottom-[92px] z-10 flex items-center gap-3 rounded-full bg-[#4B260F] px-5 py-3 text-[#FFC27A] shadow-2xl ring-1 ring-[#E9A15D]/50" style={{ marginBottom: 'env(safe-area-inset-bottom)' }} onClick={openCart}>
        <ShoppingBag size={20} /><b>View cart</b><span className="grid h-6 min-w-6 place-items-center rounded-full bg-gold px-1 text-[12px] font-extrabold text-ink">{qty}</span><b className="ml-auto">{peso(total)}</b></button>}

      {adding && <AddSheet key={adding[0].id} items={adding} cart={cart} setCart={setCart} rating={ratingOf(adding.map(i => i.id))} onClose={() => setAdding(null)} onBuy={openCart} />}

      {view && (
        <Sheet title={view.name} onClose={() => setView(null)}>
          <StoredImage bucket="menu-images" path={view.imagePath} category={view.category} className="h-52 w-full rounded-2xl" alt={view.name} />
          <div className="mt-3 flex items-center justify-between"><b className="text-[22px]">{peso(view.price)}</b>{!view.available && <span className="pill p-red">Sold out</span>}</div>
          <p className="mt-2 text-[14px] leading-relaxed text-black/70">{view.description || 'Freshly prepared for you.'}</p>
          <div className="mt-5 flex items-center gap-4"><Stepper value={cart[view.id] || 1} min={1} onChange={n => setCart({ ...cart, [view.id]: n })} /><button className="btn" disabled={!view.available} onClick={() => { if (!cart[view.id]) add(view); setView(null); }}>Add to Cart</button></div>
        </Sheet>
      )}
    </>
  );
}
