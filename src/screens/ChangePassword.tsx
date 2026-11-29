import React, { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import logo from '../assets/logo.png';
import { useApp } from '../state/AppContext';
import { changePassword } from '../data/supabaseRepo';
import { passwordIssues } from '../lib/validate';

/** Shown right after someone logs in with the Admin's temporary password. Nothing else in the app opens until they choose their own password. */
export default function ChangePassword() {
  const { user, refreshUser, logout, brand } = useApp();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const submit = async () => {
    const issues = passwordIssues(pw);
    if (issues.length) return setErr('Password needs ' + issues.join(', ') + '.');
    if (pw !== pw2) return setErr('The two passwords do not match.');
    setErr(''); setBusy(true);
    try { await changePassword(pw); await refreshUser(); } catch (e: any) { setErr(e.message || 'Could not change the password.'); } finally { setBusy(false); }
  };
  return (
    <section className="phone login" style={brand.bg ? { backgroundImage: `linear-gradient(rgba(3,10,35,.55),rgba(3,10,35,.74)), url(${brand.bg})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
      <div className="login-hero small"><img className="login-logo" src={brand.logo || logo} alt="Paluwagan" /></div>
      <div className="login-form scroll">
        <b className="select-role">Choose your new password</b>
        <p className="center">Hello {user?.name}. You signed in with a temporary password from the Admin. Please choose your own password now.</p>
        <label><LockKeyhole /><input placeholder="New password (8+ with a number)" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} maxLength={72} /></label>
        <label><LockKeyhole /><input placeholder="Repeat new password" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} maxLength={72} onKeyDown={e => e.key === 'Enter' && submit()} /></label>
        {err && <p className="err">{err}</p>}
        <button onClick={submit} disabled={busy}>{busy ? 'Please wait…' : 'Save new password'}</button>
        <a className="link" onClick={logout}>Log out</a>
      </div>
    </section>
  );
}
