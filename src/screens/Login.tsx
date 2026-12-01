import React, { useEffect, useState } from 'react';
import { UserRound, LockKeyhole, Eye } from 'lucide-react';
import logo from '../assets/logo.png';
import { useApp } from '../state/AppContext';
import { APP_VERSION, DEVELOPER_CREDIT } from '../config';
import { applyPendingNow, checkNow } from '../lib/liveUpdate';
import { openUrl, fetchRelease } from '../lib/updateCheck';
import { downloadLinks } from '../lib/share';
import { Capacitor } from '@capacitor/core';
import { Download, X, RefreshCw } from 'lucide-react';
import UpdateProgress from '../components/UpdateProgress';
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
  // Automatically detect a newer release on app startup and open the update notice.
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let active = true;
    fetchRelease().then(({ release }) => {
      if (active && release && release.build > APP_BUILD) setUpdateInfo({ version: release.version, url: release.apkUrl, notes: release.notes || '' });
    }).catch(() => {});
    return () => { active = false; };
  }, []);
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
  const [updateProgress, setUpdateProgress] = useState<{ percent: number; status: string; version?: string } | null>(null);
  const [updateInfo, setUpdateInfo] = useState<{ version: string; url: string; notes: string } | null>(null);
  /** Works before login, so a phone stuck on an old version can still get the new one. */
  const update = async () => {
    if (checking) return; setChecking(true);
    try {
      const r = await checkNow((percent, status) => setUpdateProgress({ percent, status: status || 'Downloading update…' }));
      if (r.kind === 'updating') { setUpdateProgress({ percent: 100, status: 'Update downloaded. Applying now…', version: r.version }); return; }
      if (r.kind === 'error') { setUpdateProgress(null); notify(r.message); return; }
      if (r.kind === 'current') { setUpdateProgress(null); notify(`You're up to date (v${APP_VERSION}).`); return; }
      setUpdateProgress(null);
      setUpdateInfo({ version: r.info.version, url: r.info.url, notes: r.info.notes || '' });
    } catch (e: any) { setUpdateProgress(null); notify('Update check failed: ' + (e.message || 'try again')); } finally { setChecking(false); }
  };
  /** Update Now: use the existing live-update path first; if an APK is required, open its release download. */
  const startUpdate = async () => {
    if (checking) return; setChecking(true);
    try {
      setUpdateProgress({ percent: 0, status: 'Preparing update…', version: updateInfo?.version });
      const r = await checkNow((percent, status) => setUpdateProgress({ percent, status: status || 'Downloading update…', version: updateInfo?.version }));
      if (r.kind === 'updating') { setUpdateProgress({ percent: 100, status: 'Update downloaded. Applying now…', version: r.version }); return; }
      if (r.kind === 'error') { setUpdateProgress(null); notify(r.message); return; }
      if (r.kind === 'current') { setUpdateProgress(null); notify(`You're up to date (v${APP_VERSION}).`); return; }
      setUpdateProgress(null);
      await openUrl(r.info.url);
    } catch (e: any) { setUpdateProgress(null); notify('Update failed: ' + (e.message || 'try again')); }
    finally { setChecking(false); }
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
        {!Capacitor.isNativePlatform() && dl.android && <div className="login-dl">{dl.android && <a className="dl-btn" href={dl.android}><Download size={16} /> Download for Android</a>}</div>}
        {toast && <p className="center muted">{toast}</p>}
        <footer>{DEVELOPER_CREDIT}</footer>
      </div>
      {updateProgress && <UpdateProgress percent={updateProgress.percent} status={updateProgress.status} version={updateProgress.version} />}
      {updateInfo && <div className="update-modal-back" role="dialog" aria-modal="true" aria-labelledby="update-title">
        <div className="update-modal">
          <button className="update-modal-close" aria-label="Close update notice" onClick={() => setUpdateInfo(null)}><X size={22}/></button>
          <div className="update-modal-icon"><RefreshCw size={34}/></div>
          <h2 id="update-title">New System Update Available</h2>
          <p>A newer version of Paluwagan is available. For the best experience, please update now.</p>
          <div className="update-version-row"><div><small>Current Version</small><strong>v{APP_VERSION}</strong></div><span/><div><small>Latest Version</small><strong className="latest-version">v{updateInfo.version}</strong></div></div>
          {updateInfo.notes && <div className="update-notes">{updateInfo.notes}</div>}
          <button className="update-now-button" onClick={() => { setUpdateInfo(null); startUpdate(); }}><Download size={20}/> Update Now</button>
        </div>
      </div>}
    </section>
  );
}
