// Shared building blocks for the refreshed client + admin UI (chef hero card, stars, delivered banner, admin top bar).
import { type ReactNode } from 'react';
import { Bell, Star } from 'lucide-react';
import chef from '../assets/chef.png';
import { useApp } from '../data/store';
import { Logo, StoredImage } from './kit';
import type { Satisfaction } from '../types';

export const SAT: Record<Satisfaction, { emoji: string; label: string }> = { satisfied: { emoji: '😋', label: 'Satisfied' }, love: { emoji: '😍', label: 'Love' }, good: { emoji: '👍', label: 'Good' } };
export const ratingWord = (r: number) => (r >= 4.8 ? 'Excellent!' : r >= 4 ? 'Great!' : r >= 3 ? 'Good' : r >= 2 ? 'Fair' : 'Poor');

export function Stars({ value, size = 16, onChange }: { value: number; size?: number; onChange?: (n: number) => void }) {
  return (
    <span className="inline-flex gap-0.5" role={onChange ? 'radiogroup' : 'img'} aria-label={`${value} of 5 stars`}>
      {[1, 2, 3, 4, 5].map(n => {
        const on = n <= Math.round(value);
        const star = <Star size={size} className={on ? 'fill-[#FFB21A] text-[#F29A0E]' : 'fill-black/5 text-black/20'} strokeWidth={1.8} />;
        return onChange ? <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} className="active:scale-110">{star}</button> : <span key={n}>{star}</span>;
      })}
    </span>
  );
}

/** The chef character: the built-in art, or the picture the owner uploaded in Settings > App graphics. */
export function Chef({ className = '' }: { className?: string }) {
  const { snap } = useApp();
  return snap.settings.chefPath
    ? <StoredImage bucket="menu-images" path={snap.settings.chefPath} className={'!object-contain ' + className} alt="" />
    : <img src={chef} alt="" aria-hidden="true" draggable={false} className={'select-none ' + className} />;
}

/** The chef card: the same banner on the customer Home and the Admin dashboard. Everything sits inside the page padding so edges line up. */
export function ChefHero({ kicker, title, name, sub, badge, imagePath, action }: { kicker: string; title?: string; name: string; sub: string; badge?: ReactNode; imagePath?: string | null; action?: ReactNode; }) {
  return (
    <section className="relative overflow-hidden rounded-[26px]" style={{ background: 'linear-gradient(115deg,#713914 0%,#9A531D 38%,#E85A0C 100%)', boxShadow: '0 12px 26px rgba(120,45,5,.32)' }}>
      {imagePath && <StoredImage bucket="menu-images" path={imagePath} className="absolute inset-y-0 right-0 h-full w-[62%] opacity-90" alt="" />}
      <div className="absolute inset-0" style={{ background: imagePath ? 'linear-gradient(100deg,#713914 0%,rgba(113,57,20,.92) 38%,rgba(154,83,29,.35) 75%,rgba(232,90,12,.15) 100%)' : 'radial-gradient(90% 120% at 100% 0%,rgba(255,194,122,.48),transparent 60%)' }} />
      <div className="relative flex items-end gap-1 pl-2 pr-4">
        <Chef className="-mb-px h-[158px] w-[130px] flex-none object-contain object-bottom" />
        <div className="min-w-0 flex-1 self-center py-4 text-white">
          {badge && <div className="mb-1.5">{badge}</div>}
          <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#FFC27A]">{kicker}</p>
          {title && <div className="font-display text-[19px] font-bold leading-tight">{title}</div>}
          <div className="break-words font-display text-[25px] font-black italic leading-[1.05] text-white" style={{ textShadow: '0 2px 6px rgba(0,0,0,.35)' }}>{name}</div>
          <p className="mt-1 text-[12px] font-medium leading-tight text-white/85">{sub}</p>
          {action && <div className="mt-2.5">{action}</div>}
        </div>
      </div>
    </section>
  );
}

