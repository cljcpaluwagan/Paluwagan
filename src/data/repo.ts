import type { Snapshot, Slot, User, Profile, Role } from '../types';
export interface NewCycle { name: string; startMonth: string; payoutDay: number; dueDay: number; reminderDays: number; perMonth: number; contribution: number; memberIds: string[] }
export interface SaveSchedule { cycleId: string; startMonth: string; payoutDay: number; dueDay: number; reminderDays: number; perMonth: number; slots: Slot[]; finalize: boolean }
export interface Repo {
  load(): Promise<Snapshot>;
  addMember(name: string): Promise<void>;
  archiveMember(id: string): Promise<void>;
  restoreMember(id: string): Promise<void>;
  renameMember(id: string, name: string): Promise<void>;
  deleteMember(id: string): Promise<void>;   // only a member with no payments, schedule or cycle history; otherwise archive
  recordPayment(a: { cycleId: string; memberId: string; month: string; method: string; amount: number }): Promise<void>;   // Cashier: manual approval (cash, GCash, mobile banking ...)
  decideMember(id: string, d: 'CURRENT' | 'NEXT'): Promise<void>;
  createCycle(a: NewCycle): Promise<void>;
  saveSchedule(a: SaveSchedule): Promise<void>;
  activateCycle(id: string): Promise<void>;
  setContribution(a: { cycleId: string; memberId: string; month: string; status: 'PENDING' | 'PAID'; method?: string; paidOn?: string }): Promise<void>;
  confirmPayout(a: { slotId: string; releasedOn: string; ref?: string }): Promise<void>;
  submitForReview(cycleId: string, note: string): Promise<void>;
  rejectReview(cycleId: string, reason: string): Promise<void>;
  closeCycle(cycleId: string): Promise<void>;
  setTitle(t: string): Promise<void>;
  submitPayment(a: { cycleId: string; month: string; method: string; amount: number; reference: string; paidAt?: string; proof?: Blob }): Promise<void>;
  approvePayment(id: string, force?: boolean): Promise<void>;
  rejectPayment(id: string, reason: string): Promise<void>;
  proofUrl(path: string): Promise<string>;
  setPayInfo(text: string): Promise<void>;
  setPayAccount(a: { method: string; name: string; number: string; qr?: string | null }): Promise<void>;
  sendReminder(a: { memberId: string | null; month: string; text: string }): Promise<void>;   // Cashier: one member, or everyone (null)
  sendMessage(a: { toId: string | null; toName?: string; text: string }): Promise<void>;   // Member: Admin only (toId null). Staff: reply to one person.
  updateMyProfile(a: { name: string; phone?: string }): Promise<void>;
  listUsers(): Promise<Profile[]>;                      // Admin
  setRole(userId: string, role: Role): Promise<void>;   // Admin
  linkMember(userId: string, memberId: string | null): Promise<void>;   // Admin: connect a Cashier/Admin account to its own member record
  setTempPassword(userId: string): Promise<string>;   // Admin: returns the temporary password (shown once)
  listCandidates(): Promise<Profile[]>;               // Admin / Cashier: members with an account who can be appointed
  appointStaff(userId: string, role: 'CASHIER' | 'ADMIN', stepDown: boolean): Promise<void>;   // Cashier always steps down; Admin may
  createLogin(a: { memberId: string; mobile: string }): Promise<string>;   // Admin: username = mobile number, returns the temporary password (shown once)
  updateLogin(userId: string, mobile: string): Promise<void>;              // Admin: change the username (mobile number)
  deleteLogin(userId: string): Promise<void>;                              // Admin: remove the login only; the member and their history stay
  setMsgCashier(on: boolean): Promise<void>;          // Admin: let members write to the Cashier too
  approveRegistration(regId: string, memberId?: string): Promise<void>;
  rejectRegistration(regId: string, reason: string): Promise<void>;
  /** undefined = leave as is, null = reset to default */
  setBranding(a: { logo?: string | null; background?: string | null }): Promise<void>;
}
export type RepoFactory = (u: User) => Repo;
