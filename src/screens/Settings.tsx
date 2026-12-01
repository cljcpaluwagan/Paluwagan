import React, { useState } from 'react';
import { applyTheme, getTheme, Theme } from '../lib/theme';
import { ChevronRight, LogOut, Users, Bell, Smartphone, Info, CalendarCog, ClipboardList, Building2, Image as ImageIcon, UserRound, ShieldCheck, Archive, ArrowRightLeft, KeyRound, Download } from 'lucide-react';
import { Phone, Card } from '../components/Phone';
import logo from '../assets/logo.png';
import { useApp, Screen } from '../state/AppContext';
import { can } from '../lib/permissions';
import { APP_VERSION, DEVELOPER_CREDIT } from '../config';
import { openUrl } from '../lib/updateCheck';
import { checkNow } from '../lib/liveUpdate';
import UpdateProgress from '../components/UpdateProgress';


export default function Settings() {
  const { user, snap, go, logout, run, notify, brand } = useApp();
  const [updateProgress, setUpdateProgress] = useState<{ percent: number; status: string; version?: string } | null>(null);
  const [theme, setTheme] = useState<Theme>(getTheme());
  if (!user || !snap) return null;
  const staff = can(user.role, 'member.manage');
  const editTitle = () => { const t = window.prompt('Group / app title', snap.title); if (t && t.trim()) run(r => r.setTitle(t), 'Title updated'); };
  const update = async () => {
    try {
    const r = await checkNow((percent, status) => setUpdateProgress({ percent, status: status || 'Downloading update…' }));
    if (r.kind === 'updating') { setUpdateProgress({ percent: 100, status: 'Update downloaded. Applying now…', version: r.version }); return; }
    if (r.kind === 'error') { setUpdateProgress(null); return notify(r.message); }
    if (r.kind === 'current') { setUpdateProgress(null); return notify(`You're up to date (v${APP_VERSION}).`); }
    setUpdateProgress(null);
    if (window.confirm(`Version ${r.info.version} needs a quick reinstall. Open the download page now?`)) openUrl(r.info.url);
    } catch (e: any) { setUpdateProgress(null); notify(e?.message || 'Update check failed. Try again.'); }
  };
  const rows: [typeof Users, string, () => void, boolean][] = [
    [UserRound, 'My Profile', () => go('profile'), true],
    [ShieldCheck, 'Users & Roles', () => go('users'), can(user.role, 'users.manage')],
    [KeyRound, 'Member logins (username & password)', () => go('logins'), can(user.role, 'users.manage')],
    [ArrowRightLeft, 'Turn over / Appoint Cashier or Admin', () => go('handover'), can(user.role, 'staff.handover')],
    [Download, 'Download links & QR', () => go('applinks'), staff],
    [Building2, 'Group Information', editTitle, can(user.role, 'settings.general')],            // Admin only
    [ImageIcon, 'Logo & Background', () => go('branding'), can(user.role, 'settings.general')],      // Admin only
    [CalendarCog, 'Payout Settings', () => go('payoutSettings'), staff],                           // Cashier full access, Admin read
    [ClipboardList, 'Cycle Management', () => go('cycle'), staff],
    [Users, 'Members', () => go('members'), staff],
    [Archive, 'Archive Members', () => go('archive'), staff],
    [CalendarCog, 'My Payout Schedule', () => go('schedule'), !staff],
    [Bell, 'Notification Settings', () => notify(`Reminders are set per cycle in Payout Settings.`), true],
    [Smartphone, `App Version v${APP_VERSION} · Check for updates`, update, true],
    [Info, 'About Application', () => notify(`Paluwagan v${APP_VERSION} · ${DEVELOPER_CREDIT}`), true],
  ];
  return (
    <>
    {updateProgress && <UpdateProgress percent={updateProgress.percent} status={updateProgress.status} version={updateProgress.version} />}
    <Phone title="Settings" active={3} back right="settings">
      <Card className="group"><img className="group-pic" src={brand.logo || logo} alt="Paluwagan" /><div><b>{snap.title}</b><small>Faith • Unity • Sharing</small></div><ChevronRight /></Card>
      <Card className="settings-list">{rows.filter(r => r[3]).map(([I, t, fn]) => <div className="setting-row" key={t} onClick={fn} role="button"><I /><b>{t}</b><ChevronRight /></div>)}</Card>
      <Card className="seg-card"><b>Theme</b><div className="seg">{(['dark', 'light'] as Theme[]).map(t => <button key={t} className={theme === t ? 'on' : ''} onClick={() => { applyTheme(t); setTheme(t); }}>{t === 'dark' ? 'Dark Blue' : 'Blue & White'}</button>)}</div></Card>
      <button className="logout" onClick={logout}><LogOut /> Log Out</button>
      <p className="center muted version">{DEVELOPER_CREDIT}</p>
    </Phone>
    </>
  );
}