export function TopRated({ rating, count }: { rating: number; count: number }) {
  if (!count) return null;
  return <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-extrabold text-ink shadow"><Star size={12} className="fill-[#FFB21A] text-[#F29A0E]" />{rating.toFixed(1)} <span className="font-semibold text-[color:var(--muted)]">Top Rated</span></span>;
}

export function NotifyBell({ count, onClick }: { count: number; onClick: () => void }) {
  return <button className="iconbtn" aria-label={count ? `${count} notifications` : 'Notifications'} onClick={onClick}><Bell size={18} />{count > 0 && <i className="badge not-italic">{count > 99 ? '99+' : count}</i>}</button>;
}

/** Gradient square icon tile (replaces the cropped mockup PNGs with crisp vector icons). */
export function IconTile({ children, tone = 'orange', size = 40 }: { children: ReactNode; tone?: 'orange' | 'green' | 'blue' | 'purple' | 'dark' | 'amber'; size?: number }) {
  const bg = { orange: 'linear-gradient(145deg,#FF9A3C,#F0560E)', green: 'linear-gradient(145deg,#3ECF72,#1E9B4D)', blue: 'linear-gradient(145deg,#4DA3FF,#2A6FDB)', purple: 'linear-gradient(145deg,#A878FF,#7A45E0)', dark: 'linear-gradient(145deg,#8B4A1A,#4B260F)', amber: 'linear-gradient(145deg,#FFD27A,#F29A0E)' }[tone];
  return <span className="grid flex-none place-items-center rounded-[14px] text-white shadow-md" style={{ width: size, height: size, background: bg }}>{children}</span>;
}

/** Admin header: logo + name + Admin Panel pill, notification bell and ADMIN dropdown. Logo is unchanged. */
export function AdminBar({ onBell, bell }: { onBell: () => void; bell: number; onSettings?: () => void }) {
  return (
    <header className="topbar !z-[8]">
      <Logo size={40} />
      <div className="min-w-0 flex-1 leading-tight"><h1 className="plain !flex-none !text-[19px]">EatMate Bollima</h1><span className="mt-0.5 inline-block rounded-full bg-gradient-to-r from-[#FF8A2A] to-[#F0560E] px-2.5 py-px text-[10px] font-extrabold uppercase tracking-wider text-white">Admin Panel</span></div>
      <NotifyBell count={bell} onClick={onBell} />
    </header>
  );
}

/** Our own illustration: golden fried chicken, tomatoes and lettuce with a little steam (right side of the Delivered banner). */
function FoodArt() {
  return (
    <svg viewBox="0 0 170 170" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id="dc-ch" cx="35%" cy="30%" r="80%"><stop offset="0" stopColor="#FFC46B" /><stop offset=".55" stopColor="#E08A1E" /><stop offset="1" stopColor="#A9540C" /></radialGradient>
        <radialGradient id="dc-tm" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#FF6A55" /><stop offset="1" stopColor="#C4160F" /></radialGradient>
        <linearGradient id="dc-lf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#7BD34E" /><stop offset="1" stopColor="#2E8B2E" /></linearGradient>
      </defs>
      {/* steam */}
      <g fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="4" strokeLinecap="round"><path d="M70 40 q-9 -12 0 -22 q9 -10 0 -20" /><path d="M100 46 q-9 -12 0 -22 q9 -10 0 -20" /><path d="M128 52 q-8 -10 0 -19" /></g>
      {/* lettuce */}
      <path d="M20 150 q-8 -34 22 -48 q10 22 40 24 q-10 24 -62 24z" fill="url(#dc-lf)" /><path d="M60 160 q10 -36 50 -42 q18 18 12 44z" fill="#4DB33D" /><path d="M32 140 q22 -14 44 -6" stroke="#B6EE8F" strokeWidth="2.5" fill="none" strokeLinecap="round" />
      {/* chicken pieces */}
      <g>
        <path d="M58 118 C40 96 66 62 100 66 C134 70 150 100 126 124 C104 144 74 136 58 118z" fill="url(#dc-ch)" stroke="#8A4308" strokeWidth="2" />
        <path d="M92 86 C110 80 128 92 124 110 C118 124 96 128 86 118" fill="none" stroke="#FFD58A" strokeWidth="3" strokeLinecap="round" opacity=".7" />
        <g fill="#8A4308" opacity=".6"><circle cx="78" cy="96" r="2.4" /><circle cx="96" cy="104" r="2.2" /><circle cx="112" cy="94" r="2.4" /><circle cx="86" cy="116" r="2" /><circle cx="118" cy="114" r="2.2" /><circle cx="100" cy="82" r="2" /></g>
        <path d="M120 70 C138 52 156 58 158 74 C160 86 148 90 138 86" fill="url(#dc-ch)" stroke="#8A4308" strokeWidth="2" />
        <circle cx="152" cy="68" r="7" fill="#FFF3DC" stroke="#8A4308" strokeWidth="2" /><circle cx="160" cy="76" r="6" fill="#FFF3DC" stroke="#8A4308" strokeWidth="2" />
      </g>
      {/* tomatoes */}
      <g><circle cx="46" cy="146" r="14" fill="url(#dc-tm)" stroke="#8E0E08" strokeWidth="2" /><path d="M38 134 l8 5 l8 -5 l-4 8 l-8 0z" fill="#2E8B2E" /><ellipse cx="40" cy="142" rx="4" ry="2.5" fill="#fff" opacity=".55" />
        <circle cx="86" cy="152" r="11" fill="url(#dc-tm)" stroke="#8E0E08" strokeWidth="2" /><path d="M80 143 l6 4 l6 -4 l-3 6 l-6 0z" fill="#2E8B2E" /></g>
    </svg>
  );
}

/** "Delivered" banner (customer + admin): chef left, big check + red ribbon + stars centre, our food art right. */
export function DeliveredBanner({ rating, showStars = false }: { rating?: number; showStars?: boolean }) {
  const { snap } = useApp();
  // owner-made artwork from Settings replaces the built-in card
  if (snap.settings.deliveredBannerPath) return (
    <div className="overflow-hidden rounded-[24px]">
      <StoredImage bucket="menu-images" path={snap.settings.deliveredBannerPath} className="block h-auto w-full" alt="Delivered" />
    </div>
  );
  return (
    <div className="relative h-[206px] overflow-hidden rounded-[24px]" style={{ background: 'radial-gradient(120% 100% at 50% 20%,#A45B22 0%,#713914 55%,#4B260F 100%)', boxShadow: '0 10px 24px rgba(60,25,5,.35)', border: '1px solid rgba(255,190,110,.35)' }}>
      {/* sparkles */}
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 360 206" preserveAspectRatio="none" aria-hidden="true"><g fill="#FFC857"><path d="M262 40 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3z" /><path d="M120 28 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2z" /><path d="M318 96 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2z" /></g><g fill="#FFC857" opacity=".7"><circle cx="206" cy="22" r="2" /><circle cx="296" cy="30" r="1.6" /><circle cx="150" cy="60" r="1.6" /></g></svg>
      <Chef className="absolute left-0 top-2 h-[124px] w-auto object-contain object-top" />
      <div className="absolute -right-3 top-[8px] h-[112px] w-[112px]"><FoodArt /></div>
      {/* check */}
      <span className="pop absolute left-1/2 top-2.5 grid h-[62px] w-[62px] -translate-x-1/2 place-items-center rounded-full text-[36px] font-black leading-none text-white" style={{ background: 'radial-gradient(circle at 35% 28%,#6BE88F,#16A34A 70%)', boxShadow: '0 0 0 4px #fff, 0 0 0 7px rgba(255,200,110,.55), 0 8px 18px rgba(0,0,0,.45)' }}>✓</span>
      {/* ribbon */}
      <div className="absolute inset-x-2 top-[84px] h-[56px]">
        <svg viewBox="0 0 344 56" className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="dc-rb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#F2392D" /><stop offset="1" stopColor="#B30F09" /></linearGradient></defs>
          <path d="M0 10 L26 10 L26 52 L0 52 L12 31z" fill="#8A0B07" /><path d="M344 10 L318 10 L318 52 L344 52 L332 31z" fill="#8A0B07" />
          <path d="M18 4 Q172 -6 326 4 L326 46 Q172 36 18 46z" fill="url(#dc-rb)" stroke="#FFE3B0" strokeWidth="1.6" />
        </svg>
        <div className="relative grid h-full place-items-center pb-1 font-display text-[31px] font-black italic leading-none text-white" style={{ textShadow: '0 2px 0 #7a0a06, 0 3px 6px rgba(0,0,0,.45)' }}>Delivered</div>
      </div>
      {showStars && <div className="absolute inset-x-0 top-[146px] flex justify-center"><Stars value={rating ?? 0} size={22} /></div>}
      <p className={'absolute inset-x-0 text-center text-[12.5px] font-semibold text-white/90 ' + (showStars ? 'bottom-2' : 'bottom-4')} style={{ textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>Enjoy your meal! Thank you for ordering.</p>
    </div>
  );
}

import type { Nav } from '../admin/AdminApp';
/** AdminBar wired to the app state: bell shows pending orders + unread messages. */
export function AdminHeader({ nav }: { nav: Nav }) {
  const { snap, totalUnread } = useApp();
  const pending = snap.orders.filter(o => o.status === 'pending').length;
  return <AdminBar bell={pending + totalUnread} onBell={() => (totalUnread ? nav.go({ tab: 'more', more: 'messages', orderId: null }) : nav.go({ tab: 'orders', more: null, orderId: null }))} onSettings={() => nav.go({ tab: 'more', more: 'settings', orderId: null })} />;
}
