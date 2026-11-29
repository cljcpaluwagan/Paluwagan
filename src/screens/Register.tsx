import React, { useState } from 'react';
import { UserRound, Phone as PhoneIcon, LockKeyhole } from 'lucide-react';
import logo from '../assets/logo.png';
import { useApp } from '../state/AppContext';
import { DEMO_MODE } from '../config';
import { demoRegister } from '../data/demoRepo';
import { currentUser, signUp } from '../data/supabaseRepo';
import { clean, passwordIssues, validName } from '../lib/validate';
import { loginId, normalizeMobile } from '../lib/login';

export default function Register() {
  const { back, login, brand } = useApp();
  const [f, setF] = useState({ name: '', phone: '', pw: '', pw2: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async () => {
    const name = clean(f.name); const issues = passwordIssues(f.pw);
    if (!validName(name)) return setErr('Enter your full name (2 to 80 letters).');
    const mobile = normalizeMobile(f.phone), email = loginId(f.phone); if (!mobile || !email) return setErr('Enter your mobile number, like 09XX XXX XXXX. You will log in with it.');
    if (issues.length) return setErr('Password needs ' + issues.join(', ') + '.');
    if (f.pw !== f.pw2) return setErr('The two passwords do not match.');
    setErr(''); setBusy(true);
    try {
      if (DEMO_MODE) { demoRegister({ name, phone: mobile, email }); setDone('Demo registration sent. Log in as Admin or Cashier, then open Settings → Members to approve it.'); return; }
      const r = await signUp({ email, password: f.pw, name, phone: mobile });
      if (!r.needsConfirm) { await login(await currentUser()); return; }
      setDone('Registration sent. The Admin or Cashier will approve your membership, then log in with your mobile number and password.');
    } catch (e: any) { setErr(e.message || 'Could not create the account.'); } finally { setBusy(false); }
  };
  return (
    <section className="phone login" style={brand.bg ? { backgroundImage: `linear-gradient(rgba(3,10,35,.55),rgba(3,10,35,.74)), url(${brand.bg})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
      <div className="login-hero small"><img className="login-logo" src={brand.logo || logo} alt="Paluwagan" /></div>
      <div className="login-form scroll">
        {done ? <><b>Registration sent</b><p className="center">{done}</p><button onClick={back}>Back to login</button></> : <>
          <b className="select-role">Create your account</b>
          <label><UserRound /><input placeholder="Full name" autoComplete="name" value={f.name} onChange={set('name')} maxLength={80} /></label>
          <label><PhoneIcon /><input placeholder="Mobile number (you log in with this)" inputMode="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} maxLength={20} /></label>
          <label><LockKeyhole /><input placeholder="Password (8+ with a number)" type="password" autoComplete="new-password" value={f.pw} onChange={set('pw')} maxLength={72} /></label>
          <label><LockKeyhole /><input placeholder="Repeat password" type="password" autoComplete="new-password" value={f.pw2} onChange={set('pw2')} maxLength={72} onKeyDown={e => e.key === 'Enter' && submit()} /></label>
          {err && <p className="err">{err}</p>}
          <button onClick={submit} disabled={busy}>{busy ? 'Please wait…' : 'Register'}</button>
          <a className="link" onClick={back}>I already have an account</a>
          <small className="center muted">After you register, the Admin or Cashier must approve you before you can see any data.</small></>}
      </div>
    </section>
  );
}
