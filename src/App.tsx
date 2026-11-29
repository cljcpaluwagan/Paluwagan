import React, { useEffect } from 'react';
import { APP_VERSION, NOT_CONNECTED } from './config';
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
  return <div className="app"><div className="preview-stage"><section className="phone login"><div className="login-form" style={{ margin: 'auto 14px', padding: 18 }}><b className="select-role">Not connected to the database</b><p className="center">This build has no Supabase keys, so it cannot open real data. Add <b>VITE_SUPABASE_URL</b> and <b>VITE_SUPABASE_ANON_KEY</b> as GitHub secrets (Settings → Secrets → Actions), run the build again, then install the new app.</p>
    <p className="center muted">App version: v{APP_VERSION}</p>
    <button onClick={async () => { try { const v = await applyLiveUpdate(true); if (v) return; const u = await checkForUpdate(); if (u) { if (window.confirm(`Version ${u.version} is ready. Download it now?`)) openUrl(u.url); } else alert('No newer build found. Check that the GitHub build finished (green) after you added the secrets.'); } catch (e: any) { alert('Update check failed: ' + (e.message || 'try again')); } }}>Check for updates</button></div></section></div></div>;
}
export default function App() { if (NOT_CONNECTED) return <NotConnected />; return <AppProvider><Shell /></AppProvider>; }
