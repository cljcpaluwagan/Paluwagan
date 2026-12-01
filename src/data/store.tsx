import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Order, OrderDraft, Profile, Repo, Snapshot } from '../types';
import { repo } from './repo';
import { idbDel, idbEntries, idbGet, idbPut } from '../lib/idb';
import { commitMedia, flushUploads } from '../lib/media';
import { errMsg } from '../lib/format';
import { FALLBACK_UPLOAD_MB } from '../env';
import { STATUS_LABEL } from '../ui/Anim';

const EMPTY: Snapshot = { menu: [], ingredients: [], recipes: [], expenses: [], orders: [], customers: [], messages: [], settings: { businessName: 'EatMate Bollima', gcashNumber: '', defaultCapacity: 5, deliveryFee: 30, targetMarginPct: 60, maxUploadMb: FALLBACK_UPLOAD_MB, bannerPath: null, bannerTitle: 'Delicious Food Delivered to You!', bannerSubtitle: 'Good Food. Good Mood.', deliveredBannerPath: null, chefPath: null, payCashEnabled: true, payGcashEnabled: true, gcashName: '', gcashQr: '' }, feedback: [] };
export interface Toast { id: number; text: string; kind: 'ok' | 'err' | 'info' }
interface Draft { draft: OrderDraft; at: number; total: number; summary: string; customerId: string }

