import React, { useState } from 'react';
import { LockKeyhole } from 'lucide-react';
import logo from '../assets/logo.png';
import { useApp } from '../state/AppContext';
import { changePassword, changeMyUsername } from '../data/supabaseRepo';
import { passwordIssues } from '../lib/validate';
import { usernameIssue, usernameOf } from '../lib/login';
import { UserRound } from 'lucide-react';

/** Shown right after someone logs in with the Admin's temporary password. Nothing else in the app opens until they choose their own password. */
export default function ChangePassword() {
  const { user, refreshUser, logout, brand } = useApp();
  const [pw, setPw] = useState(''); const [pw2, setPw2] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [uname, setUname] = useState(user ? usernameOf(user) : ''); const [cur, setCur] = useState(user ? usernameOf(user) : '');
  const submit = async () => {
    const issues = passwordIssues(pw);
    if (issues.length) return setErr('Password needs ' + issues.join(', ') + '.');
    if (pw !== pw2) return setErr('The two passwords do not match.');
    const wanted = uname.trim().toLowerCase(), change = wanted !== cur.toLowerCase();
    if (change) { const bad = usernameIssue(wanted); if (bad) return setErr(bad); }
    setErr(''); setBusy(true);
    try { if (change) { await changeMyUsername(wanted); setCur(wanted); } await changePassword(pw); await refreshUser(); } catch (e: any) { setErr(e.message || 'Could not change the password.'); } finally { setBusy(false); }
  };
  return (
    <section className="phone login" style={brand.bg ? { backgroundImage: `linear-gradient(rgba(3,10,35,.55),rgba(3,10,35,.74)), url(${brand.bg})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
      <div className="login-hero small"><img className="login-logo" src={brand.logo || logo} alt="Paluwagan" /></div>
      <div className="login-form scroll">
        <b className="select-role">Choose your new password</b>
        <p className="center">Hello {user?.name}. You signed in with a temporary password from the Admin. Please choose your own password now. You can also pick a username that is easy for you to remember.</p>
        <label><UserRound /><input placeholder="Username (3 to 20 letters or numbers)" autoCapitalize="none" autoCorrect="off" autoComplete="username" value={uname} onChange={e => setUname(e.target.value)} maxLength={20} /></label>
        <label><LockKeyhole /><input placeholder="New password (8+ with a number)" type="password" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} maxLength={72} /></label>
        <label><LockKeyhole /><input placeholder="Repeat new password" type="password" autoComplete="new-password" value={pw2} onChange={e => setPw2(e.target.value)} maxLength={72} onKeyDown={e => e.key === 'Enter' && submit()} /></label>
        {err && <p className="err">{err}</p>}
        <button onClick={submit} disabled={busy}>{busy ? 'Please wait…' : 'Save new password'}</button>
        <a className="link" onClick={logout}>Log out</a>
      </div>
    </section>
  );
}
