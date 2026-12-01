import type { OrderStatus } from '../types';

/** Animated cooking pan with live fire — shown while an order is PREPARING. */
export function FireAnim({ size = 210 }: { size?: number }) {
  const sparks = [[-46, 0], [-20, .5], [8, .2], [34, .9], [58, .35], [-6, 1.2]];
  return (
    <svg width={size} height={size * .86} viewBox="0 0 240 206" role="img" aria-label="Cooking in progress">
      <defs>
        <linearGradient id="fo" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#ff3d00" /><stop offset=".55" stopColor="#ff7a00" /><stop offset="1" stopColor="#ffb52e" /></linearGradient>
        <linearGradient id="fm" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="#ff8a00" /><stop offset="1" stopColor="#ffd84a" /></linearGradient>
        <radialGradient id="gl" cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#ff8a1a" stopOpacity=".75" /><stop offset="1" stopColor="#ff8a1a" stopOpacity="0" /></radialGradient>
        <linearGradient id="pn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#74451F" /><stop offset="1" stopColor="#4B260F" /></linearGradient>
      </defs>
      <ellipse className="glow fx" cx="120" cy="150" rx="104" ry="60" fill="url(#gl)" />
      {/* flames behind the pan */}
      <g className="fx"><path className="flame fx" d="M120 14C138 50 172 70 164 120C160 146 80 146 76 120C68 76 104 60 120 14Z" fill="url(#fo)" /></g>
      <path className="flame b fx" d="M64 126C58 100 70 84 78 70C80 92 94 98 92 124Z" fill="url(#fo)" />
      <path className="flame c fx" d="M176 126C182 100 172 86 164 72C160 94 148 100 150 124Z" fill="url(#fo)" />
      <path className="flame b fx" d="M120 48C134 76 154 90 148 122C145 140 95 140 92 122C87 92 112 80 120 48Z" fill="url(#fm)" />
      <path className="flame c fx" d="M120 82C129 98 140 106 136 122C134 132 106 132 104 122C101 106 114 100 120 82Z" fill="#fff4b0" />
      {/* sparks */}
      {sparks.map(([dx, d], i) => <circle key={i} className="spark fx" cx={120 + (dx as number) * .6} cy="96" r="2.6" fill="#ffc94a" style={{ ['--dx' as string]: `${dx}px`, animationDelay: `${d}s` }} />)}
      {/* pan */}
      <g className="pan fx">
        <rect x="186" y="143" width="50" height="10" rx="5" fill="#6A3A16" stroke="#9A693B" transform="rotate(-7 186 148)" />
        <path d="M46 134H194L184 170Q181 182 168 182H72Q59 182 56 170Z" fill="url(#pn)" stroke="#5a5a5a" strokeWidth="1.5" />
        <ellipse cx="120" cy="134" rx="74" ry="10" fill="#60320F" stroke="#B17B45" strokeWidth="1.5" />
        <ellipse cx="120" cy="136" rx="62" ry="6.5" fill="#8A4A1A" />
        {/* tossing food */}
        <circle className="toss fx" cx="92" cy="132" r="9" fill="#b8651f" /><circle className="toss fx" cx="122" cy="132" r="8" fill="#d98a2b" style={{ animationDelay: '-.3s' }} />
        <circle className="toss fx" cx="150" cy="132" r="7" fill="#7aa83a" style={{ animationDelay: '-.6s' }} /><circle className="toss fx" cx="108" cy="132" r="5.5" fill="#ff8a1f" style={{ animationDelay: '-.15s' }} />
      </g>
      {[96, 120, 144].map((x, i) => <path key={x} className="steam fx" d={`M${x} 118c-6-8 6-14 0-22`} stroke="#fff" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" fill="none" style={{ animationDelay: `${i * .7}s` }} />)}
    </svg>
  );
}

export function PackAnim({ size = 200 }: { size?: number }) {
  return (
    <svg width={size} height={size * .85} viewBox="0 0 220 187" role="img" aria-label="Packing your order">
      <ellipse cx="110" cy="166" rx="70" ry="9" fill="#000" opacity=".35" />
      <g className="item fx"><circle cx="86" cy="96" r="13" fill="#d98a2b" /></g>
      <g className="item fx" style={{ animationDelay: '.25s' }}><rect x="108" y="84" width="26" height="26" rx="6" fill="#7aa83a" /></g>
      <g className="item fx" style={{ animationDelay: '.5s' }}><path d="M96 70l10-14 10 14z" fill="#ff8a1f" /></g>
      <path d="M46 100h128l-8 62H54z" fill="#c8923a" stroke="#7a4a14" strokeWidth="2" />
      <path d="M46 100h128l-6 12H52z" fill="#a8741f" />
      <rect x="90" y="124" width="40" height="22" rx="4" fill="#4B260F" /><text x="110" y="140" textAnchor="middle" fontSize="12" fontWeight="800" fill="#ff8a1f" fontFamily="Georgia,serif">EM</text>
      <g className="lid fx"><path d="M38 80h144l-8 20H46z" fill="#e0a94a" stroke="#7a4a14" strokeWidth="2" /><rect x="96" y="80" width="28" height="20" fill="#ff8a1f" opacity=".85" /></g>
    </svg>
  );
}

export function RiderAnim({ size = 230 }: { size?: number }) {
  return (
    <svg width={size} height={size * .66} viewBox="0 0 240 158" role="img" aria-label="On the way to you">
      <g stroke="#ff8a1f" strokeWidth="3" strokeLinecap="round" opacity=".7"><line className="speed" x1="190" y1="60" x2="226" y2="60" /><line className="speed" x1="200" y1="82" x2="234" y2="82" style={{ animationDelay: '.3s' }} /><line className="speed" x1="196" y1="104" x2="228" y2="104" style={{ animationDelay: '.55s' }} /></g>
      <g className="bob fx">
        <rect x="18" y="52" width="50" height="40" rx="6" fill="#ff8a1f" stroke="#9a3d00" strokeWidth="2" /><text x="43" y="79" textAnchor="middle" fontSize="19" fontWeight="800" fill="#2b1408" fontFamily="Georgia,serif">EM</text>
        <path d="M62 112L92 90H146L172 112" stroke="#ffc15a" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <rect x="70" y="84" width="48" height="9" rx="4" fill="#222" />
        <path d="M156 92L164 62H182" stroke="#ddd" strokeWidth="5" strokeLinecap="round" fill="none" />
        <path d="M104 84L112 52" stroke="#222" strokeWidth="13" strokeLinecap="round" /><path d="M114 58L160 66" stroke="#222" strokeWidth="7" strokeLinecap="round" />
        <path d="M108 86L134 100L132 118" stroke="#222" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="116" cy="38" r="12" fill="#f1c9a0" /><path d="M103 38a13 13 0 0 1 26 0z" fill="#ff8a1f" stroke="#9a3d00" strokeWidth="1.5" /><rect x="121" y="36" width="12" height="4" rx="2" fill="#4B260F" />
      </g>
      {[62, 172].map(cx => <g key={cx} className="wheel fx"><circle cx={cx} cy="126" r="21" fill="#4B260F" stroke="#9A693B" strokeWidth="3" /><circle cx={cx} cy="126" r="9" fill="#ff8a1f" /><path d={`M${cx} 106v40M${cx - 20} 126h40`} stroke="#B17B45" strokeWidth="2" /></g>)}
      <g clipPath="url(#rc)"><rect x="0" y="150" width="240" height="4" fill="#5B3216" /><g className="road">{Array.from({ length: 9 }).map((_, i) => <rect key={i} x={i * 48} y="150" width="24" height="4" fill="#ff8a1f" />)}</g></g>
      <clipPath id="rc"><rect x="0" y="146" width="240" height="12" /></clipPath>
    </svg>
  );
}

export function PendingAnim({ size = 150 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Waiting for the store"><circle className="ringfx fx" cx="60" cy="60" r="34" fill="none" stroke="#ff8a1f" strokeWidth="3" /><circle cx="60" cy="60" r="38" fill="#6B3514" stroke="#ff8a1f" strokeWidth="4" /><g stroke="#ff8a1f" strokeWidth="4" strokeLinecap="round"><line x1="60" y1="60" x2="60" y2="38" /><line className="hand" x1="60" y1="60" x2="78" y2="68" style={{ transformOrigin: '60px 60px' }} /></g><circle cx="60" cy="60" r="4" fill="#ff8a1f" /></svg>);
}
export function ChefAnim({ size = 150 }: { size?: number }) {
  return (<svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Order accepted"><circle className="ringfx fx" cx="60" cy="62" r="34" fill="none" stroke="#ff8a1f" strokeWidth="3" /><g className="bob fx"><path d="M34 70c-12-4-14-26 2-30 4-14 24-18 30-6 12-6 26 4 20 18 10 6 4 20-8 18v14H42V82c-4 0-8-4-8-12z" fill="#fff" stroke="#ff8a1f" strokeWidth="3" strokeLinejoin="round" /><rect x="42" y="84" width="36" height="12" rx="3" fill="#ff8a1f" /></g></svg>);
}
export function DoneAnim({ size = 150, bad = false }: { size?: number; bad?: boolean }) {
  const c = bad ? '#d9483b' : '#2f9e5a';
  return (<svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={bad ? 'Cancelled' : 'Delivered'}><circle className="pop fx" cx="60" cy="60" r="40" fill={c} /><path d={bad ? 'M44 44l32 32M76 44L44 76' : 'M42 62l13 13 25-28'} stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray="70" strokeDashoffset="70" style={{ animation: 'dash .5s .3s forwards' }} /></svg>);
}

export const STATUS_LABEL: Record<OrderStatus, string> = { pending: 'Pending', ongoing: 'Ongoing', preparing: 'Preparing', packing: 'Packing', delivery: 'On Delivery', delivered: 'Delivered', cancelled: 'Cancelled' };
export const STATUS_FLOW: OrderStatus[] = ['pending', 'ongoing', 'preparing', 'packing', 'delivery', 'delivered'];
const COPY: Record<OrderStatus, [string, string]> = {
  pending: ['Waiting for the store', 'We sent your order. The kitchen will confirm it shortly.'],
  ongoing: ['Order accepted', 'The kitchen is getting your ingredients ready.'],
  preparing: ['Preparing…', 'Cooking in progress — hot and fresh just for you.'],
  packing: ['Packing your order', 'Sealing everything so it stays warm.'],
  delivery: ['On the way!', 'Your rider is heading to your address.'],
  delivered: ['Delivered', 'Enjoy your meal! Thank you for ordering.'],
  cancelled: ['Order cancelled', 'This order was cancelled.'],
};
export function StatusStage({ status, compact = false }: { status: OrderStatus; compact?: boolean }) {
  const s = compact ? .62 : 1; const [t, d] = COPY[status];
  const art = status === 'preparing' ? <FireAnim size={210 * s} /> : status === 'packing' ? <PackAnim size={190 * s} /> : status === 'delivery' ? <RiderAnim size={230 * s} /> : status === 'ongoing' ? <ChefAnim size={140 * s} /> : status === 'delivered' ? <DoneAnim size={130 * s} /> : status === 'cancelled' ? <DoneAnim size={130 * s} bad /> : <PendingAnim size={140 * s} />;
  return (<div className="stage px-4 pb-4 pt-5"><div className="flex justify-center">{art}</div><div className="font-display text-[22px] font-bold text-gold">{t}</div>{!compact && <p className="mx-auto mt-1 max-w-[260px] text-[13px] text-white/70">{d}</p>}</div>);
}

const PCT: Record<OrderStatus, number> = { pending: 6, ongoing: 22, preparing: 48, packing: 74, delivery: 92, delivered: 100, cancelled: 0 };
const CAPTION: Record<OrderStatus, string> = {
  pending: 'Waiting for the store to accept your order', ongoing: 'Order accepted — getting ready to cook', preparing: 'Cooking in progress',
  packing: 'Packing your order', delivery: 'Your rider is on the way', delivered: 'Delivered — enjoy your meal!', cancelled: '',
};
/** Cook → Pack → Deliver tracker with live animation. Used by BOTH apps so the customer sees exactly what the kitchen sees. */
export function OrderTracker({ status }: { status: OrderStatus }) {
  if (status === 'cancelled') return null;
  const i = STATUS_FLOW.indexOf(status);
  const state = (start: number) => (i > start ? 'done' : i === start ? 'active' : i === start - 1 ? 'next' : 'todo');
  const steps = [{ l: 'Cook', s: state(2) }, { l: 'Pack', s: state(3) }, { l: 'Deliver', s: state(4) }] as const;
  return (
    <div className="rounded-2xl bg-ink px-4 pb-3 pt-4">
      <div className="flex items-center">
        {steps.map((st, k) => (
          <div key={st.l} className="flex flex-1 items-center last:flex-none">
            <span className={'grid h-8 w-8 flex-none place-items-center rounded-full text-[12px] font-extrabold ' + (st.s === 'done' ? 'bg-gold text-white' : st.s === 'active' ? 'node-pulse bg-gold text-white' : st.s === 'next' ? 'node-wait bg-white/10 text-gold ring-1 ring-gold/70' : 'bg-white/10 text-white/45')}>{st.s === 'done' ? '✓' : k + 1}</span>
            <span className={'ml-2 text-[12px] font-bold ' + (st.s === 'todo' ? 'text-white/45' : 'text-gold')}>{st.l}</span>
            {k < 2 && <span className="mx-2 h-1 flex-1 overflow-hidden rounded-full bg-white/15"><i className={'block h-full rounded-full ' + (st.s === 'done' ? 'w-full bg-gold' : st.s === 'active' ? 'stripe w-1/2' : 'w-0')} /></span>}
          </div>
        ))}
      </div>
      <div className="mt-3.5 h-2 overflow-hidden rounded-full bg-white/10"><div className={'h-full rounded-full ' + (status === 'delivered' ? 'bg-gold' : 'stripe')} style={{ width: PCT[status] + '%', transition: 'width .8s ease' }} /></div>
      <p className="mt-2 text-center text-[12.5px] font-semibold text-gold-2">{CAPTION[status]}{status !== 'delivered' && <span className="dots ml-1 inline-block"><i /><i /><i /></span>}</p>
    </div>
  );
}
