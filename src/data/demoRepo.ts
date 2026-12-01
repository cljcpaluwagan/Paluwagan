// Local demo backend: same interface and the same business rules as the Supabase repo, persisted on this device only.
// Used automatically when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not set. Not shared between phones.
import type { MenuItem, DayInfo, Order, OrderStatus, Profile, Repo } from '../types';
import { addDays, todayISO, uid } from '../lib/format';
import { idbGet, idbPut } from '../lib/idb';

interface User { email: string; password: string; profile: Profile }
interface DB {
  users: User[]; session: string | null; snap: Omit<import('../types').Snapshot, 'customers'>; days: Record<string, { capacity: number; closed: boolean }>;
}
const KEY = 'demo-db-v1';
const listeners = new Set<() => void>();

function seed(): DB {
  const m = (name: string, description: string, category: string, price: number, i: number) => ({ id: 'm' + i, name, description, category, price, imagePath: null, available: true, sortOrder: i });
  const menu = [
    m('Chicken Adobo', 'Classic Filipino dish with tender chicken.', 'Meals', 120, 1), m('Pork Sinigang', 'Sour tamarind soup with fresh vegetables.', 'Meals', 140, 2),
    m('Pancit Canton', 'Savory Filipino stir-fried noodles.', 'Pancit', 110, 3), m('Lumpiang Shanghai', 'Crispy golden rolls, perfect for sharing.', 'Snacks', 95, 4),
    { ...m('Pancit Bilao (Small)', 'Party-size pancit, cooked fresh to order.', 'Bilao', 520, 5), groupName: 'Pancit Bilao', sizeLabel: 'Small', portion: 'Good for 8–10 pax' }, m('Iced Tea', 'Fresh brewed, lightly sweetened.', 'Drinks', 40, 6),
    { ...m('Pancit Bilao (Medium)', 'Party-size pancit, cooked fresh to order.', 'Bilao', 780, 7), groupName: 'Pancit Bilao', sizeLabel: 'Medium', portion: 'Good for 12–15 pax' },
    { ...m('Pancit Bilao (Large)', 'Party-size pancit, cooked fresh to order.', 'Bilao', 1100, 8), groupName: 'Pancit Bilao', sizeLabel: 'Large', portion: 'Good for 18–20 pax' },
    { ...m('Bilao + 4 Drinks Promo', 'Large bilao with 4 iced teas — perfect for parties.', 'Packages', 1199, 9), bundle: [{ id: 'm8', qty: 1 }, { id: 'm6', qty: 4 }] },
  ] as MenuItem[];
  const ing = [['Chicken', 'kg', 190], ['Pork', 'kg', 320], ['Rice', 'kg', 55], ['Noodles', 'kg', 140], ['Cooking oil', 'L', 110], ['Soy sauce', 'L', 60], ['Vegetables', 'kg', 90], ['Lumpia wrapper', 'pack', 45], ['Tea leaves', 'kg', 400]]
    .map(([name, unit, unitCost], i) => ({ id: 'i' + i, name: name as string, unit: unit as string, unitCost: unitCost as number }));
  const id = (n: string) => ing.find(x => x.name === n)!.id;
  const rl = (mi: number, rows: [string, number][]) => rows.map(([n, qty]) => ({ menuItemId: 'm' + mi, ingredientId: id(n), qty }));
  const recipes = [...rl(1, [['Chicken', .25], ['Rice', .15], ['Soy sauce', .03]]), ...rl(2, [['Pork', .25], ['Vegetables', .15], ['Rice', .15]]), ...rl(3, [['Noodles', .2], ['Vegetables', .1], ['Cooking oil', .03]]), ...rl(4, [['Pork', .15], ['Lumpia wrapper', .25], ['Cooking oil', .1]]), ...rl(5, [['Noodles', 1.2], ['Vegetables', .5], ['Pork', .5], ['Cooking oil', .1]]), ...rl(6, [['Tea leaves', .01]])];
  const cost = (n: number) => recipes.filter(r => r.menuItemId === 'm' + n).reduce((a, r) => a + r.qty * (ing.find(i => i.id === r.ingredientId)?.unitCost ?? 0), 0);
  const admin: Profile = { id: 'u-admin', role: 'admin', email: 'admin@eatmate.demo', fullName: 'Store Admin', mobile: '0917 000 0000', location: 'Calapan City', address: '', avatarPath: null };
  const customer: Profile = { id: 'u-juan', role: 'client', email: 'juan@eatmate.demo', fullName: 'Juan Dela Cruz', mobile: '0917 123 4567', location: 'Calapan City', address: '123 Rizal St., Calapan City', avatarPath: null };
  const orders: Order[] = [];
  const t = todayISO();
  for (let k = 9; k >= 0; k--) for (let j = 0; j < 2 + (k % 3); j++) {
    const n = 1 + ((k + j) % 5), qty = 1 + ((k * 3 + j) % 3), mm = menu[(k + j) % menu.length];
    const sub = mm.price * qty, c = cost(+mm.id.slice(1));
    orders.push({
      id: 'o-' + k + '-' + j, code: `EMB${addDays(t, -k).replaceAll('-', '')}-${String(j + 1).padStart(3, '0')}`, customerId: customer.id, customerName: customer.fullName, mobile: customer.mobile, address: customer.address,
      scheduledDate: addDays(t, -k), scheduledTime: '10:00 AM', proposedDate: null, proposedTime: null, status: k === 0 && j === 0 ? 'preparing' : k === 0 ? 'pending' : 'delivered',
      scheduleStatus: k === 0 && j > 0 ? 'requested' : 'confirmed', paymentMethod: (['gcash', 'cash', 'cod'] as const)[(n + j) % 3], paymentStatus: k === 0 ? 'unpaid' : 'paid', paymentProofPath: null,
      subtotal: sub, deliveryFee: 30, total: sub + 30, cogs: c * qty, note: '', createdAt: new Date(Date.now() - k * 864e5).toISOString(), cashReceived: null, changeGiven: null, cashFor: null, paymentWallet: null, paymentRef: null, paymentAmount: null, paymentPaidOn: null, paymentRejectReason: null, deliveredAt: k === 0 ? null : new Date(Date.now() - k * 864e5 + 36e5).toISOString(),
      items: [{ menuItemId: mm.id, name: mm.name, qty, unitPrice: mm.price, unitCost: c }],
    });
  }
  const sat = ['satisfied', 'love', 'good'] as const; const words = ['Masarap ang pagkain at mabilis ang delivery!', 'Sarap at sulit! ❤️', 'Masarap at mabilis ang delivery. 👍', 'Mainit pa ang dumating, salamat!'];
  const feedback = orders.filter(o => o.status === 'delivered').slice(0, 5).map((o, i) => ({ orderId: o.id, customerId: o.customerId, customerName: o.customerName, itemIds: o.items.map(x => x.menuItemId).filter(Boolean) as string[], rating: i === 3 ? 4 : 5, satisfaction: sat[i % 3], comment: words[i % 4], createdAt: o.deliveredAt ?? o.createdAt }));
  return {
    users: [{ email: admin.email, password: 'admin123', profile: admin }, { email: customer.email, password: 'client123', profile: customer }], session: null,
    snap: { menu, ingredients: ing, recipes, expenses: [{ id: 'e1', spentOn: addDays(t, -3), label: 'LPG refill', category: 'Utilities', amount: 950 }, { id: 'e2', spentOn: addDays(t, -1), label: 'Packaging (boxes)', category: 'Supplies', amount: 620 }], orders, messages: [{ id: 'g1', customerId: customer.id, orderId: null, senderRole: 'admin', body: 'Welcome to EatMate Bollima! How can we help with your order?', createdAt: new Date().toISOString(), readAt: null, deleted: false, reactions: {} }], settings: { businessName: 'EatMate Bollima', gcashNumber: '0917 123 4567', defaultCapacity: 5, deliveryFee: 30, targetMarginPct: 60, maxUploadMb: 3, bannerPath: null, bannerTitle: 'Delicious Food Delivered to You!', bannerSubtitle: 'Good Food. Good Mood.', deliveredBannerPath: null, chefPath: null, payCashEnabled: true, payGcashEnabled: true, gcashName: 'EatMate Bollima', gcashQr: '' }, feedback },
    days: {},
  };
}

