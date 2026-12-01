import type { Ingredient, MenuItem, Order, RecipeLine, Expense } from '../types';

export function unitCostOf(menuItemId: string, recipes: RecipeLine[], ingredients: Ingredient[]): number {
  const by = new Map(ingredients.map(i => [i.id, i]));
  return recipes.filter(r => r.menuItemId === menuItemId).reduce((a, r) => a + r.qty * (by.get(r.ingredientId)?.unitCost ?? 0), 0);
}
export interface Margin { cost: number; profit: number; marginPct: number; markupPct: number }
export function marginOf(price: number, cost: number): Margin {
  const profit = price - cost;
  return { cost, profit, marginPct: price > 0 ? (profit / price) * 100 : 0, markupPct: cost > 0 ? (profit / cost) * 100 : 0 };
}
/** price needed so that profit / price = target margin. */
export const suggestedPrice = (cost: number, targetMarginPct: number) => (targetMarginPct >= 100 ? cost : cost / (1 - targetMarginPct / 100));

export type Period = 'daily' | 'weekly' | 'monthly';
export interface Bucketed { label: string; from: string; to: string; revenue: number; cogs: number; orders: number }
/** Sales are recorded when an order is DELIVERED (not when it is placed), so pending/cancelled orders never inflate the totals. */
const counted = (o: Order) => o.status === 'delivered';
const localISO = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** The day a sale belongs to: the day it was delivered. If the delivery time was not recorded, use the scheduled day but never a day in the future (an order can't be delivered tomorrow). */
export const saleDate = (o: Order) => { if (o.deliveredAt) return localISO(new Date(o.deliveredAt)); const t = localISO(new Date()); return o.scheduledDate > t ? t : o.scheduledDate; };

export function bucketOrders(orders: Order[], period: Period, today: string): Bucketed[] {
  const n = period === 'monthly' ? 6 : period === 'weekly' ? 8 : 7;
  const out: Bucketed[] = [];
  const t = new Date(today + 'T12:00:00');
  for (let k = n - 1; k >= 0; k--) {
    const a = new Date(t), b = new Date(t);
    if (period === 'daily') { a.setDate(t.getDate() - k); b.setTime(a.getTime()); }
    else if (period === 'weekly') { a.setDate(t.getDate() - k * 7 - 6); b.setDate(t.getDate() - k * 7); }
    else { a.setMonth(t.getMonth() - k, 1); b.setMonth(t.getMonth() - k + 1, 0); }
    const f = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const from = f(a), to = f(b);
    const list = orders.filter(o => counted(o) && saleDate(o) >= from && saleDate(o) <= to);
    out.push({
      label: period === 'daily' ? a.toLocaleDateString('en-US', { weekday: 'short' }) : period === 'weekly' ? `${a.getMonth() + 1}/${a.getDate()}` : a.toLocaleDateString('en-US', { month: 'short' }),
      from, to, revenue: list.reduce((s, o) => s + o.total, 0), cogs: list.reduce((s, o) => s + o.cogs, 0), orders: list.length,
    });
  }
  return out;
}
export function summary(orders: Order[], expenses: Expense[], from: string, to: string) {
  const list = orders.filter(o => counted(o) && saleDate(o) >= from && saleDate(o) <= to);
  const revenue = list.reduce((s, o) => s + o.total, 0);
  const cogs = list.reduce((s, o) => s + o.cogs, 0);
  const exp = expenses.filter(e => e.spentOn >= from && e.spentOn <= to).reduce((s, e) => s + e.amount, 0);
  const gross = revenue - cogs;
  return { orders: list.length, revenue, cogs, gross, expenses: exp, net: gross - exp, aov: list.length ? revenue / list.length : 0, marginPct: revenue ? (gross / revenue) * 100 : 0, list };
}
export function topItems(list: Order[], menu: MenuItem[]) {
  const m = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
  for (const o of list) for (const i of o.items) {
    const k = i.menuItemId ?? i.name; const e = m.get(k) ?? { name: i.name, qty: 0, revenue: 0, profit: 0 };
    e.qty += i.qty; e.revenue += i.qty * i.unitPrice; e.profit += i.qty * (i.unitPrice - i.unitCost); m.set(k, e);
  }
  void menu;
  return [...m.values()].sort((a, b) => b.revenue - a.revenue);
}
