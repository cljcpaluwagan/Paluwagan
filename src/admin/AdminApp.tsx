import { useEffect, useRef, useState } from 'react';
import { useBackClose } from '../lib/backStack';
import { Check, Mail, BarChart3, CalendarDays, ChefHat, ClipboardList, Eye, EyeOff, LayoutDashboard, Loader2, LogOut, MessageSquare, MoreHorizontal, Settings as Cog, Share2, Wallet, ShieldCheck, Star, Users, Utensils, Calculator } from 'lucide-react';
import logo from '../assets/logo.png';
import { useApp } from '../data/store';
import { DEMO_ADMIN } from '../data/demoRepo';
import { errMsg, validMobile } from '../lib/format';
import { AppFooter } from '../ui/AppFooter';
import { NeedsEmailConfirm, type Profile } from '../types';
import { Banner, ModalCard, TabBar, TopBar, noFill } from '../ui/kit';
import { Dashboard } from './Dashboard';
import { OrderProcess, OrderQueue } from './Orders';
import { SchedulePage } from './Schedule';
import { Reports } from './Reports';
import { CustomersPage } from './Customers';
import { MenuPage } from './MenuPage';
import { Costing } from './Costing';
import { Messages } from './Messages';
import { SettingsPage } from './SettingsPage';
import { ShareAppsPage } from '../ui/ShareApps';
import { PaymentOptionsPage } from './PaymentOptions';
import { FeedbackPage } from './Feedback';

export type AdminTab = 'dashboard' | 'orders' | 'schedule' | 'reports' | 'more';
export type MoreRoute = null | 'customers' | 'menu' | 'costing' | 'messages' | 'settings' | 'feedback' | 'share' | 'payments';
export interface Nav { tab: AdminTab; more: MoreRoute; orderId: string | null; thread: string | null; go: (p: Partial<{ tab: AdminTab; more: MoreRoute; orderId: string | null; thread: string | null }>) => void }