let db: DB | null = null;
async function get(): Promise<DB> { if (!db) db = (await idbGet<DB>('kv', KEY)) ?? seed(); db.snap.feedback ??= []; db.snap.settings.deliveredBannerPath ??= null; db.snap.settings.chefPath ??= null; return db; }
async function save() { if (db) await idbPut('kv', KEY, db); listeners.forEach(f => f()); }

const dayOf = (d: DB, day: string) => d.days[day] ?? { capacity: d.snap.settings.defaultCapacity, closed: false };
const booked = (d: DB, day: string, except?: string) => d.snap.orders.filter(o => o.scheduledDate === day && o.status !== 'cancelled' && o.scheduleStatus !== 'for_negotiation' && o.id !== except).length;
const find = (d: DB, id: string) => { const o = d.snap.orders.find(x => x.id === id); if (!o) throw new Error('Order not found'); return o; };

export function createDemoRepo(): Repo {
  const me = async () => { const d = await get(); return d.users.find(u => u.profile.id === d.session) ?? null; };
  return {
    mode: 'demo',
    async getProfile() { return (await me())?.profile ?? null; },
    async signUp(email, password, p) {
      const d = await get(); if (d.users.some(u => u.email === email.toLowerCase())) throw new Error('That email is already registered.');
      const profile: Profile = { id: uid(), role: 'client', email: email.toLowerCase(), avatarPath: null, ...p };
      d.users.push({ email: profile.email, password, profile }); d.session = profile.id; await save(); return profile;
    },
    async signIn(email, password) {
      const d = await get(); const u = d.users.find(x => x.email === email.trim().toLowerCase() && x.password === password);
      if (!u) throw new Error('Wrong email or password.'); d.session = u.profile.id; await save(); return u.profile;
    },
    async claimAdmin(code) {
      const u = await me(); if (!u) throw new Error('Not signed in');
      if (code.trim().toUpperCase() !== 'DEMO-ADMIN') throw new Error('Invalid admin code');
      u.profile.role = 'admin'; await save(); return u.profile;
    },
    async adminCode() { return 'DEMO-ADMIN'; },
    async regenerateAdminCode() { return 'DEMO-ADMIN'; },
    async signOut() { const d = await get(); d.session = null; await save(); },
    async updateProfile(patch) { const u = await me(); if (!u) throw new Error('Not signed in'); Object.assign(u.profile, patch); await save(); return u.profile; },
    async load(profile) {
      const d = await get(); const admin = profile.role === 'admin';
      const strip = (o: Order): Order => admin ? o : { ...o, cogs: 0, items: o.items.map(i => ({ ...i, unitCost: 0 })) };
      return {
        ...d.snap, settings: { ...d.snap.settings }, orders: d.snap.orders.filter(o => admin || o.customerId === profile.id).map(strip).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        messages: d.snap.messages.filter(m => admin || m.customerId === profile.id), customers: admin ? d.users.filter(u => u.profile.role === 'client').map(u => u.profile) : [],
        feedback: d.snap.feedback, ingredients: admin ? d.snap.ingredients : [], recipes: admin ? d.snap.recipes : [], expenses: admin ? d.snap.expenses : [],
      };
    },
    async availability(from, to) {
      const d = await get(); const out: DayInfo[] = [];
      for (let x = from; x <= to; x = addDays(x, 1)) { const s = dayOf(d, x); out.push({ day: x, capacity: s.capacity, closed: s.closed, booked: booked(d, x) }); }
      return out;
    },
    async placeOrder(dr) {
      const d = await get(); const u = await me(); if (!u) throw new Error('Not signed in');
      const dup = d.snap.orders.find(o => o.customerId === u.profile.id && o.id === 'k-' + dr.key); if (dup) return dup;
      if (dr.date < todayISO()) throw new Error('date is in the past');
      if (!u.profile.fullName || !u.profile.mobile || !u.profile.address) throw new Error('Complete your profile first.');
      const s = dayOf(d, dr.date); const sched = s.closed || booked(d, dr.date) >= s.capacity ? 'for_negotiation' : 'requested';
      const items = dr.items.map(i => {
        const m = d.snap.menu.find(x => x.id === i.id && x.available); if (!m) throw new Error('An item is no longer available.');
        if (i.qty < 1 || i.qty > 50) throw new Error('Invalid quantity.');
        const unitCost = d.snap.recipes.filter(r => r.menuItemId === m.id).reduce((a, r) => a + r.qty * (d.snap.ingredients.find(g => g.id === r.ingredientId)?.unitCost ?? 0), 0);
        return { menuItemId: m.id, name: m.name, qty: i.qty, unitPrice: m.price, unitCost: Math.round(unitCost * 100) / 100 };
      });
      const sub = items.reduce((a, i) => a + i.qty * i.unitPrice, 0); const prefix = 'EMB' + dr.date.replaceAll('-', '');
      const o: Order = {
        id: 'k-' + dr.key, code: `${prefix}-${String(d.snap.orders.filter(x => x.code.startsWith(prefix)).length + 1).padStart(3, '0')}`, customerId: u.profile.id, customerName: u.profile.fullName, mobile: u.profile.mobile, address: u.profile.address,
        scheduledDate: dr.date, scheduledTime: dr.time, proposedDate: null, proposedTime: null, status: 'pending', scheduleStatus: sched, paymentMethod: dr.method, paymentStatus: (dr.proofPath || dr.pay) ? 'pending_verification' : 'unpaid', paymentProofPath: dr.proofPath ?? null,
        subtotal: sub, deliveryFee: d.snap.settings.deliveryFee, total: sub + d.snap.settings.deliveryFee, cogs: items.reduce((a, i) => a + i.qty * i.unitCost, 0), note: dr.note, createdAt: new Date().toISOString(), deliveredAt: null, cashReceived: null, changeGiven: null, cashFor: dr.method !== 'gcash' ? (dr.cashFor ?? null) : null, paymentWallet: dr.pay?.wallet ?? null, paymentRef: dr.pay?.ref ?? null, paymentAmount: dr.pay?.amount ?? null, paymentPaidOn: dr.pay?.paidOn ?? null, paymentRejectReason: null, items,
      };
      d.snap.orders.unshift(o); await save(); return o;
    },
    async setOrderStatus(id, s: OrderStatus) { const d = await get(); const o = find(d, id); o.status = s; o.deliveredAt = s === 'delivered' ? (o.deliveredAt ?? new Date().toISOString()) : null; await save(); },
    async collectPayment(id, p) { const d = await get(); const o = find(d, id); o.paymentMethod = p.method; o.paymentStatus = 'paid'; if (p.method === 'gcash') { o.paymentRef = (p.ref ?? '').toUpperCase(); o.paymentWallet = p.wallet ?? 'GCash'; o.paymentPaidOn = p.paidOn ?? null; o.paymentAmount = p.received; if (p.proofPath) o.paymentProofPath = p.proofPath; } o.cashReceived = p.method === 'cash' ? p.received : null; o.changeGiven = p.method === 'cash' ? p.change : null; await save(); },
    async setPaymentStatus(id, s) { const d = await get(); find(d, id).paymentStatus = s; await save(); },
    async attachProof(id, path) { const d = await get(); const o = find(d, id); o.paymentProofPath = path; o.paymentStatus = 'pending_verification'; await save(); },
    async proposeReschedule(id, date, time) { const d = await get(); const o = find(d, id); o.proposedDate = date; o.proposedTime = time; o.scheduleStatus = 'for_negotiation'; await save(); },
    async respondReschedule(id, accept) {
      const d = await get(); const o = find(d, id); if (!o.proposedDate) throw new Error('No proposal to answer.');
      if (accept) {
        const s = dayOf(d, o.proposedDate); if (s.closed || booked(d, o.proposedDate, o.id) >= s.capacity) throw new Error('That date just filled up — please message the store.');
        o.scheduledDate = o.proposedDate; o.scheduledTime = o.proposedTime ?? o.scheduledTime; o.scheduleStatus = 'confirmed';
      }
      o.proposedDate = null; o.proposedTime = null; await save();
    },
    async confirmSchedule(id) {
      const d = await get(); const o = find(d, id); const s = dayOf(d, o.scheduledDate);
      if (s.closed || booked(d, o.scheduledDate, o.id) >= s.capacity) throw new Error('Date is full or closed — propose another date.');
      o.scheduleStatus = 'confirmed'; o.proposedDate = null; o.proposedTime = null; await save();
    },
    async cancelOrder(id) { const d = await get(); const o = find(d, id); if (['delivered', 'cancelled'].includes(o.status)) throw new Error('Order cannot be cancelled.'); o.status = 'cancelled'; await save(); },
    async saveMenuItem(m) {
      const d = await get();
      let id = m.id;
      if (id) Object.assign(d.snap.menu.find(x => x.id === id)!, m);
      else { id = uid(); d.snap.menu.push({ ...m, id, sortOrder: d.snap.menu.length + 1 }); }
      await save(); return id;
    },
    async deleteMenuItem(id) { const d = await get(); d.snap.menu = d.snap.menu.filter(m => m.id !== id); d.snap.recipes = d.snap.recipes.filter(r => r.menuItemId !== id); await save(); },
    async submitFeedback(orderId, f) {
      const d = await get(); const u = await me(); const o = find(d, orderId);
      if (!u || o.customerId !== u.profile.id) throw new Error('Not your order.'); if (o.status !== 'delivered') throw new Error('You can rate an order after it is delivered.');
      if (d.snap.feedback.some(x => x.orderId === orderId)) throw new Error('You already rated this order.');
      d.snap.feedback.unshift({ orderId, customerId: u.profile.id, customerName: u.profile.fullName.trim().replace(/^(\S+)\s+.*?(\S)\S*$/, '$1 $2.'), itemIds: o.items.map(x => x.menuItemId).filter(Boolean) as string[], rating: Math.min(5, Math.max(1, Math.round(f.rating))), satisfaction: f.satisfaction, comment: f.comment.trim().slice(0, 300), createdAt: new Date().toISOString() }); await save();
    },
    async saveIngredient(i) { const d = await get(); if (i.id) Object.assign(d.snap.ingredients.find(x => x.id === i.id)!, i); else d.snap.ingredients.push({ ...i, id: uid() }); await save(); },
    async deleteIngredient(id) {
      const d = await get(); if (d.snap.recipes.some(r => r.ingredientId === id)) throw new Error('Remove this ingredient from recipes first.');
      d.snap.ingredients = d.snap.ingredients.filter(i => i.id !== id); await save();
    },
    async saveRecipe(menuItemId, lines) { const d = await get(); d.snap.recipes = [...d.snap.recipes.filter(r => r.menuItemId !== menuItemId), ...lines.map(l => ({ ...l, menuItemId }))]; await save(); },
    async addExpense(e) { const d = await get(); d.snap.expenses.unshift({ ...e, id: uid() }); await save(); },
    async deleteExpense(id) { const d = await get(); d.snap.expenses = d.snap.expenses.filter(e => e.id !== id); await save(); },
    async setDay(day, capacity, closed) { const d = await get(); d.days[day] = { capacity, closed }; await save(); },
    async sendMessage(customerId, orderId, body) {
      const d = await get(); const u = await me();
      d.snap.messages.push({ id: uid(), customerId, orderId, body, senderRole: u?.profile.role === 'admin' ? 'admin' : 'client', createdAt: new Date().toISOString(), readAt: null, deleted: false, reactions: {} }); await save();
    },
    async markThreadRead(customerId) {
      const d = await get(); const u = await me(); const mine = u?.profile.role === 'admin' ? 'admin' : 'client'; let changed = false;
      for (const m of d.snap.messages) if (m.customerId === customerId && m.senderRole !== mine && !m.readAt && !m.deleted) { m.readAt = new Date().toISOString(); changed = true; }
      if (changed) await save();
    },
    async deleteMessage(id) {
      const d = await get(); const u = await me(); const m = d.snap.messages.find(x => x.id === id); if (!m) return;
      if (m.senderRole !== (u?.profile.role === 'admin' ? 'admin' : 'client')) throw new Error('You can only unsend your own messages.');
      m.deleted = true; m.body = ''; m.reactions = {}; await save();
    },
    async reactMessage(id, emoji) {
      const d = await get(); const u = await me(); const m = d.snap.messages.find(x => x.id === id); if (!m || m.deleted || !u) return;
      const cur = m.reactions[u.profile.id]; const next = { ...m.reactions };
      if (!emoji || emoji === cur) delete next[u.profile.id]; else next[u.profile.id] = emoji;
      m.reactions = next; await save();
    },
    async saveGraphics(g) { const d = await get(); Object.assign(d.snap.settings, g); await save(); },
    async saveBanner(b) { const d = await get(); Object.assign(d.snap.settings, { bannerPath: b.path, bannerTitle: b.title, bannerSubtitle: b.subtitle }); await save(); },
    async saveSettings(s) { const d = await get(); Object.assign(d.snap.settings, s); await save(); },
    async savePayment(x) { const d = await get(); if (!x.payCashEnabled && !x.payGcashEnabled) throw new Error('Keep at least one payment option on.'); Object.assign(d.snap.settings, x); await save(); },
    async submitPayment(id, x) { const d = await get(); const o = find(d, id); Object.assign(o, { paymentMethod: 'gcash', cashFor: null, paymentWallet: x.wallet ?? 'GCash', paymentRef: x.ref.toUpperCase(), paymentAmount: x.amount, paymentPaidOn: x.paidOn, paymentProofPath: x.proofPath ?? o.paymentProofPath, paymentStatus: 'pending_verification', paymentRejectReason: null }); await save(); },
    async rejectPayment(id, reason) { const d = await get(); const o = find(d, id); Object.assign(o, { paymentStatus: 'unpaid', paymentWallet: null, paymentRef: null, paymentAmount: null, paymentPaidOn: null, paymentRejectReason: reason || 'Payment could not be verified' }); await save(); },
    async setCashFor(id, amount) { const d = await get(); find(d, id).cashFor = amount; await save(); },
    async uploadMedia() { /* demo: the phone cache IS the storage */ },
    async mediaUrl() { return null; },
    async latestRelease() { return null; },          // updates are a live (Supabase) feature
    async publishRelease() { throw new Error('Connect Supabase to publish app updates.'); },
    subscribe(cb) { listeners.add(cb); return () => { listeners.delete(cb); }; },
  };
}
export const DEMO_ADMIN = { email: 'admin@eatmate.demo', password: 'admin123' };
export const DEMO_CLIENT = { email: 'juan@eatmate.demo', password: 'client123' };
