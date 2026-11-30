import { createClient } from '@supabase/supabase-js';
import type { Contribution, Cycle, DirEntry, FeedItem, Member, Message, PaymentSubmission, Payout, Profile, Registration, Reminder, ResetRequest, Role, Slot, Snapshot, User } from '../types';
import type { Repo } from './repo';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import { loginId, normalizeMobile } from '../lib/login';

export const supabase = createClient(SUPABASE_URL || 'http://localhost', SUPABASE_ANON_KEY || 'anon', { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
const ok = <T,>(r: { data: T; error: any }): NonNullable<T> => { if (r.error) throw new Error(r.error.message); return r.data as NonNullable<T>; };
const rpc = async (fn: string, args: Record<string, unknown>) => { const r = await supabase.rpc(fn, args); if (r.error) throw new Error(r.error.message); };

// ---------- accounts (never reveal which half of a login was wrong) ----------
export async function signIn(email: string, password: string): Promise<User> {
  const r = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (r.error || !r.data.user) throw new Error(/confirm/i.test(r.error?.message || '') ? 'Your account is not confirmed yet. Ask the Admin (run migration 007).' : 'Wrong mobile number or password.');
  return currentUser(r.data.user.id);
}
export async function signUp(a: { email: string; password: string; name: string; phone?: string }): Promise<{ needsConfirm: boolean }> {
  const r = await supabase.auth.signUp({ email: a.email.trim().toLowerCase(), password: a.password, options: { data: { full_name: a.name, phone: a.phone || '' } } });
  if (r.error) throw new Error(/registered|exists/i.test(r.error.message) ? 'That mobile number is already registered. Try logging in.' : r.error.message);
  return { needsConfirm: !r.data.session };
}
export async function changePassword(newPassword: string) {
  const r = await supabase.auth.updateUser({ password: newPassword }); if (r.error) throw new Error(r.error.message);
  await supabase.rpc('password_changed');   // clears the "temporary password" flag
}
/** A member picks their own username (the password stays the same). Throws with a clear message if it is taken. */
export async function changeMyUsername(name: string) {
  const r = await supabase.rpc('change_my_username', { p_username: name.trim().toLowerCase() }); if (r.error) throw new Error(r.error.message);
  try { await supabase.auth.refreshSession(); } catch { /* the old session keeps working */ }
}
/** Works before login. Asks the Admin for a temporary password. Always looks the same whether or not the number has an account. */
export async function requestPasswordReset(login: string) { await supabase.rpc('request_password_reset', { p_login: login.trim().toLowerCase() }); }
/** Logging out must really log out. supabase.auth.signOut() keeps the saved session when the network call fails (weak signal, offline),
 *  so the app looked logged out but signed itself back in on the next start. We remember the logout and wipe the saved session ourselves. */
const OUT_KEY = 'paluwagan.loggedOut';
export function wipeSession() { try { Object.keys(localStorage).filter(k => k.startsWith('sb-')).forEach(k => localStorage.removeItem(k)); } catch { /* ignore */ } try { Object.keys(sessionStorage).filter(k => k.startsWith('sb-')).forEach(k => sessionStorage.removeItem(k)); } catch { /* ignore */ } }
export const wasSignedOut = () => { try { return localStorage.getItem(OUT_KEY) === '1'; } catch { return false; } };
export const markSignedIn = () => { try { localStorage.removeItem(OUT_KEY); } catch { /* ignore */ } };
export async function signOut() {
  try { localStorage.setItem(OUT_KEY, '1'); } catch { /* ignore */ }
  try { await Promise.race([supabase.auth.signOut(), new Promise(res => setTimeout(res, 4000))]); } catch { /* offline: wiped below */ }
  wipeSession();
}
export async function currentUser(id?: string): Promise<User> {
  const au = (await supabase.auth.getUser()).data.user; const uid = id ?? au?.id; if (!uid) throw new Error('Not signed in');
  const p = ok(await supabase.from('profiles').select('id, full_name, phone, role, member_id, must_change_password').eq('id', uid).single());
  return { mustChange: !!p.must_change_password, id: p.id, name: p.full_name, role: p.role as Role, memberId: p.member_id ?? undefined, phone: p.phone ?? undefined, email: au?.email ?? undefined, approved: p.role !== 'MEMBER' || !!p.member_id };
}

const cycleOf = (c: any): Cycle => ({ id: c.id, name: c.name, status: c.status, startMonth: c.start_month, payoutDay: c.payout_day, dueDay: c.due_day, reminderDays: c.reminder_days, perMonth: c.per_month, contribution: Number(c.contribution), scheduleFinal: c.schedule_final, reconciled: c.reconciled, reviewNote: c.review_note ?? undefined, createdAt: c.created_at });

export function makeSupabaseRepo(_user: User): Repo {   // payments need supabase/migrations/002_payment_proofs.sql; without it they simply show as empty
  return {
    async load() {
      const cycles = ok(await supabase.from('cycles').select('*').order('created_at', { ascending: false })).map(cycleOf);
      let cur = cycles.find(c => c.status !== 'CLOSED') || cycles[0] || null;
      if (cur && (cur.status === 'ACTIVE' || cur.status === 'AWAITING_COMPLETION')) {
        await supabase.rpc('refresh_cycle_status', { p_cycle: cur.id });               // derives AWAITING_COMPLETION by date
        cur = cycleOf(ok(await supabase.from('cycles').select('*').eq('id', cur.id).single()));
      }
      const id = cur?.id ?? '00000000-0000-0000-0000-000000000000';
      const [st, mem, cm, sl, px, co, au, pr, rg, py, fd, rm, ms, dr, rr] = await Promise.all([
        supabase.from('app_settings').select('*').single(), supabase.from('members').select('*').order('full_name'),
        supabase.from('cycle_members').select('member_id').eq('cycle_id', id), supabase.from('payout_schedule').select('*').eq('cycle_id', id).order('payout_date'),
        supabase.from('payout_transactions').select('*').eq('cycle_id', id), supabase.from('contributions').select('*').eq('cycle_id', id),
        supabase.from('audit_logs').select('*').order('at', { ascending: false }).limit(50), supabase.from('profiles').select('id, full_name, member_id'),
        supabase.from('registrations').select('*').eq('status', 'PENDING').order('created_at'),
        supabase.from('payment_submissions').select('*').eq('cycle_id', id).order('submitted_at', { ascending: false }).limit(150),
        supabase.rpc('payment_feed', { p_cycle: id }),
        supabase.from('reminders').select('*').order('sent_at', { ascending: false }).limit(100),
        supabase.from('messages').select('*').order('sent_at', { ascending: false }).limit(200),
        supabase.rpc('staff_directory'), supabase.from('password_reset_requests').select('*').eq('status', 'PENDING').order('requested_at'),   // the second one is empty for everyone except the Admin (RLS)
      ]);
      const directory = ((dr.data as any[]) || []).map((x): DirEntry => ({ id: x.id, name: x.full_name, role: x.role }));
      const names = new Map<string, string>([...directory.map((d): [string, string] => [d.id, d.name]), ...(pr.data || []).map((p: any): [string, string] => [p.id, p.full_name])]);
      const linked = new Set((pr.data || []).map((p: any) => p.member_id).filter(Boolean));
      return {
        title: st.data?.title ?? 'Paluwagan', logo: (st.data as any)?.logo_data ?? null, background: (st.data as any)?.bg_data ?? null,
        members: ok(mem).map((m: any): Member => ({ id: m.id, name: m.full_name, archived: m.archived, pendingDecision: m.pending_decision, linked: linked.has(m.id) })),
        cycle: cur, eligible: (cm.data || []).map((r: any) => r.member_id),
        slots: (sl.data || []).map((s: any): Slot => ({ id: s.id, cycleId: s.cycle_id, memberId: s.member_id, month: s.month, date: s.payout_date, status: s.status, manual: s.manual })),
        payouts: (px.data || []).map((p: any): Payout => ({ id: p.id, cycleId: p.cycle_id, slotId: p.schedule_id, memberId: p.member_id, scheduledMonth: p.scheduled_month, scheduledDate: p.scheduled_date, releasedOn: p.released_on, amount: Number(p.amount), cashierId: p.cashier_id, ref: p.reference ?? undefined })),
        contributions: (co.data || []).map((c: any): Contribution => ({ id: c.id, cycleId: c.cycle_id, memberId: c.member_id, month: c.month, amount: Number(c.amount), status: c.status, method: c.method ?? undefined, paidOn: c.paid_on ?? undefined, confirmedBy: c.confirmed_by ?? undefined })),
        audit: (au.data || []).map((a: any) => ({ id: String(a.id), at: a.at, userId: a.user_id, userName: names.get(a.user_id), action: a.action, detail: JSON.stringify(a.detail) })),
        closedCycles: cycles.filter(c => c.status === 'CLOSED' && c.id !== cur?.id),
        payments: (py.data || []).map((x: any): PaymentSubmission => ({ id: x.id, cycleId: x.cycle_id, memberId: x.member_id, month: x.month, method: x.method, amount: Number(x.amount), reference: x.reference, paidAt: x.paid_at ?? undefined, proofPath: x.proof_path ?? undefined, status: x.status, submittedAt: x.submitted_at, decidedAt: x.decided_at ?? undefined, rejectReason: x.reject_reason ?? undefined })),
        feed: ((fd.data as any[]) || []).map((x): FeedItem => ({ id: x.id, memberId: x.member_id, memberName: x.member_name, month: x.month, method: x.method, amount: Number(x.amount), status: x.status, submittedAt: x.submitted_at })),
        messages: (ms.data || []).map((x: any): Message => ({ id: x.id, fromId: x.sender, fromName: names.get(x.sender) ?? (x.to_user ? 'Admin' : 'Member'), toId: x.to_user ?? null, toName: x.to_user ? (names.get(x.to_user) ?? 'Member') : 'Admin', text: x.body, sentAt: x.sent_at })),
        reminders: (rm.data || []).map((x: any): Reminder => ({ id: x.id, memberId: x.member_id ?? null, month: x.month ?? '', text: x.body, sentAt: x.sent_at })),
        payInfo: (st.data as any)?.pay_info ?? null,
        payAccount: (st.data as any)?.pay_number ? { method: (st.data as any).pay_method ?? '', name: (st.data as any).pay_name ?? '', number: (st.data as any).pay_number, qr: (st.data as any).pay_qr ?? null, updatedAt: (st.data as any).pay_updated_at ?? undefined, updatedBy: names.get((st.data as any).pay_updated_by) as string | undefined } : null,
        directory, msgCashier: !!(st.data as any)?.members_msg_cashier,
        resetRequests: ((rr.data as any[]) || []).map((x): ResetRequest => ({ id: x.id, userId: x.user_id, name: names.get(x.user_id) ?? 'Member', requestedAt: x.requested_at })),
        registrations: (rg.data || []).map((r: any): Registration => ({ id: r.id, userId: r.user_id, name: r.full_name, phone: r.phone ?? undefined, email: r.email ?? undefined, status: r.status, createdAt: r.created_at })),
      } as Snapshot;
    },
    addMember: n => rpc('add_member', { p_name: n }),
    archiveMember: id => rpc('archive_member', { p_id: id }),
    decideMember: (id, d) => rpc('decide_member', { p_id: id, p_decision: d }),
    createCycle: a => rpc('create_cycle', { p_name: a.name, p_start: a.startMonth, p_day: a.payoutDay, p_due: a.dueDay, p_remind: a.reminderDays, p_per: a.perMonth, p_contrib: a.contribution, p_members: a.memberIds }),
    saveSchedule: a => rpc('save_schedule', { p_cycle: a.cycleId, p_start: a.startMonth, p_day: a.payoutDay, p_due: a.dueDay, p_remind: a.reminderDays, p_per: a.perMonth, p_finalize: a.finalize, p_slots: a.slots.map(s => ({ member_id: s.memberId, month: s.month, manual: s.manual })) }),
    activateCycle: id => rpc('activate_cycle', { p_cycle: id }),
    setContribution: a => rpc('set_contribution', { p_cycle: a.cycleId, p_member: a.memberId, p_month: a.month, p_status: a.status, p_method: a.method ?? null, p_paid_on: a.paidOn ?? null }),
    confirmPayout: a => rpc('confirm_payout', { p_slot: a.slotId, p_released_on: a.releasedOn, p_ref: a.ref ?? null }),
    submitForReview: (id, note) => rpc('submit_for_review', { p_cycle: id, p_note: note }),
    rejectReview: (id, reason) => rpc('reject_review', { p_cycle: id, p_reason: reason }),
    closeCycle: id => rpc('close_cycle', { p_cycle: id }),
    async setBranding(a) {
      const u: Record<string, string | null> = {}; if ('logo' in a) u.logo_data = a.logo ?? null; if ('background' in a) u.bg_data = a.background ?? null;
      const r = await supabase.from('app_settings').update(u).eq('id', 1); if (r.error) throw new Error(r.error.message);
    },
    async setTitle(t) { const r = await supabase.from('app_settings').update({ title: t }).eq('id', 1); if (r.error) throw new Error(r.error.message); },
    async submitPayment(a) {
      let path: string | null = null;
      if (a.proof) {
        path = `${_user.id}/${(globalThis as any).crypto?.randomUUID?.() ?? Date.now()}.jpg`;
        const up = await supabase.storage.from('payment-proofs').upload(path, a.proof, { contentType: 'image/jpeg', upsert: false });
        if (up.error) throw new Error('Could not upload the picture: ' + up.error.message);
      }
      try { await rpc('submit_payment', { p_cycle: a.cycleId, p_month: a.month, p_method: a.method, p_amount: a.amount, p_reference: a.reference, p_paid_at: a.paidAt ?? null, p_proof_path: path }); }
      catch (e) { if (path) await supabase.storage.from('payment-proofs').remove([path]); throw e; }   // do not leave a picture behind if the payment was refused
    },
    approvePayment: (id, force) => rpc('approve_payment', { p_id: id, p_force: !!force }),
    rejectPayment: (id, reason) => rpc('reject_payment', { p_id: id, p_reason: reason }),
    async proofUrl(path) { const r = await supabase.storage.from('payment-proofs').createSignedUrl(path, 120); if (r.error || !r.data) throw new Error('Could not open the picture'); return r.data.signedUrl; },
    setPayInfo: t => rpc('set_pay_info', { p_text: t }),
    setPayAccount: a => rpc('set_pay_account', { p_method: a.method, p_name: a.name, p_number: a.number, p_qr: a.qr ?? null }),
    sendMessage: a => rpc('send_message', { p_to: a.toId, p_body: a.text }),   // the database decides who a member may write to
    async setTempPassword(userId) { const r = await supabase.rpc('admin_set_temp_password', { p_user: userId }); if (r.error) throw new Error(r.error.message); return String(r.data); },
    async listCandidates() { const r = await supabase.rpc('handover_candidates'); if (r.error) throw new Error(r.error.message); return (r.data || []).map((p: any): Profile => ({ id: p.id ?? '', name: p.full_name, role: 'MEMBER', memberId: p.member_id, hasLogin: !!p.has_login })); },
    async createLogin(a) {
      const email = loginId(a.mobile); if (!email) throw new Error('Enter a username (letters and numbers, at least 2) or a mobile number like 09XX XXX XXXX.');
      const r = await supabase.rpc('admin_create_login', { p_member: a.memberId, p_email: email, p_phone: normalizeMobile(a.mobile) }); if (r.error) throw new Error(r.error.message); return String(r.data);
    },
    async updateLogin(userId, m) {
      const email = loginId(m); if (!email) throw new Error('Enter a username (letters and numbers, at least 2) or a mobile number like 09XX XXX XXXX.');
      await rpc('admin_update_login', { p_user: userId, p_email: email, p_phone: normalizeMobile(m) });
    },
    deleteLogin: id => rpc('admin_delete_login', { p_user: id }),
    appointStaff: (userId, role, stepDown) => rpc('appoint_staff', { p_user: userId, p_role: role, p_step_down: stepDown }),
    setMsgCashier: on => rpc('set_msg_option', { p_on: on }),
    restoreMember: id => rpc('restore_member', { p_id: id }),
    renameMember: (id, name) => rpc('rename_member', { p_id: id, p_name: name }),
    deleteMember: id => rpc('delete_member', { p_id: id }),
    recordPayment: a => rpc('record_payment', { p_cycle: a.cycleId, p_member: a.memberId, p_month: a.month, p_method: a.method, p_amount: a.amount }),
    sendReminder: a => rpc('send_reminder', { p_member: a.memberId, p_month: a.month, p_body: a.text }),
    updateMyProfile: a => rpc('update_my_profile', { p_name: a.name, p_phone: a.phone ?? null }),
    async listUsers() {
      const r = await supabase.rpc('admin_list_users'); if (r.error) throw new Error(r.error.message);
      return (r.data || []).map((p: any): Profile => ({ id: p.id, name: p.full_name, phone: p.phone ?? undefined, email: p.email ?? undefined, role: p.role, memberId: p.member_id ?? undefined }));
    },
    setRole: (userId, role) => rpc('set_user_role', { p_user: userId, p_role: role }),
    linkMember: (userId, memberId) => rpc('admin_link_member', { p_user: userId, p_member: memberId }),
    approveRegistration: (regId, memberId) => rpc('approve_registration', { p_reg: regId, p_member: memberId ?? null }),
    rejectRegistration: (regId, reason) => rpc('reject_registration', { p_reg: regId, p_reason: reason }),
  };
}
