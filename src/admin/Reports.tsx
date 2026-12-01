import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Flame, TrendingDown, Receipt, Trophy, TrendingUp, Wallet, WalletCards } from 'lucide-react';
import { useApp } from '../data/store';
import { bucketOrders, summary, topItems, type Period } from '../lib/costing';
import { exportCsv } from '../lib/exportCsv';
import { addDays, iso, longDate, peso, pct, prettyDate, todayISO } from '../lib/format';
import { BarChart } from '../ui/kit';
import { AdminHeader, IconTile } from '../ui/blocks';
import type { Nav } from './AdminApp';

export function Reports({ nav }: { nav: Nav }) {
  const { snap, toast } = useApp(); const [period, setPeriod] = useState<Period>('daily'); const today = todayISO();
  const [anchor, setAnchor] = useState(today);   // the day / week-ending / month you are looking at
  const buckets = useMemo(() => bucketOrders(snap.orders, period, anchor), [snap.orders, period, anchor]);
  const sel = buckets[buckets.length - 1];   // the selected day / week / month: its totals are shown below, the bars before it are for comparison
  const from = sel.from; const to = sel.to;
  const s = useMemo(() => summary(snap.orders, snap.expenses, from, to), [snap.orders, snap.expenses, from, to]);
  const isCurrent = to >= today;
  const shift = (dir: 1 | -1) => {
    let n: string;
    if (period === 'daily') n = addDays(anchor, dir); else if (period === 'weekly') n = addDays(anchor, 7 * dir);
    else { const d = new Date(anchor + 'T12:00:00'); d.setMonth(d.getMonth() + dir, 1); n = iso(d); }
    setAnchor(n > today ? today : n);
  };
  const label = period === 'daily' ? longDate(anchor) : period === 'weekly' ? `${prettyDate(sel.from)} – ${prettyDate(sel.to)}` : new Date(sel.from + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  // is the market strong or weak? compare the selected period with the average of the ones before it
  const before = buckets.slice(0, -1); const avg = before.length ? before.reduce((a, b) => a + b.revenue, 0) / before.length : 0;
  const diff = avg > 0 ? ((s.revenue - avg) / avg) * 100 : null;
  const strong = diff !== null && diff >= 10; const weak = diff !== null && diff <= -10;
  const unit = period === 'daily' ? 'days' : period === 'weekly' ? 'weeks' : 'months';
  const top = useMemo(() => topItems(s.list, snap.menu).slice(0, 6), [s.list, snap.menu]);
  const pay = (['gcash', 'cash', 'cod'] as const).map(m => { const l = s.list.filter(o => o.paymentMethod === m); return { m: m === 'cod' ? 'COD' : m === 'gcash' ? 'GCash' : 'Cash', n: l.length, amt: l.reduce((a, o) => a + o.total, 0) }; });
  const unpaid = s.list.filter(o => o.paymentStatus !== 'paid').reduce((a, o) => a + o.total, 0);

  async function exportIt() {
    const rows: (string | number)[][] = [['Order', 'Date', 'Time', 'Customer', 'Mobile', 'Status', 'Payment', 'Payment status', 'Subtotal', 'Delivery fee', 'Total', 'Food cost', 'Gross profit']];
    s.list.forEach(o => rows.push([o.code, o.scheduledDate, o.scheduledTime, o.customerName, o.mobile, o.status, o.paymentMethod, o.paymentStatus, o.subtotal, o.deliveryFee, o.total, o.cogs, +(o.total - o.cogs).toFixed(2)]));
    rows.push([], ['TOTAL', '', '', '', '', '', '', '', '', '', s.revenue, s.cogs, s.gross], ['Expenses', '', '', '', '', '', '', '', '', '', s.expenses], ['NET PROFIT', '', '', '', '', '', '', '', '', '', s.net]);
    await exportCsv(`eatmate-sales-${period}-${anchor}.csv`, rows); toast('Report ready', 'ok');
  }
  return (
    <>
      <AdminHeader nav={nav} />
      <div className="scroll !pt-4">
        <h2 className="mb-2 flex items-center gap-2 font-display text-[22px] font-bold"><TrendingUp size={20} className="text-gold" /> Sales Report</h2>
        <div className="flex rounded-full bg-ink p-1">{(['daily', 'weekly', 'monthly'] as Period[]).map(p => <button key={p} onClick={() => setPeriod(p)} className={'flex-1 rounded-full py-2 text-[13px] font-bold capitalize ' + (period === p ? 'bg-gold text-white' : 'text-white/60')}>{p}</button>)}</div>
        <div className="mt-3 flex items-center gap-2">
          <button className="iconbtn" aria-label="Previous" onClick={() => shift(-1)}><ChevronLeft size={18} /></button>
          <label className="relative flex min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border bg-white px-3 py-2.5 text-center text-[14px] font-extrabold" style={{ borderColor: 'var(--line)' }}>
            <CalendarDays size={16} className="flex-none text-gold" /><span className="truncate">{label}</span>
            <input type="date" aria-label="Choose a date" max={today} value={anchor} onChange={e => e.target.value && setAnchor(e.target.value > today ? today : e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </label>
          <button className="iconbtn" aria-label="Next" disabled={isCurrent} style={isCurrent ? { opacity: .35 } : undefined} onClick={() => shift(1)}><ChevronRight size={18} /></button>
        </div>
        {!(period === 'daily' ? anchor === today : isCurrent) && <button className="mt-2 text-[12.5px] font-bold text-gold-dark" onClick={() => setAnchor(today)}>↩ Back to today</button>}
        <div className="card mt-3"><BarChart data={buckets.map(b => ({ label: b.label, value: b.revenue, value2: b.cogs }))} height={150} /><p className="mt-1 text-center text-[11px] text-[color:var(--muted)]"><i className="mr-1 inline-block h-2 w-2 rounded-sm bg-gold" />Sales <i className="ml-3 mr-1 inline-block h-2 w-2 rounded-sm bg-ink" />Food cost</p></div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="kpi"><small>{period === 'daily' ? 'Sales this day' : period === 'weekly' ? 'Sales this week' : 'Sales this month'}</small><b>{peso(s.revenue)}</b></div><div className="kpi"><small>Total orders</small><b>{s.orders}</b></div>
        </div>
        {diff !== null && <div className={'card mt-3 flex items-center gap-3 !p-3 ' + (strong ? '!border-green-300 !bg-green-50' : weak ? '!border-red-200 !bg-red-50' : '')}>
          <span className={'grid h-11 w-11 flex-none place-items-center rounded-2xl text-white ' + (strong ? 'bg-green-600' : weak ? 'bg-red-600' : 'bg-gold')}>{weak ? <TrendingDown size={22} /> : <TrendingUp size={22} />}</span>
          <span className="min-w-0 flex-1"><b className="block text-[15px]">{strong ? 'Malakas ang benta 📈' : weak ? 'Mahina ang benta 📉' : 'Katamtaman ang benta'}</b>
            <small className="text-[12px] text-[color:var(--muted)]">{diff >= 0 ? '+' : ''}{diff.toFixed(0)}% vs. average of the previous {before.length} {unit} ({peso(avg)})</small></span>
        </div>}
        <div className="sect"><div><small>{period} summary</small><h2>Profit & Loss</h2></div></div>
        <div className="grid grid-cols-2 gap-3">
          {([['Food cost', s.cogs, <Receipt size={22} />, 'dark'], ['Gross profit', s.gross, <TrendingUp size={22} />, 'orange'], ['Expenses', s.expenses, <Wallet size={22} />, 'dark'], ['Net profit', s.net, <Flame size={22} />, 'orange']] as const).map(([l, v, ic, tone], i) => (
            <div key={l} className={'card flex items-center gap-3 !p-3 ' + (i === 3 ? '!border-0 text-white' : '')} style={i === 3 ? { background: 'linear-gradient(145deg,#FF9A3C,#F0560E)' } : undefined}>
              <IconTile tone={i === 3 ? 'amber' : tone} size={42}>{ic}</IconTile><span className="min-w-0"><small className={'block text-[10.5px] font-bold uppercase tracking-wide ' + (i === 3 ? 'text-white/85' : 'text-[color:var(--muted)]')}>{l}</small><b className="block truncate text-[17px]">{peso(v)}</b></span></div>))}
        </div>
        <div className="card mt-3 grid grid-cols-3 divide-x text-center" style={{ borderColor: 'var(--line)' }}><div><small className="text-[10.5px] font-bold text-[color:var(--muted)]">AVG ORDER</small><b className="block">{peso(s.aov)}</b></div><div><small className="text-[10.5px] font-bold text-[color:var(--muted)]">GROSS MARGIN</small><b className="block">{pct(s.marginPct)}</b></div><div><small className="text-[10.5px] font-bold text-[color:var(--muted)]">NOT YET PAID</small><b className="block text-red-700">{peso(unpaid)}</b></div></div>
        <div className="sect"><div className="flex items-center gap-2"><WalletCards size={18} className="text-gold" /><h2>How Customers Pay</h2></div></div>
        <div className="card">{pay.map(p => <div key={p.m} className="flex items-center justify-between border-b border-black/5 py-2 last:border-0"><span className="font-semibold">{p.m} <small className="font-normal text-[color:var(--muted)]">· {p.n} orders</small></span><b>{peso(p.amt)}</b></div>)}</div>
        <div className="sect"><div className="flex items-center gap-2"><Trophy size={18} className="text-[#F29A0E]" /><h2>Best Sellers</h2></div></div>
        <div className="card !p-0">{!top.length && <p className="p-5 text-center text-[color:var(--muted)]">No sales in this period.</p>}{top.map((t, i) => <div key={t.name} className="flex items-center gap-3 border-b border-black/5 px-4 py-3 last:border-0"><span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-[12px] font-extrabold text-gold">{i + 1}</span><span className="min-w-0 flex-1"><b className="block truncate">{t.name}</b><small className="text-[12px] text-[color:var(--muted)]">{t.qty} sold</small></span><span className="text-right"><b className="block">{peso(t.revenue)}</b><small className="text-[11px] text-green-700">+{peso(t.profit)}</small></span></div>)}</div>
        <button className="btn mt-5" onClick={exportIt}><Download size={18} /> Export Report (CSV)</button>
        <p className="mt-2 text-center text-[11px] text-[color:var(--muted)]">Cancelled orders are excluded. Profit uses the ingredient costs saved at the time each order was placed.</p>
      </div>
    </>
  );
}
