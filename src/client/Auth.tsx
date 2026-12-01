import { useEffect, useState } from 'react';
import { Check, Eye, EyeOff, Loader2, Lock, Mail, MapPin, Phone, User, Home as HomeIcon } from 'lucide-react';
import logo from '../assets/logo.png';
import { useApp } from '../data/store';
import { DEMO_CLIENT } from '../data/demoRepo';
import { errMsg, validMobile } from '../lib/format';
import { noFill } from '../ui/kit';
import { AppFooter } from '../ui/AppFooter';
import { NeedsEmailConfirm, type Profile } from '../types';

export { validMobile };

export function Splash({ onDone }: { onDone: () => void }) {
  useEffect(() => { const t = setTimeout(onDone, 1500); return () => clearTimeout(t); }, [onDone]);
  return (
    <div className="grid h-full place-items-center text-center" style={{ background: 'linear-gradient(160deg,#FFB34D,#E96916 72%)' }}>
      <div className="pop">
        <img src={logo} alt="EatMate Bollima" className="mx-auto h-48 w-48 object-contain drop-shadow-[0_0_30px_rgba(232,184,47,.45)]" />
        <div className="mt-4 font-display text-[28px] font-bold text-white">EatMate” Bollima</div>
        <div className="mt-1 text-[13px] italic text-white/90">Tikmi at Anong Sarap Mandin!</div>
        <Loader2 className="mx-auto mt-8 animate-spin text-white" size={22} />
      </div>
    </div>
  );
}

export function Welcome({ onRegister, onLogin }: { onRegister: () => void; onLogin: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center" style={{ background: 'linear-gradient(160deg,#FFB34D,#E96916 72%)' }}>
      <img src={logo} alt="" className="h-44 w-44 object-contain drop-shadow-[0_0_26px_rgba(232,184,47,.4)]" />
      <h1 className="font-display text-[30px] font-bold leading-tight text-white">Good Food.<br /><i>Great Service.</i></h1>
      <p className="mb-4 max-w-[270px] text-[14px] text-white/85">Order your favorites, pick your delivery schedule, and watch your food get cooked — live.</p>
      <button className="btn-white btn-compact" onClick={onLogin}>Login</button>
      <button className="btn-ghost btn-compact" onClick={onRegister}>Sign up</button>
      <AppFooter className="mt-6 text-white/75" prefix="Since 2020" />
    </div>
  );
}

const Icon = ({ children }: { children: React.ReactNode }) => <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-gold-dark">{children}</span>;

