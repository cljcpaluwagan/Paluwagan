import React, { useEffect } from 'react';
import { APP_VERSION, NOT_CONNECTED } from './config';
import { DEFAULT_SUPABASE_URL } from './connection';
import { applyLiveUpdate } from './lib/liveUpdate'; import { checkForUpdate, openUrl } from './lib/updateCheck';
import { liveUpdateReady } from './lib/liveUpdate';
import { AppProvider, useApp, Screen } from './state/AppContext';
import UpdateBanner from './components/UpdateBanner';
import { applyTheme, getTheme } from './lib/theme';
import Login from './screens/Login'; import Register from './screens/Register'; import Pending from './screens/Pending'; import Home from './screens/Home'; import Payments from './screens/Payments'; import Collection from './screens/Collection';
import Schedule from './screens/Schedule'; import Reports from './screens/Reports'; import Messages from './screens/Messages'; import Settings from './screens/Settings';
import PayoutSettings from './screens/PayoutSettings'; import Cycle from './screens/Cycle'; import Members from './screens/Members'; import Branding from './screens/Branding';
import Handover from './screens/Handover'; import Logins from './screens/Logins'; import ChangePassword from './screens/ChangePassword';
import Profile from './screens/Profile'; import Users from './screens/Users'; import PayProof from './screens/PayProof'; import Approvals from './screens/Approvals'; import ArchiveMembers from './screens/ArchiveMembers';

applyTheme(getTheme());   // before first paint
const SCREENS: Record<Screen, React.ComponentType> = { login: Login, register: Register, pending: Pending, home: Home, payments: Payments, collection: Collection, schedule: Schedule, reports: Reports, messages: Messages, settings: Settings, payoutSettings: PayoutSettings, cycle: Cycle, members: Members, branding: Branding, profile: Profile, users: Users, payproof: PayProof, approvals: Approvals, archive: ArchiveMembers, handover: Handover, logins: Logins };
function Shell() {
  const { screen, user, snap } = useApp();
  useEffect(() => { liveUpdateReady(); }, []);
  const S: React.ComponentType = user?.mustChange ? ChangePassword : !user ? (screen === 'register' ? Register : Login) : !user.approved ? Pending : SCREENS[screen];   // not signed in or not approved: nothing else is reachable
  const loading = !!user && user.approved && !snap;
  return <div className="app"><UpdateBanner /><div className="preview-stage">{loading ? <div className="phone"><p className="center muted" style={{ margin: 'auto' }}>Loading…</p></div> : <S />}</div></div>;
}
function NotConnected() {
  const [url, setUrl] = React.useState(DEFAULT_SUPABASE_URL); const [key, setKey] = React.useState(''); const [err, setErr] = React.useState('');
  const save = () => {
    const u = url.trim().replace(/\/+$/, ''), k = key.trim().replace(/\s+/g, '');
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(u)) return setErr('The address must look like https://xxxx.supabase.co');
    if (/service_role|^sb_secret_/i.test(k)) return setErr('That is a SECRET key. Use the anon key (eyJ…) or the publishable key (sb_publishable_…).');
    if (!(/^eyJ[\w-]+\.[\w-]+\.[\w-]+$/.test(k) || /^sb_publishable_[\w-]{20,}$/.test(k))) return setErr('That key looks incomplete. Copy the whole publishable key (sb_publishable_…) or the anon key (eyJ…).');
    try { localStorage.setItem('paluwagan-connection', JSON.stringify({ url: u, key: k })); } catch { return setErr('Could not save on this phone.'); }
    window.location.reload();
  };
  return <div className="app"><div className="preview-stage"><section className="phone login"><div className="login-form scroll" style={{ margin: 'auto 14px', padding: 18 }}>
    <b className="select-role">Connect to the database</b>
    <p className="center">Paste the two values from Supabase → Project Settings. This is saved only on this phone.</p>
    <label><input placeholder="Project URL  https://xxxx.supabase.co" autoCapitalize="none" autoCorrect="off" value={url} onChange={e => setUrl(e.target.value)} /></label>
    <label><input placeholder="Publishable key (sb_publishable_…) or anon key (eyJ…)" autoCapitalize="none" autoCorrect="off" value={key} onChange={e => setKey(e.target.value)} /></label>
    {err && <p className="err">{err}</p>}
    <button onClick={save}>Save and connect</button>
    <p className="center muted">App version: v{APP_VERSION}</p>
    <button onClick={async () => { try { const v = await applyLiveUpdate(true); if (v) return; const u = await checkForUpdate(); if (u) { if (window.confirm(`Version ${u.version} is ready. Download it now?`)) openUrl(u.url); } else alert('No newer build found.'); } catch (e: any) { alert('Update check failed: ' + (e.message || 'try again')); } }}>Check for updates</button>
  </div></section></div></div>;
}
export default function App() { if (NOT_CONNECTED) return <NotConnected />; return <AppProvider><Shell /></AppProvider>; }
