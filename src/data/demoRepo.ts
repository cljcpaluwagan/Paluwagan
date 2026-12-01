// Offline demo: same rules as the SQL functions, stored in localStorage. Used when no Supabase keys are set.
import type { Message, Reminder, Contribution, Cycle, Member, Payout, Slot, Snapshot, User, AuditEntry, Registration, Profile, Role, PaymentSubmission, FeedItem, PayAccount } from '../types';
import { blobToDataUrl } from '../lib/image';
import type { Repo } from './repo';
import { assertCan } from '../lib/permissions';
import { checkAccount, checkQrPayload, normalizeNumber } from '../lib/qrph';
import { addMonths, monthOf, payoutDate, todayISO } from '../lib/dates';
import { deriveStatus, generateSchedule, payoutAmount, progress, uid, validateSchedule } from '../lib/engine';

interface DB { resets?: { id: string; userId: string; name: string; phone?: string; requestedAt: string; status: 'PENDING' | 'DONE' }[]; msgCashier?: boolean; msgs?: Message[]; reminders?: Reminder[]; payAccount?: PayAccount | null; pays?: PaymentSubmission[]; proofs?: Record<string, string>; payInfo?: string; regs?: Registration[]; linked?: string[]; prof?: Record<string, { name: string; phone?: string }>; roles?: Record<string, Role>; links?: Record<string, string | null>; logo?: string | null; bg?: string | null; title: string; members: Member[]; cycles: Cycle[]; cm: Record<string, string[]>; slots: Slot[]; payouts: Payout[]; contributions: Contribution[]; audit: AuditEntry[] }
const KEY = 'paluwagan-demo-v2';   // v2 = real group data (testing); the old sample data is left alone
export const DEMO_USERS: User[] = [
  { id: 'u-admin', name: 'Admin', role: 'ADMIN', approved: true, email: 'admin@demo' }, { id: 'u-cashier', name: 'Cashier', role: 'CASHIER', approved: true, email: 'cashier@demo' },   // staff are not linked to a member yet: link them in Users & Roles
  { id: 'u-maria', name: 'Salyn', role: 'MEMBER', memberId: 'm1', approved: true, email: 'member@demo' },
];
// REAL GROUP (testing). Two recipients per month, in this order, one pair per month: Apr 2026 = Salyn + Lot ... Mar 2027 = Mat Mat / Shai + Flyn Flyn / Faith.
const LEFT = ['Salyn', 'Elmer', 'Lyn', 'Eleah', 'Gina', 'Jeny Liza', 'Gemma V.', 'Grace Luz', 'Carl', 'Beth M.', 'Carl', 'Mat Mat / Shai'];
const RIGHT = ['Lot', 'Sucmay', 'Dexter', 'Gilbert', 'Junalyn', 'Jane', 'Mary Grace', 'Desiree', 'Zy R.', 'Zyra M.', 'Edgar', 'Flyn Flyn / Faith'];
const NAMES = LEFT.flatMap((n, i) => [n, RIGHT[i]]);
const START = '2026-04', LAST_PAID = '2026-10', CONTRIBUTION = 1000;   // payout every LAST day of the month; Apr to Oct fully paid and released, Nov is ongoing