export function AuthScreen({ mode, onSwitch, onBack }: { mode: 'register' | 'login'; onSwitch: () => void; onBack: () => void }) {
  const { repo, setProfile, toast } = useApp();
  const [f, setF] = useState({ fullName: '', mobile: '', location: '', address: '', email: '', password: '' });
  const [show, setShow] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const [confirmEmail, setConfirmEmail] = useState<string | null>(null); const [registered, setRegistered] = useState<Profile | null>(null);
  const blank = { fullName: '', mobile: '', location: '', address: '', email: '', password: '' };
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const reg = mode === 'register';
  useEffect(() => { setF(blank); setErr(''); setShow(false); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps  -- never carry Login typing into Register (or back)

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    if (reg) {
      if (f.fullName.trim().length < 3) return setErr('Please enter your full name.');
      if (!validMobile(f.mobile)) return setErr('Enter a valid PH mobile number (09XX XXX XXXX).');
      if (f.location.trim().length < 2) return setErr('Please enter your location (city / barangay).');
      if (f.address.trim().length < 8) return setErr('Please enter your complete address so we can deliver.');
      if (f.password.length < 6) return setErr('Password must be at least 6 characters.');
    }
    setBusy(true);
    try {
      const p = reg ? await repo.signUp(f.email.trim(), f.password, { fullName: f.fullName.trim(), mobile: f.mobile.trim(), location: f.location.trim(), address: f.address.trim() }) : await repo.signIn(f.email.trim(), f.password);
      if (p.role === 'admin') { await repo.signOut(); throw new Error('This is the customer app. Admins please use the EatMate Admin app.'); }
      if (reg) { setF(blank); setRegistered(p); }            // clear the form, show the success popup first; the app opens when OK is tapped
      else { setProfile(p); toast(`Welcome back, ${p.fullName.split(' ')[0]}!`, 'ok'); }
    } catch (x) {
      if (x instanceof NeedsEmailConfirm) { setConfirmEmail(x.email); setF(blank); }
      else if (/not confirmed/i.test(errMsg(x))) setConfirmEmail(f.email.trim());
      else { setErr(errMsg(x)); if (/invalid login credentials/i.test(errMsg(x))) setF(v => ({ ...v, password: '' })); }
    } finally { setBusy(false); }
  }

  return (
    <div className="flex h-full flex-col" style={{ background: 'linear-gradient(160deg,#FFB34D,#E96916 72%)' }}>
      <div className="flex-none px-6 pb-4 text-center" style={{ paddingTop: 'calc(env(safe-area-inset-top) + 20px)' }}>
        <button className="absolute left-4 text-[13px] font-semibold text-white" style={{ top: 'calc(env(safe-area-inset-top) + 18px)' }} onClick={onBack}>← Back</button>
        <img src={logo} alt="" className="mx-auto h-20 w-20 object-contain" />
        <h1 className="mt-1 font-display text-[24px] font-bold text-white">{reg ? 'Create Account' : 'Welcome back'}</h1>
        <p className="text-[13px] text-white/85">{reg ? 'Join EatMate Bollima' : 'Log in to order'}</p>
      </div>
      <form onSubmit={submit} className="flex-1 overflow-y-auto rounded-t-[28px] bg-[color:var(--paper)] px-5 pb-10 pt-3">
        {reg && <>
          <label className="block"><span className="label">Full name</span><div className="relative"><Icon><User size={17} /></Icon><input {...noFill} className="input !pl-10" value={f.fullName} onChange={set('fullName')} placeholder="Juan Dela Cruz" /></div></label>
          <label className="block"><span className="label">Mobile number</span><div className="relative"><Icon><Phone size={17} /></Icon><input {...noFill} className="input !pl-10" inputMode="tel" value={f.mobile} onChange={set('mobile')} placeholder="0917 123 4567" /></div></label>
          <label className="block"><span className="label">Location</span><div className="relative"><Icon><MapPin size={17} /></Icon><input {...noFill} className="input !pl-10" value={f.location} onChange={set('location')} placeholder="Calapan City" /></div></label>
          <label className="block"><span className="label">Complete address</span><div className="relative"><Icon><HomeIcon size={17} /></Icon><input {...noFill} className="input !pl-10" value={f.address} onChange={set('address')} placeholder="House no., street, barangay" /></div></label>
        </>}
        <label className="block"><span className="label">Email</span><div className="relative"><Icon><Mail size={17} /></Icon><input {...noFill} className="input !pl-10" type="text" inputMode="email" value={f.email} onChange={set('email')} placeholder="you@email.com" required /></div></label>
        <label className="block"><span className="label">Password</span><div className="relative"><Icon><Lock size={17} /></Icon>
          <input {...noFill} className={'input !pl-10 !pr-11' + (show ? '' : ' pw-mask')} type="text" value={f.password} onChange={set('password')} placeholder="••••••••" required />
          <button type="button" className="absolute inset-y-0 right-3.5 flex items-center text-black/45" onClick={() => setShow(!show)} aria-label="Show password">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
        {err && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[13px] font-semibold text-red-700">{err}</p>}
        <button className="btn btn-compact mt-5" disabled={busy}>{busy && <Loader2 size={18} className="animate-spin" />}{reg ? 'Register' : 'Login'}</button>
        <p className="mt-4 text-center text-[13px]">{reg ? 'Already have an account?' : 'New here?'} <button type="button" className="font-bold text-gold-dark underline" onClick={onSwitch}>{reg ? 'Login' : 'Create account'}</button></p>
        {!reg && repoIsDemo() && <button type="button" className="mt-4 w-full rounded-xl border border-dashed border-gold p-2 text-[12px] text-[color:var(--muted)]" onClick={() => setF({ ...f, ...DEMO_CLIENT })}>Demo mode: tap to fill demo customer login</button>}
        <AppFooter className="mt-6 text-[color:var(--muted)]" />
      </form>
      {registered && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#2B1408]/65 px-6" role="alertdialog" aria-modal="true" aria-label="Registered">
          <div className="pop w-full max-w-[340px] rounded-3xl bg-white p-6 text-center shadow-2xl">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-green-100 text-green-600"><Check size={34} strokeWidth={3} /></span>
            <h2 className="mt-3 font-display text-[22px] font-bold">Successfully registered!</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-black/70">Welcome to EatMate Bollima, <b>{registered.fullName.split(' ')[0]}</b>. Your account is ready — let’s get you something delicious.</p>
            <button className="btn btn-compact mt-5" onClick={() => { const p = registered; setRegistered(null); setProfile(p); }}>Start ordering</button>
          </div>
        </div>
      )}
      {confirmEmail && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-[#2B1408]/65 px-6" role="alertdialog" aria-modal="true" aria-label="Check your email">
          <div className="pop w-full max-w-[340px] rounded-3xl bg-white p-6 text-center shadow-2xl">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-orange-100 text-gold"><Mail size={30} /></span>
            <h2 className="mt-3 font-display text-[22px] font-bold">Check your email</h2>
            <p className="mt-2 text-[14px] leading-relaxed text-black/70">We sent a confirmation link to <b className="break-all">{confirmEmail}</b>. Tap the link in that email, then come back here and log in.</p>
            <p className="mt-2 text-[12px] text-[color:var(--muted)]">Can’t see it? Check Spam or Promotions.</p>
            <button className="btn btn-compact mt-5" onClick={() => { setConfirmEmail(null); if (reg) onSwitch(); }}>OK, go to Login</button>
          </div>
        </div>
      )}
    </div>
  );
}
function repoIsDemo() { return !import.meta.env.VITE_SUPABASE_URL; }
