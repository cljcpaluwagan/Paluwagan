import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { Snapshot, User } from '../types';
import type { Repo } from '../data/repo';
import { DEMO_MODE, IDLE_MINUTES } from '../config';
import { makeDemoRepo, DEMO_USERS, getDemoUser } from '../data/demoRepo';
import { currentUser, makeSupabaseRepo, signOut } from '../data/supabaseRepo';
import { todayISO } from '../lib/dates';
import { Capacitor } from '@capacitor/core';

export type Screen = 'login' | 'register' | 'pending' | 'home' | 'payments' | 'collection' | 'schedule' | 'reports' | 'messages' | 'settings' | 'payoutSettings' | 'cycle' | 'members' | 'branding' | 'profile' | 'users' | 'payproof' | 'approvals' | 'archive' | 'handover' | 'logins';
interface Ctx {
  brand: { logo: string | null; bg: string | null };
  user: User | null; snap: Snapshot | null; screen: Screen; today: string; busy: boolean; toast: string;
  repo: Repo | null;
  go(s: Screen, reset?: boolean): void; back(): void;
  login(u: User): Promise<void>; logout(): Promise<void>; refreshUser(): Promise<User | null>;
  run(fn: (r: Repo) => Promise<void>, okMsg?: string): Promise<boolean>;
  notify(m: string): void; reload(): Promise<void>; nameOf(id: string): string;
}
const NAVKEY = 'paluwagan-nav';
const ALL: Screen[] = ['home', 'payments', 'collection', 'schedule', 'reports', 'messages', 'settings', 'payoutSettings', 'cycle', 'members', 'branding', 'profile', 'users', 'payproof', 'approvals', 'archive', 'handover', 'logins'];
/** The screens the person had open last time, so the app comes back where they left off (never login / register / pending). */
const readNav = (): Screen[] => { try { const a = JSON.parse(localStorage.getItem(NAVKEY) || '[]'); return Array.isArray(a) ? a.filter((x: Screen) => ALL.includes(x)).slice(-30) : []; } catch { return []; } };
const BKEY = 'paluwagan-branding';
const readBrand = (): { logo: string | null; bg: string | null } => { try { return JSON.parse(localStorage.getItem(BKEY) || '') || { logo: null, bg: null }; } catch { return { logo: null, bg: null }; } };
const C = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(C);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [stack, setStack] = useState<Screen[]>(['login']);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const [today, setToday] = useState(todayISO());
  const [brand, setBrand] = useState(readBrand);
  const repo = useRef<Repo | null>(null);
  const timer = useRef<number>();
  const lastActive = useRef(Date.now());
  const stackRef = useRef<Screen[]>(stack); stackRef.current = stack;
  const userRef = useRef<User | null>(user); userRef.current = user;

  const notify = useCallback((m: string) => { setToast(m); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setToast(''), 3800); }, []);
  const reload = useCallback(async () => {
    if (!repo.current) return;
    try {
      const s = await repo.current.load(); setSnap(s); setToday(todayISO());
      const b = { logo: s.logo ?? null, bg: s.background ?? null }; setBrand(b);
      try { localStorage.setItem(BKEY, JSON.stringify(b)); } catch { /* too big or blocked: ignore */ }
    } catch (e: any) { notify(e.message || 'Could not load data'); }
  }, [notify]);

  const login = useCallback(async (u: User) => {
    repo.current = DEMO_MODE ? makeDemoRepo(u) : makeSupabaseRepo(u);
    lastActive.current = Date.now();
    setUser(u); setStack([u.approved ? 'home' : 'pending']);
    if (DEMO_MODE) try { localStorage.setItem('paluwagan-demo-user', u.id); } catch { /* ignore */ }
    if (u.approved) await reload();     // a member who is not approved yet gets no data at all (the database refuses it too)
  }, [reload]);
  const logout = useCallback(async () => {
    try { if (!DEMO_MODE) await signOut(); } catch { /* offline: still clear this device */ }
    try { localStorage.removeItem('paluwagan-demo-user'); localStorage.removeItem(NAVKEY); } catch { /* ignore */ }
    repo.current = null; setUser(null); setSnap(null); setStack(['login']);
  }, []);
  /** Re-reads the account (name, role, approval) from the server. Moves a member from "waiting" to the app once approved. */
  const refreshUser = useCallback(async () => {
    if (!user) return null;
    try {
      const u = DEMO_MODE ? getDemoUser(user.id) : await currentUser();
      if (!u) return null;
      setUser(u);
      if ((u.approved && !user.approved) || u.role !== user.role) { repo.current = DEMO_MODE ? makeDemoRepo(u) : makeSupabaseRepo(u); setStack(['home']); await reload(); }   // approved, or the role changed (turn over): start again at Home with the new role
      return u;
    } catch { return null; }
  }, [user, reload]);

  useEffect(() => { // restore session
    (async () => {
      try {
        let u: User | null = null;
        if (DEMO_MODE) { const id = localStorage.getItem('paluwagan-demo-user'); u = id ? getDemoUser(id) : null; }
        else u = await currentUser();
        if (!u) return;
        const saved = readNav(); await login(u);
        if (u.approved && saved.length) setStack(saved);   // back to the last screen / tab that was open
      } catch { /* not signed in */ }
    })();
  }, [login]);
  /** Someone else may have changed this account (Admin gave a new role, or a temporary password). Pick that up without a new login. */
  const syncUser = useCallback(async () => {
    const cur = userRef.current; if (DEMO_MODE || !cur || !cur.approved) return;
    try {
      const u = await currentUser(); if (u.id !== cur.id) return;
      if (u.role !== cur.role || u.memberId !== cur.memberId || !!u.mustChange !== !!cur.mustChange) {
        setUser(u);
        if (u.role !== cur.role) { repo.current = makeSupabaseRepo(u); setStack(['home']); notify(`Your role is now ${u.role[0] + u.role.slice(1).toLowerCase()}.`); await reload(); }
      }
    } catch { /* offline: next time */ }
  }, [reload, notify]);
  useEffect(() => { // keep dates/status fresh
    const t = window.setInterval(() => { reload(); syncUser(); }, 60000); const v = () => { if (!document.hidden) { reload(); syncUser(); } };
    document.addEventListener('visibilitychange', v); return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [reload, syncUser]);
  useEffect(() => { // automatic sign-out after IDLE_MINUTES without a touch, also after the app sat in the background
    if (!user) return;
    const limit = IDLE_MINUTES * 60000;
    const bump = () => { lastActive.current = Date.now(); };
    const check = () => { if (Date.now() - lastActive.current > limit) { logout().then(() => notify('Signed out because the app was idle. Please log in again.')); } };
    const ev = ['touchstart', 'click', 'keydown', 'scroll'];
    ev.forEach(e => window.addEventListener(e, bump, { passive: true }));
    const t = window.setInterval(check, 15000);
    const v = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', v);
    return () => { ev.forEach(e => window.removeEventListener(e, bump)); window.clearInterval(t); document.removeEventListener('visibilitychange', v); };
  }, [user, logout, notify]);

  const run: Ctx['run'] = useCallback(async (fn, okMsg) => {
    if (!repo.current) return false;
    setBusy(true);
    try { await fn(repo.current); await reload(); if (okMsg) notify(okMsg); return true; }
    catch (e: any) { notify(e.message || 'Something went wrong'); return false; }
    finally { setBusy(false); }
  }, [reload, notify]);

  useEffect(() => { if (user?.approved) try { localStorage.setItem(NAVKEY, JSON.stringify(stack.slice(-30))); } catch { /* ignore */ } }, [stack, user]);
  const go = useCallback((s: Screen, reset = false) => setStack(st => (reset ? [s] : st[st.length - 1] === s ? st : [...st, s].slice(-30))), []);
  const back = useCallback(() => setStack(st => (st.length > 1 ? st.slice(0, -1) : [user ? 'home' : 'login'])), [user]);
  useEffect(() => { // phone's Back button: go to the screen / tab opened before this one; only leave the app from Home
    if (!Capacitor.isNativePlatform()) return;
    let dead = false, handle: { remove: () => void } | undefined;
    import('@capacitor/app').then(({ App }) => App.addListener('backButton', () => {
      const st = stackRef.current, root = userRef.current ? 'home' : 'login';
      if (st.length > 1 || st[0] !== root) back(); else App.exitApp();
    }).then(h => { if (dead) h.remove(); else handle = h; })).catch(() => { /* browser */ });
    return () => { dead = true; handle?.remove(); };
  }, [back]);
  const nameOf = useCallback((id: string) => snap?.members.find(m => m.id === id)?.name ?? 'Unknown member', [snap]);

  return <C.Provider value={{ brand, user, snap, screen: stack[stack.length - 1], today, busy, toast, repo: repo.current, go, back, login, logout, refreshUser, run, notify, reload, nameOf }}>{children}</C.Provider>;
}
