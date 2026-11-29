import React, { useEffect } from 'react';
import { liveUpdateReady } from './lib/liveUpdate';
import { AppProvider, useApp, Screen } from './state/AppContext';
import UpdateBanner from './components/UpdateBanner';
import { applyTheme, getTheme } from './lib/theme';
import Login from './screens/Login'; import Register from './screens/Register'; import Pending from './screens/Pending'; import Home from './screens/Home'; import Payments from './screens/Payments'; import Collection from './screens/Collection';
import Schedule from './screens/Schedule'; import Reports from './screens/Reports'; import Messages from './screens/Messages'; import Settings from './screens/Settings';
import PayoutSettings from './screens/PayoutSettings'; import Cycle from './screens/Cycle'; import Members from './screens/Members'; import Branding from './screens/Branding';
import Handover from './screens/Handover'; import ChangePassword from './screens/ChangePassword';
import Profile from './screens/Profile'; import Users from './screens/Users'; import PayProof from './screens/PayProof'; import Approvals from './screens/Approvals'; import ArchiveMembers from './screens/ArchiveMembers';

applyTheme(getTheme());   // before first paint
const SCREENS: Record<Screen, React.ComponentType> = { login: Login, register: Register, pending: Pending, home: Home, payments: Payments, collection: Collection, schedule: Schedule, reports: Reports, messages: Messages, settings: Settings, payoutSettings: PayoutSettings, cycle: Cycle, members: Members, branding: Branding, profile: Profile, users: Users, payproof: PayProof, approvals: Approvals, archive: ArchiveMembers, handover: Handover };
function Shell() {
  const { screen, user, snap } = useApp();
  useEffect(() => { liveUpdateReady(); }, []);
  const S: React.ComponentType = user?.mustChange ? ChangePassword : !user ? (screen === 'register' ? Register : Login) : !user.approved ? Pending : SCREENS[screen];   // not signed in or not approved: nothing else is reachable
  const loading = !!user && user.approved && !snap;
  return <div className="app"><UpdateBanner /><div className="preview-stage">{loading ? <div className="phone"><p className="center muted" style={{ margin: 'auto' }}>Loading…</p></div> : <S />}</div></div>;
}
export default function App() { return <AppProvider><Shell /></AppProvider>; }
