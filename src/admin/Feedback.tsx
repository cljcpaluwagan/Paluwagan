import { useState } from 'react';
import { MessageSquareText, Star } from 'lucide-react';
import { useApp } from '../data/store';
import { clock, initials, prettyDate } from '../lib/format';
import { Empty, Sheet, TopBar } from '../ui/kit';
import { ChefHero, SAT, Stars, ratingWord } from '../ui/blocks';
import type { Satisfaction } from '../types';
import type { Nav } from './AdminApp';

export function FeedbackPage({ nav }: { nav: Nav }) {
  const { snap } = useApp(); const [f, setF] = useState<'all' | Satisfaction>('all'); const [view, setView] = useState<string | null>(null);
  const all = snap.feedback; const delivered = snap.orders.filter(o => o.status === 'delivered').length;
  const avg = all.length ? all.reduce((a, x) => a + x.rating, 0) / all.length : 0;
  const happy = all.length ? Math.round((all.filter(x => x.rating >= 4).length / all.length) * 100) : 0;
  const list = all.filter(x => f === 'all' || x.satisfaction === f);
  const shown = all.find(x => x.orderId === view);
  const count = (k: Satisfaction) => all.filter(x => x.satisfaction === k).length;
  return (
    <>
      <TopBar title="Delivery Feedback" onBack={() => nav.go({ more: null })} />
      <div className="scroll !pt-4">
        <ChefHero kicker="Delivery Feedback" name="Customer Reviews" sub="See what your customers think about their food!" />
        <div className="mt-3 grid grid-cols-3 gap-2.5 text-center">
          <div className="card !p-3"><span className="text-[22px]">🛵</span><b className="block text-[20px]">{delivered}</b><small className="text-[11px] font-bold text-[color:var(--muted)]">Total Delivered</small></div>
          <div className="card !p-3"><span className="text-[22px]">😋</span><b className="block text-[20px]">{happy}%</b><small className="text-[11px] font-bold text-[color:var(--muted)]">Satisfied Rate</small></div>
          <div className="card !p-3"><Star size={22} className="mx-auto fill-[#FFB21A] text-[#F29A0E]" /><b className="block text-[20px]">{avg.toFixed(1)}</b><small className="text-[11px] font-bold text-[color:var(--muted)]">Food Rating</small></div>
        </div>
        <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
          <button className={'chip' + (f === 'all' ? ' on' : '')} onClick={() => setF('all')}>All {all.length}</button>
          {(Object.keys(SAT) as Satisfaction[]).map(k => <button key={k} className={'chip' + (f === k ? ' on' : '')} onClick={() => setF(k)}>{SAT[k].emoji} {SAT[k].label} {count(k)}</button>)}
        </div>
        {!list.length && <Empty icon={<MessageSquareText size={36} />} text="No feedback yet. Ratings show up here after customers receive their orders." />}
        <div className="mt-3">{list.map(x => (
          <div key={x.orderId} className="card mb-3 !p-3">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-ink text-[14px] font-extrabold text-gold">{initials(x.customerName)}</span>
              <div className="min-w-0 flex-1"><b className="block truncate">{x.customerName}</b><Stars value={x.rating} size={14} /></div>
              <small className="text-right text-[11px] text-[color:var(--muted)]">{prettyDate(x.createdAt.slice(0, 10))}<br />{clock(x.createdAt)}</small>
            </div>
            {x.comment && <p className="mt-2 line-clamp-2 text-[13.5px]">{x.comment}</p>}
            <div className="mt-2 flex items-center justify-between"><span className="pill p-pending">{SAT[x.satisfaction].emoji} {SAT[x.satisfaction].label}</span><button className="text-[12px] font-bold text-gold-dark" onClick={() => setView(x.orderId)}>View Comment</button></div>
          </div>))}</div>
      </div>
      {shown && <Sheet title={shown.customerName} onClose={() => setView(null)}><div className="text-center"><Stars value={shown.rating} size={30} /><p className="mt-1 font-bold text-gold-dark">{shown.rating.toFixed(1)} / 5.0 · {ratingWord(shown.rating)}</p></div><p className="mt-3 rounded-2xl bg-[#FFF1E0] p-3 text-[14px] italic">{shown.comment ? `“${shown.comment}”` : 'No written comment.'}</p></Sheet>}
    </>
  );
}