interface Ctx {
  repo: Repo; ready: boolean; profile: Profile | null; snap: Snapshot; online: boolean; stale: boolean; drafts: Draft[]; toasts: Toast[];
  setProfile(p: Profile | null): void; refresh(): Promise<void>; toast(text: string, kind?: Toast['kind']): void;
  submitOrder(d: OrderDraft, summary: string, total: number): Promise<Order | null>;
  unread(thread: string): number; totalUnread: number; markRead(thread: string): void; setViewing(thread: string | null): void;
  signOut(): Promise<void>; run<T>(fn: () => Promise<T>, okText?: string): Promise<T | undefined>;
}
const C = createContext<Ctx>(null as unknown as Ctx);
export const useApp = () => useContext(C);
const isNetwork = (e: unknown) => /No internet/.test(errMsg(e)) || (typeof navigator !== 'undefined' && !navigator.onLine);

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [stale, setStale] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [readMap, setReadMap] = useState<Record<string, string>>({});
  const seq = useRef(0); const snapRef = useRef<Snapshot>(EMPTY); const viewing = useRef<string | null>(null);
  const seenMsgs = useRef<Set<string> | null>(null); const seenOrders = useRef<Map<string, string> | null>(null);
  const profRef = useRef<Profile | null>(null); const readMapRef = useRef<Record<string, string>>({});
  profRef.current = profile; snapRef.current = snap; readMapRef.current = readMap;

  const toast = useCallback((text: string, kind: Toast['kind'] = 'info') => {
    const id = ++seq.current; setToasts(t => [...t, { id, text, kind }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), kind === 'err' ? 5200 : 3200);
  }, []);

  const refresh = useCallback(async () => {
    const p = profRef.current; if (!p) return;
    try { const s = await repo.load(p); setSnap(s); setStale(false); setLoaded(true); void idbPut('kv', 'snap:' + p.id, s); }
    catch { const c = await idbGet<Snapshot>('kv', 'snap:' + p.id); if (c) { setSnap(c); setStale(true); } }
  }, []);

  const loadDrafts = useCallback(async () => {
    const all = (await idbEntries<Draft>('outbox')).filter(e => e.key.startsWith('draft:')).map(e => e.value);
    setDrafts(all.filter(d => d.customerId === profRef.current?.id));
  }, []);

  const flushDrafts = useCallback(async () => {
    for (const { key, value } of await idbEntries<Draft>('outbox')) {
      if (!key.startsWith('draft:') || value.customerId !== profRef.current?.id) continue;
      try {
        if (value.draft.proofPath) await commitMedia(repo, 'user-uploads', value.draft.proofPath);
        await repo.placeOrder(value.draft); await idbDel('outbox', key); toast('Your saved order was sent to the store ✓', 'ok');
      } catch (e) { if (!isNetwork(e)) { await idbDel('outbox', key); toast('A saved order could not be placed: ' + errMsg(e), 'err'); } }
    }
    await loadDrafts(); await refresh();
  }, [loadDrafts, refresh, toast]);

  const setProfile = useCallback((p: Profile | null) => { setProfileState(p); profRef.current = p; if (!p) { setSnap(EMPTY); setLoaded(false); seenMsgs.current = null; seenOrders.current = null; } }, []);

  useEffect(() => { // boot
    (async () => { const p = await repo.getProfile().catch(() => null); setProfile(p); setReady(true); })();
  }, [setProfile]);

  useEffect(() => { // data + realtime for the signed-in user
    if (!profile) return;
    void refresh(); void loadDrafts();
    const off = repo.subscribe(() => void refresh());
    return off;
  }, [profile?.id, refresh, loadDrafts]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { // connectivity: retry queued uploads + drafts
    const on = () => { setOnline(true); void flushUploads(repo); void flushDrafts(); };
    const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const t = setInterval(() => { if (navigator.onLine) { void flushUploads(repo); if (profRef.current) void flushDrafts(); } }, 30000);
    void flushUploads(repo);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); clearInterval(t); };
  }, [flushDrafts]);


  useEffect(() => { // per-user "last read" marker for chat threads (stores the newest message time, so clock skew can't matter)
    if (!profile) { setReadMap({}); return; }
    try { setReadMap(JSON.parse(localStorage.getItem('eatmate-read-' + profile.id) || '{}')); } catch { setReadMap({}); }
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const markingRead = useRef(new Set<string>());
  const markRead = useCallback((thread: string) => {
    const msgs = snapRef.current.messages.filter(m => m.customerId === thread); const last = msgs[msgs.length - 1]?.createdAt; const me = profRef.current?.id;
    if (!last || !me) return;
    const myRole = profRef.current?.role;   // tell the other side "Seen" (once per batch; failures are harmless, we retry on the next message)
    if (msgs.some(m => m.senderRole !== myRole && !m.readAt && !m.deleted) && !markingRead.current.has(thread)) {
      markingRead.current.add(thread);
      void repo.markThreadRead(thread).catch(() => { /* offline: retried next time */ }).finally(() => markingRead.current.delete(thread));
    }
    const nowIso = new Date().toISOString(); setSnap(sn => sn.messages.some(m => m.customerId === thread && m.senderRole !== myRole && !m.readAt && !m.deleted) ? { ...sn, messages: sn.messages.map(m => m.customerId === thread && m.senderRole !== myRole && !m.readAt && !m.deleted ? { ...m, readAt: nowIso } : m) } : sn);
    setReadMap(prev => { if (prev[thread] === last) return prev; const next = { ...prev, [thread]: last }; try { localStorage.setItem('eatmate-read-' + me, JSON.stringify(next)); } catch { /* ignore */ } return next; });
  }, []);
  const unread = useCallback((thread: string) => snap.messages.filter(m => m.customerId === thread && m.senderRole !== profile?.role && !m.deleted && !m.readAt && m.createdAt > (readMap[thread] || '')).length, [snap.messages, profile?.role, readMap]);
  const totalUnread = useMemo(() => [...new Set(snap.messages.map(m => m.customerId))].reduce((a, t) => a + unread(t), 0), [snap.messages, unread]);
  const setViewing = useCallback((t: string | null) => { viewing.current = t; }, []);

  useEffect(() => { // in-app notifications: new messages from the other side + (customers) order progress. First load only seeds, never toasts.
    if (!profile || !loaded) return;
    const buzz = () => navigator.vibrate?.([140, 70, 140]);
    if (!seenMsgs.current) seenMsgs.current = new Set(snap.messages.map(m => m.id));
    else {
      const fresh = snap.messages.filter(m => !seenMsgs.current!.has(m.id));
      fresh.forEach(m => seenMsgs.current!.add(m.id));
      const notified = (() => { try { return new Set<string>(JSON.parse(localStorage.getItem('eatmate-notified-' + profile.id) || '[]')); } catch { return new Set<string>(); } })();
      const incoming = fresh.filter(m => m.senderRole === (profile.role === 'admin' ? 'client' : 'admin') && !m.deleted && !m.readAt && m.createdAt > (readMapRef.current[m.customerId] || '') && m.customerId !== viewing.current && !notified.has(m.id));
      if (incoming.length) { incoming.forEach(m => notified.add(m.id)); try { localStorage.setItem('eatmate-notified-' + profile.id, JSON.stringify([...notified].slice(-200))); } catch { /* ignore */ } }
      if (incoming.length) {
        const m = incoming[incoming.length - 1];
        const who = profile.role === 'admin' ? (snap.customers.find(c => c.id === m.customerId)?.fullName ?? snap.orders.find(o => o.customerId === m.customerId)?.customerName ?? 'Customer') : 'EatMate Store';
        toast(`💬 ${who}: ${m.body.length > 70 ? m.body.slice(0, 70) + '…' : m.body}`, 'ok'); buzz();
      }
    }
    if (profile.role === 'client') {
      const key = (o: Order) => `${o.status}|${o.proposedDate ?? ''}`;
      if (!seenOrders.current) seenOrders.current = new Map(snap.orders.map(o => [o.id, key(o)]));
      else for (const o of snap.orders) {
        const prev = seenOrders.current.get(o.id); seenOrders.current.set(o.id, key(o));
        if (prev === undefined || prev === key(o)) continue;
        const [ps] = prev.split('|');
        if (o.proposedDate && !prev.endsWith(o.proposedDate)) toast(`📅 The store proposed a new schedule for #${o.code.slice(-8)}`, 'info');
        else if (ps !== o.status) toast(`${({ ongoing: '✅', preparing: '🔥', packing: '📦', delivery: '🛵', delivered: '🎉', cancelled: '✖️' } as Record<string, string>)[o.status] ?? '🔔'} Order #${o.code.slice(-8)}: ${STATUS_LABEL[o.status]}`, 'ok');
        else continue;
        buzz();
      }
    }
  }, [snap.messages, snap.orders, snap.customers, profile, loaded, toast]);

  const submitOrder: Ctx['submitOrder'] = useCallback(async (d, summary, total) => {
    try {
      const proof = d.pay?.proofPath ?? d.proofPath; if (proof) await commitMedia(repo, 'user-uploads', proof);
      const o = await repo.placeOrder(d); await refresh(); return o;
    } catch (e) {
      if (!isNetwork(e)) throw e;
      // Offline: keep as an UNCONFIRMED draft (idempotency key prevents duplicates). Server still validates when it is sent.
      await idbPut('outbox', 'draft:' + d.key, { draft: d, at: Date.now(), total, summary, customerId: profRef.current!.id } satisfies Draft);
      await loadDrafts(); toast('No internet — order saved on this phone and will be sent automatically.', 'info'); return null;
    }
  }, [refresh, loadDrafts, toast]);

  const signOut = useCallback(async () => { await repo.signOut(); setProfile(null); }, [setProfile]);
  const run: Ctx['run'] = useCallback(async (fn, okText) => {
    try { const r = await fn(); if (okText) toast(okText, 'ok'); await refresh(); return r; }
    catch (e) { toast(errMsg(e), 'err'); return undefined; }
  }, [refresh, toast]);

  const value = useMemo<Ctx>(() => ({ repo, ready, profile, snap, online, stale, drafts, toasts, setProfile, refresh, toast, submitOrder, signOut, run, unread, totalUnread, markRead, setViewing }),
    [ready, profile, snap, online, stale, drafts, toasts, setProfile, refresh, toast, submitOrder, signOut, run, unread, totalUnread, markRead, setViewing]);
  return <C.Provider value={value}>{children}</C.Provider>;
}
