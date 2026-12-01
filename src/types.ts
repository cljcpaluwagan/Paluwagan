export type Role = 'ADMIN' | 'CASHIER' | 'MEMBER';
export type CycleStatus = 'DRAFT' | 'ACTIVE' | 'AWAITING_COMPLETION' | 'FOR_ADMIN_REVIEW' | 'CLOSED';
/** Stored status is SCHEDULED or RELEASED. READY_FOR_RELEASE is derived from the date (see engine.slotStatus). */
export type SlotStatus = 'SCHEDULED' | 'READY_FOR_RELEASE' | 'RELEASED';

export interface User { id: string; name: string; role: Role; memberId?: string; phone?: string; email?: string; approved: boolean; mustChange?: boolean }   // mustChange = signed in with a temporary password; approved = staff, or a member linked by Admin/Cashier
export interface Registration { id: string; userId: string; name: string; phone?: string; email?: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; createdAt: string }
export interface PaymentSubmission { id: string; cycleId: string; memberId: string; month: string; method: string; amount: number; reference: string; paidAt?: string; proofPath?: string; status: 'PENDING' | 'APPROVED' | 'REJECTED'; submittedAt: string; decidedAt?: string; rejectReason?: string }
export interface FeedItem { id: string; memberId: string; memberName: string; month: string; method: string; amount: number; status: 'PENDING' | 'APPROVED' | 'REJECTED'; submittedAt: string }
export interface PayAccount { method: string; name: string; number: string; qr?: string | null; updatedAt?: string; updatedBy?: string }   // qr = the TEXT inside the cashier's QR (never a picture)
export interface Reminder { id: string; memberId: string | null; month: string; text: string; sentAt: string }   // memberId null = sent to everyone
export interface Message { id: string; fromId: string; fromName: string; toId: string | null; toName: string; text: string; sentAt: string }   // toId null = the Admin. Members can only write to the Admin.
export interface ResetRequest { id: string; userId: string; name: string; phone?: string; requestedAt: string }
export interface DirEntry { id: string; name: string; role: Role }   // who is Admin / Cashier (and, for staff, the members with an account)
export interface Profile { id: string; name: string; phone?: string; email?: string; role: Role; memberId?: string; hasLogin?: boolean }
export interface Member { id: string; name: string; archived: boolean; pendingDecision: boolean; linked?: boolean }
export interface Cycle {
  id: string; name: string; status: CycleStatus;
  startMonth: string;        // 'YYYY-MM'
  payoutDay: number;         // 1-31, clamped per month
  dueDay: number;            // contribution due day (clamped per month)
  reminderDays: number;      // remind members N days before the due date
  perMonth: number;          // recipients per month
  contribution: number;      // per member, per month
  scheduleFinal: boolean;    // cashier finalized the schedule
  reconciled: boolean; reviewNote?: string;
  createdAt: string;
}
export interface Slot {
  id: string; cycleId: string; memberId: string;
  month: string; date: string; status: 'SCHEDULED' | 'RELEASED'; manual: boolean;
}
export interface Payout {
  id: string; cycleId: string; slotId: string; memberId: string;
  scheduledMonth: string; scheduledDate: string; releasedOn: string;
  amount: number; cashierId: string; ref?: string;
}
export interface Contribution {
  id: string; cycleId: string; memberId: string; month: string; amount: number;
  status: 'PENDING' | 'PAID'; method?: string; paidOn?: string; confirmedBy?: string;
}
export interface AuditEntry { id: string; at: string; userId: string; userName?: string; action: string; detail: string }
export interface Snapshot {
  title: string;
  members: Member[];
  cycle: Cycle | null;
  eligible: string[];            // member ids that belong to `cycle`
  slots: Slot[];
  payouts: Payout[];
  contributions: Contribution[];
  audit: AuditEntry[];
  closedCycles: Cycle[];
  payments: PaymentSubmission[];   // staff: everyone's; member: only their own
  feed: FeedItem[];                // what every member may see: who sent money, how, how much
  payInfo?: string | null;         // extra notes for members
  payAccount?: PayAccount | null;  // the group's GCash / Maya / bank account
  messages?: Message[];              // direct messages the signed-in user sent or received (Admin also gets everything members sent to the Admin)
  reminders?: Reminder[];            // payment reminders: staff see all, a member sees theirs + the general ones
  resetRequests?: ResetRequest[];  // Admin only: members waiting for a temporary password
  directory?: DirEntry[];          // Admin / Cashier names (members see only these); staff also see members with an account
  msgCashier?: boolean;            // Admin switch: members may also write to the Cashier
  registrations: Registration[];   // pending sign-ups (staff only)
  logo?: string | null;        // uploaded group logo (data URL)
  background?: string | null;  // uploaded app background (data URL)
}
export interface ScheduleCfg { cycleId: string; startMonth: string; payoutDay: number; perMonth: number }
