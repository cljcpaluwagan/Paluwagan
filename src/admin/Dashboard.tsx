import { AlertTriangle, Bell, CalendarClock, ChefHat, ChevronRight, CheckCircle2, CookingPot, CreditCard, MessageSquare, Package, Percent, ShoppingCart, Star, TrendingUp, Bike } from 'lucide-react';
import { useApp } from '../data/store';
import { bucketOrders, marginOf, saleDate, summary, unitCostOf } from '../lib/costing';
import { longDate, peso, todayISO, pct } from '../lib/format';
import { BarChart, Pill } from '../ui/kit';
import { AdminHeader, ChefHero, IconTile } from '../ui/blocks';
import { FireAnim } from '../ui/Anim';
import type { Nav } from './AdminApp';

export function Dashboard({ nav }: { nav: Nav }) {
  const { snap, profile, totalUnread } = useApp(); const today = todayISO();
  const day = summary(snap.orders, snap.expenses, today, today);
  const todayOrders = snap.orders.filter(o => o.status !== 'cancelled' && (o.scheduledDate === today || (o.status === 'delivered' && saleDate(o) === today))).length;
  const open = snap.orders.filter(o => !['delivered', 'cancelled'].includes(o.status));
  const count = (s: string) => snap.orders.filter(o => o.status === s && (s !== 'delivered' || saleDate(o) === today)).length;
  const week = bucketOrders(snap.orders, 'daily', today);
  const cooking = snap.orders.filter(o => o.status === 'preparing');
  const verify = snap.orders.filter(o => o.paymentStatus === 'pending_verification').length;
  const negotiate = snap.orders.filter(o => o.scheduleStatus === 'for_negotiation' && !['cancelled', 'delivered'].includes(o.status)).length;
  const unread = totalUnread;
  const lowMargin = snap.menu.filter(m => { const c = unitCostOf(m.id, snap.recipes, snap.ingredients); return c > 0 && marginOf(m.price, c).marginPct < snap.settings.targetMarginPct * 0.7; });
  const noRecipe = snap.menu.filter(m => !snap.recipes.some(r => r.menuItemId === m.id)).length;
  const alerts = [
    { n: open.filter(o => o.status === 'pending').length, icon: <Bell size={18} />, text: 'New orders waiting', go: () => nav.go({ tab: 'orders' }) },
    { n: verify, icon: <CreditCard size={18} />, text: 'Payments to verify', go: () => nav.go({ tab: 'orders' }) },
    { n: negotiate, icon: <CalendarClock size={18} />, text: 'Schedule negotiations', go: () => nav.go({ tab: 'schedule' }) },
    { n: unread, icon: <MessageSquare size={18} />, text: 'Unread customer messages', go: () => nav.go({ tab: 'more', more: 'messages' }) },
    { n: lowMargin.length, icon: <AlertTriangle size={18} />, text: 'Dishes below target margin', go: () => nav.go({ tab: 'more', more: 'costing' }) },
  ].filter(a => a.n > 0);
  return <>
    <AdminHeader nav={nav} />
    <div className="scroll dashboard-overhaul !pt-3">
      <div className="dashboard-top"><ChefHero kicker={longDate(today)} name={`Good day, ${profile?.fullName.split(' ')[0] || 'Admin'}! 👋`} sub="Let’s make it a great day!" /><div className="dashboard-top-tag"><span>STORE OVERVIEW</span><b>Today at a glance</b></div></div>
      <section className="dashboard-kpis">
        <div className="dash-kpi dash-kpi-orders"><span className="dash-kpi-icon"><ShoppingCart size={20}/></span><small>Orders today</small><b>{todayOrders}</b><span className="dash-kpi-foot">Scheduled & completed</span></div>
        <div className="dash-kpi dash-kpi-sales"><span className="dash-kpi-icon"><span className="font-black text-lg">₱</span></span><small>Sales today</small><b>{peso(day.revenue)}</b><span className="dash-kpi-foot">Delivered orders</span></div>
        <div className="dash-kpi dash-kpi-profit"><span className="dash-kpi-icon"><TrendingUp size={20}/></span><small>Gross profit</small><b>{peso(day.gross)}</b><span className="dash-kpi-foot">Sales less cost</span></div>
        <div className="dash-kpi dash-kpi-margin"><span className="dash-kpi-icon"><Percent size={20}/></span><small>Profit margin</small><b>{pct(day.marginPct)}</b><span className="dash-kpi-foot">Today's margin</span></div>
      </section>
      {alerts.length > 0 && <section className="dash-alert-panel"><div className="dash-section-heading"><div><small>Needs attention</small><h2>Quick alerts <span>{alerts.length}</span></h2></div></div>{alerts.map(a=><button key={a.text} onClick={a.go} className="dash-alert-row"><span className="dash-alert-icon">{a.icon}</span><b>{a.n}</b><span className="flex-1">{a.text}</span><ChevronRight size={17}/></button>)}</section>}
      {cooking.length > 0 && <section className="dash-kitchen"><div className="dash-kitchen-head"><span>🔥 Kitchen live</span><small>{cooking.length} preparing</small></div>{cooking.map(o=><button key={o.id} onClick={()=>nav.go({orderId:o.id})} className="dash-kitchen-order"><FireAnim size={58}/><span className="min-w-0 flex-1"><b>{o.customerName}</b><small>{o.items.map(i=>`${i.name} ×${i.qty}`).join(', ')}</small></span><span className="dash-kitchen-time">{o.scheduledTime}</span><ChevronRight size={16}/></button>)}</section>}
      <section className="dash-panel"><div className="dash-section-heading"><div><small>Performance</small><h2>Sales overview</h2></div><button onClick={()=>nav.go({tab:'reports'})}>Reports <ChevronRight size={16}/></button></div><div className="dash-chart-legend"><span><i className="sales-dot"/> Sales</span><span><i className="cost-dot"/> Cost</span><span className="ml-auto">Last 7 days</span></div><BarChart data={week.map(b=>({label:b.label,value:b.revenue,value2:b.cogs}))}/></section>
      <section className="dash-panel"><div className="dash-section-heading"><div><small>Live queue</small><h2>Order status</h2></div><button onClick={()=>nav.go({tab:'orders'})}>All orders <ChevronRight size={16}/></button></div><div className="dashboard-status-grid dashboard-status-overhaul">{([['Ongoing','ongoing',<ChefHat size={20}/>, 'amber'],['Preparing','preparing',<CookingPot size={20}/>, 'orange'],['Packing','packing',<Package size={20}/>, 'purple'],['Delivery','delivery',<Bike size={20}/>, 'blue'],['Delivered','delivered',<CheckCircle2 size={20}/>, 'green']] as const).map(([l,st,icon,tone])=><button key={st} onClick={()=>nav.go({tab:'orders'})} className="dashboard-status-item"><span className="relative"><IconTile tone={tone} size={42}>{icon}</IconTile><i className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#4B260F] px-1 text-[10px] font-extrabold not-italic text-white">{count(st)}</i></span><small>{l}</small></button>)}</div></section>
      <button onClick={()=>nav.go({tab:'more',more:'feedback'})} className="dash-feedback-row"><IconTile tone="amber" size={42}><Star size={20}/></IconTile><span className="flex-1"><b>Delivery feedback</b><small>{snap.feedback.length ? `${(snap.feedback.reduce((a,f)=>a+f.rating,0)/snap.feedback.length).toFixed(1)} average · ${snap.feedback.length} reviews` : 'No reviews yet'}</small></span><ChevronRight size={18}/></button>
      <section className="dash-panel dash-recent"><div className="dash-section-heading"><div><small>Latest activity</small><h2>Recent orders</h2></div><button onClick={()=>nav.go({tab:'orders'})}>View queue <ChevronRight size={16}/></button></div>{snap.orders.slice(0,5).map(o=><button key={o.id} onClick={()=>nav.go({orderId:o.id})} className="dash-recent-order"><span className="dash-recent-code">#{o.code}</span><span className="flex-1 min-w-0"><b>{o.customerName}</b><small>{o.items.map(i=>`${i.name} ×${i.qty}`).join(', ')}</small></span><span className="text-right"><b>{peso(o.total)}</b><Pill status={o.status}/></span><ChevronRight size={16}/></button>)}</section>
      {noRecipe>0&&<p className="dash-warning"><b>{noRecipe} menu item{noRecipe>1?'s have':' has'} no recipe yet.</b> Add ingredients in Costing so profit figures are accurate.</p>}
    </div>
  </>;
}