function seed(): DB {
  const members: Member[] = NAMES.map((n, i) => ({ id: 'm' + (i + 1), name: n, archived: false, pendingDecision: false }));
  const ids = members.map(m => m.id);
  const cycle: Cycle = { id: 'c1', name: 'Cycle 1', status: 'ACTIVE', startMonth: START, payoutDay: 31, dueDay: 5, reminderDays: 3, perMonth: 2, contribution: CONTRIBUTION, scheduleFinal: true, reconciled: false, createdAt: '2026-04-01T00:00:00.000Z' };
  const slots = generateSchedule({ cycleId: 'c1', startMonth: START, payoutDay: 31, perMonth: 2 }, ids);
  const contributions: Contribution[] = []; const payouts: Payout[] = [];
  for (let m = START; m <= LAST_PAID; m = addMonths(m, 1)) ids.forEach(id => contributions.push({ id: uid(), cycleId: 'c1', memberId: id, month: m, amount: CONTRIBUTION, status: 'PAID', method: 'GCash', paidOn: m + '-05', confirmedBy: 'u-cashier' }));
  slots.filter(s => s.month <= LAST_PAID).forEach(s => { s.status = 'RELEASED'; payouts.push({ id: uid(), cycleId: 'c1', slotId: s.id, memberId: s.memberId, scheduledMonth: s.month, scheduledDate: s.date, releasedOn: s.date, amount: CONTRIBUTION * ids.length / 2, cashierId: 'u-cashier' }); });   // 24 x 1000 pot shared by 2 recipients
  return { title: 'Paluwagan', members, cycles: [cycle], cm: { c1: ids }, slots, payouts, contributions, audit: [] };
}
/** Older saved demo data paid every recipient the whole pot (24,000 each). Re-split each month's pot between its recipients. */
function fixAmounts(d: DB): boolean {
  let changed = false;
  for (const c of d.cycles) {
    const n = (d.cm[c.id] || []).length, pot = c.contribution * n;
    for (const m of new Set(d.slots.filter(s => s.cycleId === c.id).map(s => s.month))) {
      const slots = d.slots.filter(s => s.cycleId === c.id && s.month === m), ps = d.payouts.filter(p => p.cycleId === c.id && p.scheduledMonth === m);
      const share = Math.floor(pot / slots.length);
      ps.forEach((p, i) => { const a = ps.length === slots.length && i === ps.length - 1 ? pot - share * (ps.length - 1) : share; if (p.amount !== a) { p.amount = a; changed = true; } });
    }
  }
  return changed;
}
const read = (): DB => { try { const r = localStorage.getItem(KEY); if (r) { const d: DB = JSON.parse(r); if (fixAmounts(d)) write(d); const c2 = d.members.find(m => m.name === 'Carl (2)'); if (c2) { c2.name = 'Carl'; write(d); } return d; } } catch { /* ignore */ } const d = seed(); write(d); return d; };
const write = (d: DB) => { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* ignore */ } };
/** Demo sign-up: creates a PENDING registration, exactly like the real app. */
export function demoRegister(a: { name: string; phone?: string; email: string }) {
  const d = read(); (d.regs ||= []).push({ id: uid(), userId: uid(), name: a.name, phone: a.phone, email: a.email, status: 'PENDING', createdAt: new Date().toISOString() }); write(d);
}
/** Demo: the person on the login screen asks the Admin for a temporary password (the demo has no real passwords, so this only fills the Admin's list). */
export function demoRequestReset(userId: string) {
  const d = read(); const u = getDemoUser(userId); if (!u) return;
  if (!(d.resets ||= []).some(r => r.userId === userId && r.status === 'PENDING')) d.resets.push({ id: uid(), userId, name: u.name, phone: u.phone, requestedAt: new Date().toISOString(), status: 'PENDING' });
  write(d);
}
/** Demo user with any edits (name, phone, role) applied. */
export function getDemoUser(id: string): User | null {
  const base = DEMO_USERS.find(u => u.id === id); if (!base) return null; const d = read();
  const link = d.links && id in d.links ? d.links[id] : base.memberId;
  return { ...base, mustChange: false, ...(d.prof?.[id] ?? {}), role: d.roles?.[id] ?? base.role, memberId: link ?? undefined };
}
export const resetDemo = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } };

export function makeDemoRepo(user: User): Repo {
  const log = (d: DB, action: string, detail: unknown) => d.audit.unshift({ id: uid(), at: new Date().toISOString(), userId: user.id, userName: user.name, action, detail: JSON.stringify(detail) });
  const open = (d: DB) => d.cycles.find(c => c.status !== 'CLOSED');
  const cyc = (d: DB, id: string) => { const c = d.cycles.find(x => x.id === id); if (!c) throw new Error('Unknown cycle'); return c; };
  const refresh = (d: DB, c: Cycle) => {
    const slots = d.slots.filter(s => s.cycleId === c.id);
    const p = progress(c, d.cm[c.id] || [], slots, d.payouts.filter(x => x.cycleId === c.id));
    c.status = deriveStatus(c, slots, p.awaiting, todayISO());
  };
  const roleOf = (d: DB, id: string): Role | undefined => d.roles?.[id] ?? DEMO_USERS.find(u => u.id === id)?.role;
  /** Someone who stops being staff becomes an ordinary member; if they had no member record, one is made so they keep access. */
  const demote = (d: DB, id: string) => {
    const u = getDemoUser(id); if (!u) return;
    if (!u.memberId) { const mid = uid(); d.members.push({ id: mid, name: u.name, archived: false, pendingDecision: !!open(d) }); (d.links ||= {})[id] = mid; }
    (d.roles ||= {})[id] = 'MEMBER';
  };
  const tell = (d: DB, to: string, text: string) => { if (to !== user.id) (d.msgs ||= []).unshift({ id: uid(), fromId: user.id, fromName: user.name, toId: to, toName: getDemoUser(to)?.name ?? 'Member', text, sentAt: new Date().toISOString() }); };
  const tx = async (fn: (d: DB) => void) => { const d = read(); fn(d); write(d); };

  return {
    async load() {
      const d = read();
      const cur = open(d) || [...d.cycles].reverse()[0] || null;
      if (cur) { refresh(d, cur); write(d); }
      const id = cur?.id;
      return {
        title: d.title, logo: d.logo ?? null, background: d.bg ?? null, members: d.members.map(m => ({ ...m, linked: (d.linked ?? []).includes(m.id) || Object.values(d.links ?? {}).includes(m.id) || DEMO_USERS.some(u => !(d.links && u.id in d.links) && u.memberId === m.id) })), cycle: cur, eligible: id ? d.cm[id] || [] : [],
        slots: d.slots.filter(s => s.cycleId === id), payouts: d.payouts.filter(p => p.cycleId === id),
        contributions: d.contributions.filter(c => c.cycleId === id), audit: d.audit.slice(0, 50),
        closedCycles: d.cycles.filter(c => c.status === 'CLOSED' && c.id !== id),
        registrations: (d.regs ?? []).filter(r => r.status === 'PENDING'),
        payments: (d.pays ?? []).filter(x => x.cycleId === id && (user.role !== 'MEMBER' || x.memberId === user.memberId)),
        feed: (d.pays ?? []).filter(x => x.cycleId === id && (x.status === 'PENDING' || x.status === 'APPROVED')).map((x): FeedItem => ({ id: x.id, memberId: x.memberId, memberName: d.members.find(m => m.id === x.memberId)?.name ?? '?', month: x.month, method: x.method, amount: x.amount, status: x.status, submittedAt: x.submittedAt })),
        payInfo: d.payInfo ?? null, payAccount: d.payAccount ?? null,
        messages: (d.msgs ?? []).filter(x => x.fromId === user.id || x.toId === user.id || (x.toId === null && user.role === 'ADMIN')),
        reminders: (d.reminders ?? []).filter(x => user.role !== 'MEMBER' || x.memberId === null || x.memberId === user.memberId),
        msgCashier: !!d.msgCashier,
        resetRequests: user.role === 'ADMIN' ? (d.resets ?? []).filter(r => r.status === 'PENDING').map(r => ({ id: r.id, userId: r.userId, name: r.name, phone: r.phone, requestedAt: r.requestedAt })) : [],
        directory: DEMO_USERS.map(u => getDemoUser(u.id)!).filter(u => u.role !== 'MEMBER' || (user.role !== 'MEMBER' && u.memberId)).map(u => ({ id: u.id, name: u.name, role: u.role })),
      } as Snapshot;
    },
    addMember: n => tx(d => {
      assertCan(user.role, 'member.manage');
      const id = uid(); d.members.push({ id, name: n.trim(), archived: false, pendingDecision: !!open(d) });   // never silently joins the running cycle
      log(d, 'member.add', { id, name: n });
    }),
    archiveMember: id => tx(d => {
      assertCan(user.role, 'member.manage');
      const m = d.members.find(x => x.id === id); if (m) m.archived = true;   // cycle membership, slots, payouts untouched
      log(d, 'member.archive', { id });
    }),
    restoreMember: id => tx(d => { assertCan(user.role, 'member.manage'); const m = d.members.find(x => x.id === id); if (!m) throw new Error('Unknown member'); m.archived = false; log(d, 'member.restore', { id }); }),
    renameMember: (id, name) => tx(d => {
      assertCan(user.role, 'member.manage'); const n = name.trim().slice(0, 80); if (n.length < 2) throw new Error('Enter the full name (2 to 80 letters).');
      const m = d.members.find(x => x.id === id); if (!m) throw new Error('Unknown member'); const old = m.name; m.name = n; log(d, 'member.rename', { id, from: old, to: n });
    }),
    deleteMember: id => tx(d => {
      assertCan(user.role, 'member.manage'); const m = d.members.find(x => x.id === id); if (!m) throw new Error('Unknown member');
      const used = Object.values(d.cm).some(l => l.includes(id)) || d.slots.some(x => x.memberId === id) || d.payouts.some(x => x.memberId === id) || d.contributions.some(x => x.memberId === id) || (d.pays ?? []).some(x => x.memberId === id) || (d.linked ?? []).includes(id) || Object.values(d.links ?? {}).includes(id) || DEMO_USERS.some(u => u.memberId === id);
      if (used) throw new Error(`${m.name} has payments, a schedule or an account. Archive instead - the history is kept.`);
      d.members = d.members.filter(x => x.id !== id); log(d, 'member.delete', { id, name: m.name });
    }),
    recordPayment: a => tx(d => {
      assertCan(user.role, 'contribution.confirm'); const c = cyc(d, a.cycleId);
      if (c.status !== 'ACTIVE' && c.status !== 'AWAITING_COMPLETION') throw new Error('This cycle is not collecting payments');
      if (!(d.cm[c.id] || []).includes(a.memberId)) throw new Error('Not a member of this cycle');
      if (a.memberId === user.memberId) throw new Error('This is your own contribution. Use Pay my contribution, then approve it in Payment approvals.');
      const amount = Math.round(Number(a.amount)); if (!(amount > 0)) throw new Error('Enter the amount that was paid');
      const now = new Date().toISOString();
      (d.pays ||= []).unshift({ id: uid(), cycleId: c.id, memberId: a.memberId, month: a.month, method: a.method, amount, reference: 'MANUAL', paidAt: todayISO(), status: 'APPROVED', submittedAt: now, decidedAt: now });
      const total = d.pays.filter(x => x.cycleId === c.id && x.memberId === a.memberId && x.month === a.month && x.status === 'APPROVED').reduce((t, x) => t + x.amount, 0);
      if (total >= c.contribution) {
        const i = d.contributions.findIndex(k => k.cycleId === c.id && k.memberId === a.memberId && k.month === a.month);
        const row: Contribution = { id: i >= 0 ? d.contributions[i].id : uid(), cycleId: c.id, memberId: a.memberId, month: a.month, amount: c.contribution, status: 'PAID', method: a.method, paidOn: todayISO(), confirmedBy: user.id };
        if (i >= 0) d.contributions[i] = row; else d.contributions.push(row);
      }
      log(d, 'payment.manual', { member: a.memberId, month: a.month, amount, method: a.method, total });
    }),
    decideMember: (id, dec) => tx(d => {
      assertCan(user.role, 'member.decide');
      const c = open(d); const m = d.members.find(x => x.id === id); if (!m) throw new Error('Unknown member');
      if (dec === 'CURRENT') { if (!c) throw new Error('No open cycle'); if (!d.cm[c.id].includes(id)) d.cm[c.id].push(id); if (c.status === 'DRAFT') c.scheduleFinal = false; }
      m.pendingDecision = false; log(d, 'member.decide', { id, dec });
    }),
    createCycle: a => tx(d => {
      assertCan(user.role, 'cycle.create');
      if (open(d)) throw new Error('Close the current cycle first.');
      const id = uid();
      d.cycles.push({ id, name: a.name, status: 'DRAFT', startMonth: a.startMonth, payoutDay: a.payoutDay, dueDay: a.dueDay, reminderDays: a.reminderDays, perMonth: a.perMonth, contribution: a.contribution, scheduleFinal: false, reconciled: false, createdAt: new Date().toISOString() });
      d.cm[id] = a.memberIds.filter(m => d.members.find(x => x.id === m && !x.archived));
      log(d, 'cycle.create', { id, members: d.cm[id].length });
    }),
    saveSchedule: a => tx(d => {
      assertCan(user.role, 'schedule.edit');
      const c = cyc(d, a.cycleId);
      if (c.status === 'CLOSED' || c.status === 'FOR_ADMIN_REVIEW') throw new Error(`Cycle is ${c.status}`);
      const released = d.slots.filter(s => s.cycleId === c.id && s.status === 'RELEASED');
      const relIds = new Set(released.map(s => s.memberId));
      const next = [...released, ...a.slots.filter(s => !relIds.has(s.memberId)).map(s => ({ ...s, cycleId: c.id, status: 'SCHEDULED' as const, date: payoutDate(s.month, a.payoutDay) }))];
      const v = validateSchedule(next, d.cm[c.id], a.perMonth);
      const dup = v.errors.filter(e => e.includes('twice') || e.includes('Not an eligible'));
      if (dup.length) throw new Error(dup[0]);
      if (a.finalize && v.errors.length) throw new Error(v.errors[0]);
      Object.assign(c, { startMonth: a.startMonth, payoutDay: a.payoutDay, dueDay: a.dueDay, reminderDays: a.reminderDays, perMonth: a.perMonth });
      c.scheduleFinal = a.finalize ? true : c.status === 'DRAFT' ? false : c.scheduleFinal;
      d.slots = d.slots.filter(s => s.cycleId !== c.id).concat(next);
      log(d, 'schedule.save', { cycle: c.id, slots: next.length, finalized: a.finalize });
    }),
    activateCycle: id => tx(d => {
      assertCan(user.role, 'cycle.activate');
      const c = cyc(d, id); if (c.status !== 'DRAFT' || !c.scheduleFinal) throw new Error('Cycle must be DRAFT with a finalized schedule');
      c.status = 'ACTIVE'; log(d, 'cycle.activate', { id });
    }),
    setContribution: a => tx(d => {
      assertCan(user.role, 'contribution.confirm');
      if (a.memberId === user.memberId) throw new Error('You cannot confirm your own contribution. Send it with Pay my contribution, then approve it in Payment approvals.');
      const c = cyc(d, a.cycleId); if (c.status !== 'ACTIVE' && c.status !== 'AWAITING_COMPLETION') throw new Error('Cycle is not collecting');
      const i = d.contributions.findIndex(x => x.cycleId === c.id && x.memberId === a.memberId && x.month === a.month);
      const row: Contribution = { id: i >= 0 ? d.contributions[i].id : uid(), cycleId: c.id, memberId: a.memberId, month: a.month, amount: c.contribution, status: a.status, method: a.method, paidOn: a.paidOn, confirmedBy: user.id };
      if (i >= 0) d.contributions[i] = row; else d.contributions.push(row);
      log(d, 'contribution.set', a);
    }),
    confirmPayout: a => tx(d => {
      assertCan(user.role, 'payout.release');   // only CASHIER
      const s = d.slots.find(x => x.id === a.slotId); if (!s) throw new Error('Unknown payout slot');
      const c = cyc(d, s.cycleId); if (c.status !== 'ACTIVE' && c.status !== 'AWAITING_COMPLETION') throw new Error('Cycle is not running');
      if (s.status === 'RELEASED' || d.payouts.some(p => p.cycleId === c.id && p.memberId === s.memberId)) throw new Error('Already released');
      if (s.date > todayISO()) throw new Error(`Not ready for release until ${s.date}`);
      const unpaid = (d.cm[c.id] || []).filter(m => !d.contributions.some(k => k.cycleId === c.id && k.memberId === m && k.month === s.month && k.status === 'PAID')).length;
      if (unpaid) throw new Error(`Waiting for other members' payment (${unpaid} not paid for ${s.month})`);
      const amount = payoutAmount(c, (d.cm[c.id] || []).length, s, d.slots, d.payouts);   // the month's pot shared by that month's recipients
      d.payouts.push({ id: uid(), cycleId: c.id, slotId: s.id, memberId: s.memberId, scheduledMonth: s.month, scheduledDate: s.date, releasedOn: a.releasedOn, amount, cashierId: user.id, ref: a.ref?.trim() || undefined });
      s.status = 'RELEASED'; refresh(d, c); log(d, 'payout.release', { member: s.memberId, amount, ref: a.ref });
    }),
    submitForReview: (id, note) => tx(d => {
      assertCan(user.role, 'cycle.submitReview');
      const c = cyc(d, id); const paid = new Set(d.payouts.filter(p => p.cycleId === id).map(p => p.memberId));
      const waiting = (d.cm[id] || []).filter(m => !paid.has(m)).length;
      if (waiting) throw new Error(`${waiting} eligible member(s) have not received an actual payout`);
      c.status = 'FOR_ADMIN_REVIEW'; c.reconciled = true; c.reviewNote = note; log(d, 'cycle.submit_review', { id, note });
    }),
    rejectReview: (id, reason) => tx(d => {
      assertCan(user.role, 'cycle.rejectReview'); const c = cyc(d, id);
      if (c.status === 'FOR_ADMIN_REVIEW') { c.status = 'ACTIVE'; c.reconciled = false; } log(d, 'cycle.reject_review', { id, reason });
    }),
    closeCycle: id => tx(d => {
      assertCan(user.role, 'cycle.close');   // only ADMIN
      const c = cyc(d, id); if (c.status !== 'FOR_ADMIN_REVIEW' || !c.reconciled) throw new Error('Cycle must be FOR_ADMIN_REVIEW and reconciled');
      c.status = 'CLOSED'; log(d, 'cycle.close', { id });
    }),
    setBranding: a => tx(d => { assertCan(user.role, 'settings.general'); if ('logo' in a) d.logo = a.logo ?? null; if ('background' in a) d.bg = a.background ?? null; log(d, 'settings.branding', Object.keys(a)); }),
    submitPayment: async a => {
      assertCan(user.role, 'payment.submit'); if (!user.memberId) throw new Error('Your account is not linked to a member yet. Ask the Admin to link it.');
      const proof = a.proof ? await blobToDataUrl(a.proof) : undefined;   // (the app no longer sends a picture; kept for old data)
      await tx(d => {
        const c = cyc(d, a.cycleId); if (c.status !== 'ACTIVE' && c.status !== 'AWAITING_COMPLETION') throw new Error('This cycle is not collecting payments');
        const ref = a.reference.trim(), norm = (s: string) => s.replace(/[^a-z0-9]/gi, '').toLowerCase();
        if (ref.length < 4) throw new Error('Enter the reference number from your receipt');
        if (!(a.amount > 0)) throw new Error('Enter the amount you sent');
        const all = d.pays ?? [];
        if (all.some(x => x.status !== 'REJECTED' && norm(x.reference) === norm(ref))) throw new Error('That reference number was already used, or you already have a payment waiting for this month');
        if (all.some(x => x.cycleId === c.id && x.memberId === user.memberId && x.month === a.month && x.status === 'PENDING')) throw new Error('That reference number was already used, or you already have a payment waiting for this month');
        if (d.contributions.some(k => k.cycleId === c.id && k.memberId === user.memberId && k.month === a.month && k.status === 'PAID')) throw new Error('That month is already paid');
        const id = uid(); (d.pays ||= []).unshift({ id, cycleId: c.id, memberId: user.memberId!, month: a.month, method: a.method, amount: a.amount, reference: ref, paidAt: a.paidAt, proofPath: proof ? id : undefined, status: 'PENDING', submittedAt: new Date().toISOString() });
        if (proof) (d.proofs ||= {})[id] = proof; log(d, 'payment.submit', { id, month: a.month, amount: a.amount });
      });
    },
    approvePayment: (id, force) => tx(d => {
      assertCan(user.role, 'contribution.confirm'); const s = (d.pays ?? []).find(x => x.id === id && x.status === 'PENDING'); if (!s) throw new Error('Payment not found or already decided');
      const c = cyc(d, s.cycleId); if (c.status !== 'ACTIVE' && c.status !== 'AWAITING_COMPLETION') throw new Error('This cycle is not collecting payments');
      s.status = 'APPROVED'; s.decidedAt = new Date().toISOString();   // partial payments are counted; the month is PAID only when the approved payments add up to the contribution
      const total = (d.pays ?? []).filter(x => x.cycleId === c.id && x.memberId === s.memberId && x.month === s.month && x.status === 'APPROVED').reduce((t, x) => t + x.amount, 0);
      if (total >= c.contribution) {
        const i = d.contributions.findIndex(k => k.cycleId === c.id && k.memberId === s.memberId && k.month === s.month);
        const row: Contribution = { id: i >= 0 ? d.contributions[i].id : uid(), cycleId: c.id, memberId: s.memberId, month: s.month, amount: c.contribution, status: 'PAID', method: s.method, paidOn: s.paidAt ?? todayISO(), confirmedBy: user.id };
        if (i >= 0) d.contributions[i] = row; else d.contributions.push(row);
      }
      log(d, 'payment.approve', { id, member: s.memberId, month: s.month, total });
    }),
    rejectPayment: (id, reason) => tx(d => {
      assertCan(user.role, 'contribution.confirm'); const s = (d.pays ?? []).find(x => x.id === id && x.status === 'PENDING'); if (!s) throw new Error('Payment not found or already decided');
      s.status = 'REJECTED'; s.decidedAt = new Date().toISOString(); s.rejectReason = reason.slice(0, 200); log(d, 'payment.reject', { id });
    }),
    proofUrl: async path => { const d = read(); const u = d.proofs?.[path]; if (!u) throw new Error('No picture saved'); return u; },
    sendReminder: a => tx(d => {
      assertCan(user.role, 'contribution.confirm'); const text = a.text.trim().slice(0, 400); if (text.length < 5) throw new Error('Write the reminder first.');
      if (a.memberId && !d.members.some(m => m.id === a.memberId)) throw new Error('Unknown member');
      (d.reminders ||= []).unshift({ id: uid(), memberId: a.memberId, month: a.month, text, sentAt: new Date().toISOString() }); log(d, 'reminder.send', { member: a.memberId ?? 'everyone', month: a.month });
    }),
    sendMessage: a => tx(d => {
      const text = a.text.trim().slice(0, 400); if (text.length < 1) throw new Error('Write your message first.');
      let toId = a.toId;
      if (user.role === 'MEMBER') { if (toId && !(d.msgCashier && roleOf(d, toId) === 'CASHIER')) toId = null; }   // a member writes to the Admin (or the Cashier when the Admin allowed it)
      else if (!toId && user.role === 'ADMIN') throw new Error('Choose who to write to.');
      (d.msgs ||= []).unshift({ id: uid(), fromId: user.id, fromName: user.name, toId, toName: toId ? (a.toName || getDemoUser(toId)?.name || 'Member') : 'Admin', text, sentAt: new Date().toISOString() });
    }),
    setPayInfo: t => tx(d => { assertCan(user.role, 'contribution.confirm'); d.payInfo = t.slice(0, 600); log(d, 'settings.pay_info', {}); }),
    setPayAccount: a => tx(d => {
      assertCan(user.role, 'contribution.confirm'); const err = checkAccount(a); if (err) throw new Error(err);
      const qr = a.qr?.trim() || null; if (qr) { const c = checkQrPayload(qr); if (!c.ok) throw new Error(c.error); }
      d.payAccount = { method: a.method.trim(), name: a.name.trim(), number: normalizeNumber(a.number), qr, updatedAt: new Date().toISOString(), updatedBy: user.name }; log(d, 'settings.pay_account', { method: a.method, qr: !!qr });
    }),
    updateMyProfile: a => tx(d => {
      const name = a.name.trim(); if (name.length < 2 || name.length > 80) throw new Error('Name must be 2-80 characters');
      (d.prof ||= {})[user.id] = { name, phone: a.phone?.trim() || undefined }; log(d, 'profile.update', { user: user.id });
    }),
    listUsers: async () => { assertCan(user.role, 'users.manage'); const d = read(); return DEMO_USERS.map(u => ({ id: u.id, name: d.prof?.[u.id]?.name ?? u.name, phone: d.prof?.[u.id]?.phone, email: u.email, role: d.roles?.[u.id] ?? u.role, memberId: getDemoUser(u.id)?.memberId } as Profile)); },
    setRole: (id, role) => tx(d => {
      assertCan(user.role, 'users.manage'); if (id === user.id) throw new Error('You cannot change your own role');
      const cur = d.roles?.[id] ?? DEMO_USERS.find(u => u.id === id)?.role; if (!cur) throw new Error('Unknown user');
      const admins = DEMO_USERS.filter(u => (d.roles?.[u.id] ?? u.role) === 'ADMIN').length;
      if (cur === 'ADMIN' && role !== 'ADMIN' && admins <= 1) throw new Error('There must be at least one Admin');
      if (role === 'MEMBER') demote(d, id); else (d.roles ||= {})[id] = role;
      tell(d, id, `Your role is now ${role[0] + role.slice(1).toLowerCase()}.`); log(d, 'role.change', { id, from: cur, to: role });
    }),
    setTempPassword: async id => {
      assertCan(user.role, 'users.manage'); if (id === user.id) throw new Error('For your own account use Change password in My Profile.');
      const d = read(); if (!getDemoUser(id)) throw new Error('Unknown user');
      (d.resets ?? []).forEach(r => { if (r.userId === id) r.status = 'DONE'; }); log(d, 'password.temp', { id }); write(d);
      const A = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ', N = '23456789', pick = (s: string) => s[Math.floor(Math.random() * s.length)];
      return Array.from({ length: 6 }, () => pick(A)).join('') + pick(N) + pick(N);
    },
    listCandidates: async () => { assertCan(user.role, 'staff.handover'); return DEMO_USERS.map(u => getDemoUser(u.id)!).filter(u => u.role === 'MEMBER' && u.memberId && u.id !== user.id).map((u): Profile => ({ id: u.id, name: u.name, role: 'MEMBER', memberId: u.memberId, hasLogin: true })); },
    appointStaff: (id, role, stepDown) => tx(d => {
      assertCan(user.role, 'staff.handover'); const t = getDemoUser(id);
      if (!t || !t.memberId) throw new Error('Choose a member who has an account'); if (id === user.id) throw new Error('Choose someone else');
      if (t.role !== 'MEMBER') throw new Error(`${t.name} is already ${t.role}`);
      if (user.role === 'CASHIER' && role !== 'CASHIER') throw new Error('Only an Admin can appoint an Admin');
      if (role === 'CASHIER') { DEMO_USERS.filter(u => u.id !== id && roleOf(d, u.id) === 'CASHIER').forEach(u => { demote(d, u.id); tell(d, u.id, 'You are no longer the Cashier. You are now an ordinary member. Thank you for your service.'); }); }
      (d.roles ||= {})[id] = role; tell(d, id, role === 'CASHIER' ? 'You are now the Cashier of this Paluwagan.' : 'You are now an Admin of this Paluwagan.');
      DEMO_USERS.filter(u => roleOf(d, u.id) === (role === 'CASHIER' ? 'ADMIN' : 'CASHIER')).forEach(u => tell(d, u.id, `${t.name} is now ${role === 'CASHIER' ? 'the Cashier' : 'an Admin'} (appointed by ${user.name}).`));
      if (user.role === 'CASHIER' || stepDown) {
        if (user.role === 'ADMIN' && DEMO_USERS.filter(u => roleOf(d, u.id) === 'ADMIN').length < 2) throw new Error('There must be at least one Admin');
        demote(d, user.id);
      }
      log(d, 'role.appoint', { id, role, by: user.id });
    }),
    createLogin: async () => { throw new Error('Logins are created in the real app, not in the demo.'); },
    updateLogin: async () => { throw new Error('Logins are changed in the real app, not in the demo.'); },
    deleteLogin: async () => { throw new Error('Logins are deleted in the real app, not in the demo.'); },
    setMsgCashier: on => tx(d => { assertCan(user.role, 'settings.general'); d.msgCashier = on; log(d, 'settings.msg_cashier', { on }); }),
    linkMember: (id, memberId) => tx(d => {
      assertCan(user.role, 'users.manage'); if (!DEMO_USERS.some(u => u.id === id)) throw new Error('Unknown user');
      if (memberId && !d.members.some(x => x.id === memberId && !x.archived)) throw new Error('Member not found');
      if (memberId && DEMO_USERS.some(u => u.id !== id && getDemoUser(u.id)?.memberId === memberId)) throw new Error('That member is already linked to another account');
      (d.links ||= {})[id] = memberId; log(d, 'user.link', { id, memberId });
    }),
    approveRegistration: (regId, memberId) => tx(d => {
      assertCan(user.role, 'member.manage');
      const r = (d.regs ?? []).find(x => x.id === regId && x.status === 'PENDING'); if (!r) throw new Error('Registration not found or already decided');
      let m = memberId;
      if (!m) { m = uid(); d.members.push({ id: m, name: r.name, archived: false, pendingDecision: !!open(d) }); }
      else if (!d.members.some(x => x.id === m && !x.archived)) throw new Error('Member not found');
      else if ((d.linked ?? []).includes(m) || DEMO_USERS.some(u => u.memberId === m)) throw new Error('That member is already linked to an account');
      (d.linked ||= []).push(m); r.status = 'APPROVED'; log(d, 'registration.approve', { regId, member: m });
    }),
    rejectRegistration: (regId, reason) => tx(d => {
      assertCan(user.role, 'member.manage'); const r = (d.regs ?? []).find(x => x.id === regId && x.status === 'PENDING'); if (!r) throw new Error('Registration not found or already decided');
      r.status = 'REJECTED'; log(d, 'registration.reject', { regId, reason: reason.slice(0, 200) });
    }),
    setTitle: t => tx(d => { assertCan(user.role, 'settings.general'); d.title = t.trim() || d.title; log(d, 'settings.title', { t }); }),
  };
}
export { addMonths };
