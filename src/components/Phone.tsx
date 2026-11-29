import React, { useEffect, useState } from 'react';
import { Home, Repeat2, ChartNoAxesColumn, Settings, Menu, Bell, ArrowLeft, House } from 'lucide-react';
import { useApp, Screen } from '../state/AppContext';
import { boxes, unreadCount } from '../lib/inbox';

export function Header({ title, back = false, right = 'bell' }: { title: string; back?: boolean; right?: string }) {
  const { back: goBack, go, user, snap, nameOf } = useApp();
  const [, tick] = useState(0);   // re-count when a message is opened
  useEffect(() => { const f = () => tick(n => n + 1); window.addEventListener('paluwagan-read', f); return () => window.removeEventListener('paluwagan-read', f); }, []);
  const unread = user && snap ? unreadCount(user.id, boxes(user, snap, nameOf).inbox) : 0;
  const target: Screen = right === 'home' ? 'home' : right === 'settings' ? 'settings' : 'messages';
  return (
    <div className="header">
      <span onClick={back ? goBack : () => go('settings')} role="button">{back ? <ArrowLeft /> : <Menu />}</span>
      <b>{title}</b>
      <span onClick={() => go(target)} role="button" style={{ position: 'relative' }}>{right === 'home' ? <House /> : right === 'settings' ? <Settings /> : <Bell />}{right !== 'home' && right !== 'settings' && unread > 0 && <i className="msg-badge" style={{ position: 'absolute', top: -6, right: -8 }}>{unread}</i>}</span>
    </div>
  );
}
export function BottomNav({ active = 0 }: { active?: number }) {
  const { go, user } = useApp();
  const items: { I: typeof Home; t: string; to: Screen }[] = [
    { I: Home, t: 'Home', to: 'home' }, { I: Repeat2, t: 'Collection', to: user?.role === 'MEMBER' ? 'payments' : 'collection' },
    { I: ChartNoAxesColumn, t: 'Report', to: 'reports' }, { I: Settings, t: 'Settings', to: 'settings' },
  ];
  return <nav className="bottom">{items.map(({ I, t, to }, i) => <div className={active === i ? 'selected' : ''} key={t} onClick={() => go(to)} role="button"><I /><small>{t}</small></div>)}</nav>;
}
export function Phone({ children, title, active = 0, back = false, right }: { children: React.ReactNode; title: string; active?: number; back?: boolean; right?: string }) {
  const { toast, busy, brand } = useApp();
  return (
    <section className="phone" style={brand.bg ? { backgroundImage: `linear-gradient(rgba(3,10,35,.55),rgba(3,10,35,.74)), url(${brand.bg})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
      <Header title={title} back={back} right={right} />
      <main className="screen">{children}</main>
      {(toast || busy) && <div className="toast">{busy ? 'Working…' : toast}</div>}
      <BottomNav active={active} />
    </section>
  );
}
export function Card({ children, className = '', onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) { return <div className={'card ' + className} onClick={onClick}>{children}</div>; }
export function Pill({ children, tone = 'green' }: { children: React.ReactNode; tone?: string }) { return <span className={'pill ' + tone}>{children}</span>; }