function AdminLogin() {
  const { repo, setProfile } = useApp();
  const blank = { fullName: '', mobile: '', email: '', password: '', code: '' };
  const [mode, setMode] = useState<'login' | 'register'>('login'); const [f, setF] = useState(blank);
  const [show, setShow] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [pending, setPending] = useState<Profile | null>(null);   // signed in but NOT an admin yet -> must enter the admin code
  const [done, setDone] = useState<Profile | null>(null); const [mail, setMail] = useState<string | null>(null);
  const set = (k: keyof typeof blank) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const reg = mode === 'register';

  async function activate(code: string) { const admin = await repo.claimAdmin(code); setF(blank); setPending(null); setDone(admin); }
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (pending) {
      if (!f.code.trim()) return setErr('Enter the admin code.');
      setBusy(true); try { await activate(f.code); } catch (x) { setErr(errMsg(x)); } finally { setBusy(false); } return;
    }
    if (reg) {
      if (f.fullName.trim().length < 3) return setErr('Please enter your full name.');
      if (!validMobile(f.mobile)) return setErr('Enter a valid PH mobile number (09XX XXX XXXX).');
      if (f.password.length < 6) return setErr('Password must be at least 6 characters.');
      if (!f.code.trim()) return setErr('Enter the admin code from an existing admin.');
    }
    setBusy(true);
    try {
      if (reg) {
        const p = await repo.signUp(f.email.trim(), f.password, { fullName: f.fullName.trim(), mobile: f.mobile.trim(), location: '', address: '' });
        try { await activate(f.code); } catch (x) { setPending(p); setF(v => ({ ...blank, code: v.code })); setErr(errMsg(x) + ' — your account was created. Enter a valid admin code to finish.'); }
      } else {
        const p = await repo.signIn(f.email.trim(), f.password);
        if (p.role === 'admin') setProfile(p); else { setPending(p); setF(blank); }
      }
    } catch (x) {
      if (x instanceof NeedsEmailConfirm) { setMail(f.email.trim()); setF(blank); setMode('login'); }
      else { setErr(errMsg(x)); if (/invalid login credentials/i.test(errMsg(x))) setF(v => ({ ...v, password: '' })); }
    } finally { setBusy(false); }
  }
  const pw = (ph: string) => (
    <div className="relative mt-3"><input {...noFill} className={'input !pr-11' + (show ? '' : ' pw-mask')} type="text" placeholder={ph} value={f.password} onChange={set('password')} required />
      <button type="button" className="absolute inset-y-0 right-3.5 flex items-center text-black/40" onClick={() => setShow(!show)} aria-label="Show password">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div>);
  return (
    <div className="flex h-full flex-col items-center overflow-y-auto px-7 py-8" style={{ background: 'radial-gradient(circle at 50% 18%,#A45B22,#67340F 68%)' }}>
      <div className="m-auto flex w-full flex-col items-center">
        <img src={logo} alt="" className={(reg || pending ? 'h-24 w-24' : 'h-36 w-36') + ' object-contain drop-shadow-[0_0_24px_rgba(255,138,42,.4)]'} />
        <h1 className="mt-2 font-display text-[26px] font-bold text-white">EatMate” Bollima</h1>
        <div className="mb-5 mt-1 inline-flex items-center gap-1.5 rounded-full border border-white/40 bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[.2em] text-white"><ShieldCheck size={13} /> {pending ? 'Activate admin' : reg ? 'Admin registration' : 'Admin Panel'}</div>
        <form onSubmit={submit} className="w-full" autoComplete="off">
          {pending ? (<>
            <p className="rounded-xl bg-white/10 p-3 text-[13px] leading-relaxed text-white/90">Signed in as <b>{pending.email}</b>. This account isn’t an admin yet. Enter the admin code from an existing admin (Admin → More → Settings).</p>
            <input {...noFill} className="input mt-3 uppercase tracking-widest" placeholder="Admin code" value={f.code} onChange={set('code')} />
          </>) : (<>
            {reg && <><input {...noFill} className="input" placeholder="Full name" value={f.fullName} onChange={set('fullName')} />
              <input {...noFill} className="input mt-3" inputMode="tel" placeholder="Mobile number" value={f.mobile} onChange={set('mobile')} /></>}
            <input {...noFill} className={'input' + (reg ? ' mt-3' : '')} type="text" inputMode="email" placeholder="Admin email" value={f.email} onChange={set('email')} required />
            {pw('Password')}
            {reg && <input {...noFill} className="input mt-3 uppercase tracking-widest" placeholder="Admin code" value={f.code} onChange={set('code')} />}
          </>)}
          {err && <p role="alert" className="mt-3 rounded-xl bg-red-950 px-3 py-2 text-[13px] font-semibold text-red-300">{err}</p>}
          <button className="btn btn-compact mt-5" disabled={busy}>{busy && <Loader2 className="animate-spin" size={18} />}{pending ? 'Activate admin access' : reg ? 'Register as admin' : 'Login'}</button>
          {pending
            ? <button type="button" className="mt-4 w-full text-[13px] font-semibold text-white/70" onClick={async () => { await repo.signOut(); setPending(null); setErr(''); setF(blank); }}>Use a different account</button>
            : <button type="button" className="mt-4 w-full text-[13px] font-semibold text-white/80" onClick={() => { setMode(reg ? 'login' : 'register'); setErr(''); setF(blank); }}>{reg ? 'Already an admin? Login' : 'New admin? Register with an admin code'}</button>}
          {!pending && !reg && !import.meta.env.VITE_SUPABASE_URL && <button type="button" className="mt-3 w-full rounded-xl border border-dashed border-gold/60 p-2 text-[12px] text-gold-2" onClick={() => setF({ ...blank, email: DEMO_ADMIN.email, password: DEMO_ADMIN.password })}>Demo mode: tap to fill demo admin login</button>}
        </form>
        <AppFooter className="mt-6 text-white/55" />
      </div>
      {done && <ModalCard tone="green" icon={<Check size={34} strokeWidth={3} />} title="Admin account ready!" action="Open dashboard" onAction={() => { const p = done; setDone(null); setProfile(p); }}>Welcome, <b>{done.fullName.split(' ')[0]}</b>. You now have admin access.</ModalCard>}
      {mail && <ModalCard icon={<Mail size={30} />} title="Check your email" action="OK, go to Login" onAction={() => setMail(null)}>We sent a confirmation link to <b className="break-all">{mail}</b>. Tap it, then log in here — you’ll be asked for the admin code.</ModalCard>}
    </div>
  );
}

function MoreMenu({ nav }: { nav: Nav }) {
  const { signOut, profile, totalUnread } = useApp();
  const items: { id: Exclude<MoreRoute, null>; label: string; sub: string; icon: React.ReactNode }[] = [
    { id: 'customers', label: 'Customers', sub: 'Contacts & history', icon: <Users size={24} /> }, { id: 'menu', label: 'Menu', sub: 'Dishes, photos, prices', icon: <Utensils size={24} /> },
    { id: 'costing', label: 'Costing', sub: 'Recipes, margins, expenses', icon: <Calculator size={24} /> }, { id: 'messages', label: 'Messages', sub: 'Customer chat', icon: <MessageSquare size={24} /> },
    { id: 'feedback', label: 'Feedback', sub: 'Ratings & reviews', icon: <Star size={24} /> }, { id: 'settings', label: 'Settings', sub: 'Limits, store info', icon: <Cog size={24} /> },
    { id: 'payments', label: 'Payment options', sub: 'Cash, GCash & QR', icon: <Wallet size={24} /> },
    { id: 'share', label: 'Share apps', sub: 'QR & download links', icon: <Share2 size={24} /> },
  ];
  return (<><TopBar title="More" left={<span className="iconbtn"><ChefHat size={18} /></span>} /><div className="scroll">
    <div className="grid grid-cols-2 gap-3">{items.map(i => <button key={i.id} onClick={() => nav.go({ more: i.id })} className="card text-left"><span className="relative mb-2 grid h-11 w-11 place-items-center rounded-xl bg-ink text-gold">{i.icon}{i.id === 'messages' && totalUnread > 0 && <i className="badge not-italic">{totalUnread}</i>}</span><b className="block">{i.label}</b><small className="text-[12px] text-[color:var(--muted)]">{i.sub}</small></button>)}</div>
    <p className="mt-6 text-center text-[12px] text-[color:var(--muted)]">Signed in as {profile?.email}</p>
    <button className="btn-danger mt-3" onClick={signOut}><LogOut size={18} /> Logout</button></div></>);
}

