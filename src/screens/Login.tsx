import React, { useEffect, useState } from 'react';
import { UserRound, LockKeyhole, Eye } from 'lucide-react';
import logo from '../assets/logo.png';
import { useApp } from '../state/AppContext';
import { APP_VERSION, DEVELOPER_CREDIT } from '../config';
import { applyPendingNow, checkNow } from '../lib/liveUpdate';
import { openUrl } from '../lib/updateCheck';
import { downloadLinks } from '../lib/share';
import { Capacitor } from '@capacitor/core';
import { Download } from 'lucide-react';
import { requestPasswordReset, signIn } from '../data/supabaseRepo';
import { fresh, loadLock, onFail, remainingSeconds, saveLock } from '../lib/throttle';
import { loginId } from '../lib/login';

export default function Login() {
  const { login, notify, toast, brand, go } = useApp();
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [show, setShow] = useState(false); const [busy, setBusy] = useState(false);
  const [lock, setLock] = useState(loadLock()); const [now, setNow] = useState(Date.now());
  const dl = downloadLinks();
  const wait = remainingSeconds(lock, now);
  useEffect(() => { if (wait <= 0) return; const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, [wait]);

  useEffect(() => { applyPendingNow(); }, []);   // an update downloaded in the background is switched on here, before anyone logs in
  const submit = async () => {
    if (busy) return;
    if (remainingSeconds(lock, Date.now()) > 0) return;
    if (!loginId(email) || !pw) { notify('Enter your username and password.'); return; }
    setBusy(true);
    try {
      const u = await signIn(loginId(email)!, pw);
      setLock(fresh()); saveLock(fresh()); setPw('');
      await login(u);
    } catch (e: any) {
      const l = onFail(lock, Date.now()); setLock(l); saveLock(l); setNow(Date.now());
      notify(e.message || 'Login failed');
    } finally { setBusy(false); }
  };
  const [asked, setAsked] = useState(false); const [checking, setChecking] = useState(false);
  /** Works before login, so a phone stuck on an old version can still get the new one. */
  const update = async () => {
    if (checking) return; setChecking(true);
    try {
      const r = await checkNow();
      if (r.kind === 'updating') { notify(`Updating to v${r.version}…`); return; }
      if (r.kind === 'error') { notify(r.message); return; }
      if (r.kind === 'current') { notify(`You're up to date (v${APP_VERSION}).`); return; }
      if (window.confirm(`Version ${r.info.version} is ready. Download it now?`)) openUrl(r.info.url);
    } catch (e: any) { notify('Update check failed: ' + (e.message || 'try again')); } finally { setChecking(false); }
  };
  /** Reset button: asks the Admin for a temporary password. The Admin sends it to the member (message / WhatsApp). */
  const forgot = async () => {
    const id = loginId(email); if (!id) { notify('Type your username above first, then tap Request password reset.'); return; }
    setBusy(true);
    try { await requestPasswordReset(id); setAsked(true); notify('Request sent to the Admin. They will send you a temporary password.'); }
    catch { notify('Could not send the request. Check your internet and try again.'); } finally { setBusy(false); }
  };
  return (
    <section className="phone login" style={brand.bg ? { backgroundImage: `linear-gradient(rgba(3,10,35,.55),rgba(3,10,35,.74)), url(${brand.bg})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
      <div className="login-hero"><img className="login-logo" src={brand.logo || logo} alt="Paluwagan" /></div>
      <div className="login-form login-main">
        <label><UserRound /><input type="text" inputMode="text" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="Username" value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label><LockKeyhole /><input type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Password" value={pw} onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && submit()} /><Eye className="eye" onClick={() => setShow(!show)} /></label>
        <a onClick={forgot}>{asked ? 'Request sent ✓ The Admin will give you a temporary password' : 'Forgot Password? Request reset'}</a>
        <button onClick={submit} disabled={busy || wait > 0}>{wait > 0 ? `Too many tries. Wait ${wait}s` : busy ? 'Please wait…' : 'Login'}</button>
        <a className="link" onClick={() => go('register')}>New here? Create an account</a>
        <a className="link" onClick={update}>{checking ? 'Checking…' : `Check for updates · v${APP_VERSION}`}</a>
        {!Capacitor.isNativePlatform() && (dl.android || dl.ios) && <div className="login-dl">{dl.android && <a className="dl-btn" href={dl.android}><Download size={16} /> Download for Android</a>}{dl.ios && <a className="dl-btn" href={dl.ios} target="_blank" rel="noreferrer"><Download size={16} /> Get for iPhone</a>}</div>}
        {toast && <p className="center muted">{toast}</p>}
        <footer>{DEVELOPER_CREDIT}</footer>
      </div>
    </section>
  );
}
