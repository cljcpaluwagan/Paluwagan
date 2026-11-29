// Partial payments. There is no "partial" switch: if a member sends less than the monthly contribution and the staff approves it,
// the money is counted and the rest shows up as a balance. When the approved payments for the month add up to the contribution, the month becomes PAID.
import type { Contribution, PaymentSubmission } from '../types';

export interface MonthBalance { paid: number; balance: number; partial: boolean }

export function monthBalance(payments: Pick<PaymentSubmission, 'memberId' | 'month' | 'amount' | 'status' | 'cycleId'>[], contributions: Pick<Contribution, 'memberId' | 'month' | 'status' | 'cycleId'>[], cycleId: string, memberId: string, month: string, contribution: number): MonthBalance {
  if (contributions.some(k => k.cycleId === cycleId && k.memberId === memberId && k.month === month && k.status === 'PAID')) return { paid: contribution, balance: 0, partial: false };
  const sum = payments.filter(p => p.cycleId === cycleId && p.memberId === memberId && p.month === month && p.status === 'APPROVED').reduce((a, p) => a + p.amount, 0);
  const paid = Math.min(sum, contribution), balance = Math.max(0, Math.round((contribution - sum) * 100) / 100);
  return { paid, balance, partial: paid > 0 && balance > 0 };
}