export default function AdminApp() {
  const { ready, profile, snap, toast, totalUnread } = useApp();
  const [tab, setTab] = useState<AdminTab>('dashboard'); const [more, setMore] = useState<MoreRoute>(null); const [orderId, setOrderId] = useState<string | null>(null); const [thread, setThread] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);

  // new-order alert (realtime refresh brings new rows in)
  useEffect(() => {
    if (!profile) { seen.current = null; return; }
    const ids = new Set(snap.orders.map(o => o.id));
    if (seen.current && snap.orders.length) { const fresh = snap.orders.filter(o => !seen.current!.has(o.id) && o.status === 'pending'); if (fresh.length) { toast(`🔔 New order ${fresh[0].code} · ${fresh[0].customerName}`, 'ok'); navigator.vibrate?.([200, 100, 200]); } }
    if (snap.orders.length || !seen.current) seen.current = ids;
  }, [snap.orders, profile, toast]);

  useBackClose(tab !== 'dashboard', () => { setTab('dashboard'); setMore(null); });
  useBackClose(tab === 'more' && more !== null, () => setMore(null));
  useBackClose(!!orderId, () => setOrderId(null));
  const nav: Nav = { tab, more, orderId, thread, go: p => { if (p.tab !== undefined) setTab(p.tab); if (p.more !== undefined) setMore(p.more); if (p.orderId !== undefined) setOrderId(p.orderId); if (p.thread !== undefined) setThread(p.thread); } };
  if (!ready) return <div className="shell admin grid place-items-center bg-ink"><Loader2 className="animate-spin text-gold" /></div>;
  if (!profile || profile.role !== 'admin') return <div className="shell admin bg-ink"><AdminLogin /></div>;

  const pending = snap.orders.filter(o => o.status === 'pending').length;
  const negotiate = snap.orders.filter(o => o.scheduleStatus === 'for_negotiation' && !['cancelled', 'delivered'].includes(o.status)).length;
  let body;
  if (orderId) body = <OrderProcess id={orderId} nav={nav} />;
  else if (tab === 'more' && more === 'customers') body = <CustomersPage nav={nav} />;
  else if (tab === 'more' && more === 'menu') body = <MenuPage nav={nav} />;
  else if (tab === 'more' && more === 'costing') body = <Costing nav={nav} />;
  else if (tab === 'more' && more === 'messages') body = <Messages nav={nav} />;
  else if (tab === 'more' && more === 'feedback') body = <FeedbackPage nav={nav} />;
  else if (tab === 'more' && more === 'settings') body = <SettingsPage nav={nav} />;
  else if (tab === 'more' && more === 'share') body = <ShareAppsPage nav={nav} />;
  else if (tab === 'more' && more === 'payments') body = <PaymentOptionsPage nav={nav} />;
  else if (tab === 'more') body = <MoreMenu nav={nav} />;
  else if (tab === 'orders') body = <OrderQueue nav={nav} />;
  else if (tab === 'schedule') body = <SchedulePage nav={nav} />;
  else if (tab === 'reports') body = <Reports nav={nav} />;
  else body = <Dashboard nav={nav} />;

  return (
    <div className="shell admin">
      <Banner />
      <div className="relative flex min-h-0 flex-1 flex-col">{body}</div>
      <TabBar<AdminTab> value={tab} onChange={t => { setOrderId(null); setMore(null); setThread(null); setTab(t); }} badges={{ orders: pending, schedule: negotiate, more: totalUnread }} tabs={[
        { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard size={21} /> }, { id: 'orders', label: 'Orders', icon: <ClipboardList size={21} /> },
        { id: 'schedule', label: 'Schedule', icon: <CalendarDays size={21} /> }, { id: 'reports', label: 'Reports', icon: <BarChart3 size={21} /> }, { id: 'more', label: 'More', icon: <MoreHorizontal size={21} /> }]} />
    </div>
  );
}
