// Inbox / Sent lists for the Messages screen. Pure (no UI) so it can be tested.
import type { Snapshot, User } from '../types.ts';

export interface Item { id: string; kind: 'reminder' | 'message'; name: string; text: string; at: string; tag?: string; replyToId?: string | null; replyToName?: string; canReply: boolean }

export function boxes(user: Pick<User, 'id' | 'role'>, snap: Pick<Snapshot, 'messages' | 'reminders'>, nameOf: (id: string) => string) {
  const msgs = snap.messages ?? [], rem = snap.reminders ?? [], staff = user.role !== 'MEMBER';
  const inbox: Item[] = [
    ...msgs.filter(m => m.fromId !== user.id && (m.toId === user.id || (m.toId === null && user.role === 'ADMIN')))
      .map((m): Item => ({ id: m.id, kind: 'message', name: m.fromName, text: m.text, at: m.sentAt, replyToId: m.fromId, replyToName: m.fromName, canReply: true })),
    ...(staff ? [] : rem.map((r): Item => ({ id: 'r' + r.id, kind: 'reminder', name: 'Cashier', text: r.text, at: r.sentAt, tag: r.memberId ? 'For you' : 'Everyone', canReply: false }))),
  ];
  const sent: Item[] = [
    ...msgs.filter(m => m.fromId === user.id).map((m): Item => ({ id: m.id, kind: 'message', name: 'To: ' + m.toName, text: m.text, at: m.sentAt, canReply: false })),
    ...(staff ? rem.map((r): Item => ({ id: 'r' + r.id, kind: 'reminder', name: 'To: ' + (r.memberId ? nameOf(r.memberId) : 'Everyone'), text: r.text, at: r.sentAt, tag: 'Reminder', canReply: false })) : []),
  ];
  const byTime = (a: Item, b: Item) => b.at.localeCompare(a.at);
  return { inbox: inbox.sort(byTime), sent: sent.sort(byTime) };
}

const key = (uid: string) => 'paluwagan-read-' + uid;
export const readIds = (uid: string): Set<string> => { try { const a = JSON.parse(localStorage.getItem(key(uid)) || '[]'); return new Set(Array.isArray(a) ? a : []); } catch { return new Set(); } };
export function markRead(uid: string, id: string) {
  try { const s = readIds(uid); if (s.has(id)) return; s.add(id); localStorage.setItem(key(uid), JSON.stringify([...s].slice(-500))); window.dispatchEvent(new Event('paluwagan-read')); } catch { /* ignore */ }
}
export const unreadCount = (uid: string, inbox: Item[]) => { const r = readIds(uid); return inbox.filter(i => !r.has(i.id)).length; };
