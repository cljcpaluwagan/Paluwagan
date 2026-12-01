import type { SupabaseClient, User } from '@supabase/supabase-js';
import { NeedsEmailConfirm, type Bucket, DayInfo, Expense, Feedback, Ingredient, MenuItem, Message, Order, OrderItem, Profile, RecipeLine, Release, Repo, Settings, Snapshot } from '../types';

/* eslint-disable @typescript-eslint/no-explicit-any */
const num = (v: any) => Number(v ?? 0);
const mapProfile = (r: any, email = ''): Profile => ({ id: r.id, role: r.role, email, fullName: r.full_name, mobile: r.mobile, location: r.location, address: r.address, avatarPath: r.avatar_path });
const mapMenu = (r: any): MenuItem => ({ id: r.id, name: r.name, description: r.description, category: r.category, price: num(r.price), imagePath: r.image_path, available: r.available, sortOrder: r.sort_order, groupName: r.group_name ?? null, sizeLabel: r.size_label ?? null, portion: r.portion ?? null, bundle: Array.isArray(r.bundle) ? r.bundle : null });
const mapOrder = (r: any): Order => ({
  id: r.id, code: r.code, customerId: r.customer_id, customerName: r.customer_name, mobile: r.mobile, address: r.address,
  scheduledDate: r.scheduled_date, scheduledTime: r.scheduled_time, proposedDate: r.proposed_date, proposedTime: r.proposed_time,
  status: r.status, scheduleStatus: r.schedule_status, paymentMethod: r.payment_method, paymentStatus: r.payment_status,
  paymentProofPath: r.payment_proof_path, subtotal: num(r.subtotal), deliveryFee: num(r.delivery_fee), total: num(r.total), cogs: num(r.order_costs?.cogs),
  note: r.note, createdAt: r.created_at, deliveredAt: r.delivered_at ?? null, cashReceived: r.cash_received == null ? null : num(r.cash_received), changeGiven: r.change_given == null ? null : num(r.change_given), cashFor: r.cash_for == null ? null : num(r.cash_for), paymentWallet: r.payment_wallet ?? null, paymentRef: r.payment_ref ?? null, paymentAmount: r.payment_amount == null ? null : num(r.payment_amount), paymentPaidOn: r.payment_paid_on ?? null, paymentRejectReason: r.payment_reject_reason ?? null,
  items: ((r.order_items ?? []) as any[]).map((i): OrderItem => ({ menuItemId: i.menu_item_id, name: i.name, qty: i.qty, unitPrice: num(i.unit_price), unitCost: num(i.order_item_costs?.unit_cost) })),
});
const mapSettings = (r: any): Settings => ({
  businessName: r.business_name, gcashNumber: r.gcash_number, defaultCapacity: r.default_capacity, deliveryFee: num(r.delivery_fee),
  targetMarginPct: num(r.target_margin_pct ?? 60), maxUploadMb: r.max_upload_mb,
  bannerPath: r.banner_path ?? null, bannerTitle: r.banner_title ?? 'Delicious Food Delivered to You!', bannerSubtitle: r.banner_subtitle ?? 'Good Food. Good Mood.',
  deliveredBannerPath: r.delivered_banner_path ?? null, chefPath: r.chef_path ?? null,
  payCashEnabled: r.pay_cash_enabled ?? true, payGcashEnabled: r.pay_gcash_enabled ?? true, gcashName: r.gcash_name ?? '', gcashQr: r.gcash_qr ?? '',
});
const mapFeedback = (r: any): Feedback => ({ orderId: r.order_id, customerId: r.customer_id, customerName: r.customer_name ?? 'Customer', itemIds: Array.isArray(r.item_ids) ? r.item_ids : [], rating: r.rating, satisfaction: r.satisfaction, comment: r.comment ?? '', createdAt: r.created_at });
const GH_REPO = (import.meta.env.VITE_GITHUB_REPO as string | undefined) || 'myapkstore/eatmateApps';
/** Newest GitHub Release for this app: the build number comes from the tag (build-123) or the release notes (build:123); the APK is the EatMate-Client / EatMate-Admin file. */
async function githubRelease(app: 'client' | 'admin'): Promise<Release | null> {
  try {
    const r = await fetch(`https://api.github.com/repos/${GH_REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const j = await r.json();
    const apk = (j.assets || []).find((a: any) => new RegExp(`^EatMate-${app}-v`, 'i').test(a.name) && /\.apk$/i.test(a.name));
    if (!apk) return null;
    const build = Number(/build[-:\s]*(\d+)/i.exec(`${j.tag_name} ${j.body || ''}`)?.[1]) || null;
    const version = /-v(\d+\.\d+\.\d+)\.apk$/i.exec(apk.name)?.[1] ?? '0.0.0';
    return { app, latestVersion: version, minVersion: '0.0.0', apkUrl: apk.browser_download_url, notes: '', forceUpdate: false, latestBuild: build, apkSha256: /^sha256:([0-9a-f]{64})$/i.exec(String(apk.digest || ''))?.[1] ?? null };
  } catch { return null; }
}
const ORDER_SELECT = '*, order_items(*, order_item_costs(unit_cost)), order_costs(cogs)';   // cost tables are admin-only (RLS): customers get null
const ok = (res: { data: any; error: { message: string } | null }): any => { if (res.error) throw new Error(res.error.message); return res.data; };

export function createSupabaseRepo(sb: SupabaseClient): Repo {
  const profileOf = async (user: User | null): Promise<Profile | null> => {
    if (!user) return null;
    const row = ok(await sb.from('profiles').select('*').eq('id', user.id).maybeSingle());
    return row ? mapProfile(row, user.email ?? '') : null;
  };
  const rpc = async (fn: string, args: Record<string, unknown>) => ok(await sb.rpc(fn, args));

  return {
    mode: 'supabase',
    async getProfile() { const { data } = await sb.auth.getSession(); return profileOf(data.session?.user ?? null); },
    async signUp(email, password, p) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { full_name: p.fullName, mobile: p.mobile, location: p.location, address: p.address } } });
      if (error) throw error;
      if (!data.session) throw new NeedsEmailConfirm(email);
      const prof = await profileOf(data.user);
      if (!prof) throw new Error('Profile was not created. Ask the store to check the database trigger.');
      return prof;
    },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
      const prof = await profileOf(data.user);
      if (!prof) throw new Error('No profile found for this account.');
      return prof;
    },
    async signOut() { await sb.auth.signOut(); },
    async claimAdmin(code) {
      await rpc('claim_admin', { p_code: code });
      const { data } = await sb.auth.getSession(); const prof = await profileOf(data.session?.user ?? null);
      if (!prof || prof.role !== 'admin') throw new Error('Could not activate admin access.');
      return prof;
    },
    async adminCode() { return ok(await sb.from('app_settings').select('admin_invite_code').eq('id', 1).single()).admin_invite_code as string; },
    async regenerateAdminCode() { return (await rpc('regenerate_admin_code', {})) as string; },
    async updateProfile(patch) {
      const { data: s } = await sb.auth.getSession(); const user = s.session?.user; if (!user) throw new Error('Not signed in');
      const row: Record<string, unknown> = {};
      if (patch.fullName !== undefined) row.full_name = patch.fullName;
      if (patch.mobile !== undefined) row.mobile = patch.mobile;
      if (patch.location !== undefined) row.location = patch.location;
      if (patch.address !== undefined) row.address = patch.address;
      if (patch.avatarPath !== undefined) row.avatar_path = patch.avatarPath;
      ok(await sb.from('profiles').update(row).eq('id', user.id));
      return (await profileOf(user))!;
    },
    async load(profile): Promise<Snapshot> {
      const admin = profile.role === 'admin';
      const [menu, orders, messages, settings, feedback, reviews] = await Promise.all([
        sb.from('menu_items').select('*').order('sort_order').order('name'),
        sb.from('orders').select(ORDER_SELECT).order('created_at', { ascending: false }).limit(admin ? 1000 : 100),
        sb.from('messages').select('*').order('created_at').limit(500),
        admin ? sb.from('app_settings').select('*').eq('id', 1).single() : sb.from('public_settings').select('*').single(),
        sb.from('order_feedback').select('*').order('created_at', { ascending: false }).limit(admin ? 1000 : 50),   // admin: all; customer: only their own (RLS)
        admin ? Promise.resolve({ data: [] as any[], error: null }) : sb.from('public_reviews').select('*').eq('is_mine', false).order('created_at', { ascending: false }).limit(200),   // other customers' ratings, anonymised
      ]);
      const snap: Snapshot = {
        menu: ok(menu).map(mapMenu), orders: ok(orders).map(mapOrder),
        messages: ok(messages).map((m: any): Message => ({ id: m.id, customerId: m.customer_id, orderId: m.order_id, senderRole: m.sender_role, body: m.body, createdAt: m.created_at, readAt: m.read_at ?? null, deleted: !!m.deleted_at, reactions: m.reactions ?? {} })),
        settings: mapSettings(ok(settings)), feedback: [...((feedback.error ? [] : feedback.data) as any[]).map(mapFeedback), ...((reviews.error ? [] : reviews.data) as any[]).map((r, i) => mapFeedback({ ...r, order_id: `pub-${i}`, customer_id: '' }))], ingredients: [], recipes: [], expenses: [], customers: [],
      };
      if (admin) {
        const [ing, rec, exp, cust] = await Promise.all([
          sb.from('ingredients').select('*').order('name'), sb.from('recipe_lines').select('*'),
          sb.from('expenses').select('*').order('spent_on', { ascending: false }).limit(1000),
          sb.from('profiles').select('*').eq('role', 'client').order('full_name'),
        ]);
        snap.ingredients = ok(ing).map((i: any): Ingredient => ({ id: i.id, name: i.name, unit: i.unit, unitCost: num(i.unit_cost) }));
        snap.recipes = ok(rec).map((r: any): RecipeLine => ({ menuItemId: r.menu_item_id, ingredientId: r.ingredient_id, qty: num(r.qty) }));
        snap.expenses = ok(exp).map((e: any): Expense => ({ id: e.id, spentOn: e.spent_on, label: e.label, category: e.category, amount: num(e.amount) }));
        snap.customers = ok(cust).map((c: any) => mapProfile(c));
      }
      return snap;
    },
    async availability(from, to) {
      const rows = (await rpc('get_availability', { p_from: from, p_to: to })) as any[];
      return rows.map((r): DayInfo => ({ day: r.day, capacity: r.capacity, booked: r.booked, closed: r.closed }));
    },
    async placeOrder(d) {
      const row = await rpc('place_order', { p_key: d.key, p_date: d.date, p_time: d.time, p_method: d.method, p_note: d.note, p_items: d.items, p_proof: d.pay ? null : (d.proofPath ?? null) });
      if (d.pay && d.method === 'gcash') { try { await rpc('submit_gcash_payment', { p_order: (row as any).id, p_ref: d.pay.ref, p_amount: d.pay.amount, p_paid_on: d.pay.paidOn, p_path: d.pay.proofPath ?? d.proofPath ?? null, p_wallet: d.pay.wallet ?? 'GCash' }); } catch { /* the order is placed (Unpaid); the customer can send the payment again from My Orders */ } }
      if (d.cashFor && d.method !== 'gcash') { try { await rpc('set_cash_for', { p_order: (row as any).id, p_amount: d.cashFor }); } catch { /* the order is placed; the amount is only a convenience for the rider */ } }
      const full = ok(await sb.from('orders').select(ORDER_SELECT).eq('id', (row as any).id).single());
      return mapOrder(full);
    },
    async setOrderStatus(id, s) { ok(await sb.from('orders').update({ status: s }).eq('id', id)); },
    async collectPayment(id, p) {
      const ref = (p.ref ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (p.method === 'gcash' && ref.length < 6) throw new Error('Enter the GCash reference number (at least 6 letters or digits).');
      const gc = p.method === 'gcash' ? { payment_ref: ref, payment_wallet: p.wallet || 'GCash', payment_paid_on: p.paidOn || null, payment_amount: p.received, ...(p.proofPath ? { payment_proof_path: p.proofPath } : {}) } : {};
      const { error } = await sb.from('orders').update({ payment_method: p.method, payment_status: 'paid', cash_received: p.method === 'cash' ? p.received : null, change_given: p.method === 'cash' ? p.change : null, payment_reject_reason: null, ...gc }).eq('id', id);
      if (error) throw new Error(/orders_payment_ref_uq|duplicate key/i.test(error.message) ? 'This reference number was already used on another order.' : error.message);
    },
    async setPaymentStatus(id, s) { ok(await sb.from('orders').update({ payment_status: s }).eq('id', id)); },
    async attachProof(id, path) { await rpc('attach_payment_proof', { p_order: id, p_path: path }); },
    async proposeReschedule(id, date, time) { await rpc('propose_reschedule', { p_order: id, p_date: date, p_time: time }); },
    async respondReschedule(id, accept) { await rpc('respond_reschedule', { p_order: id, p_accept: accept }); },
    async confirmSchedule(id) { await rpc('confirm_schedule', { p_order: id }); },
    async cancelOrder(id) { await rpc('cancel_order', { p_order: id }); },
    async saveMenuItem(m) {
      const row = { name: m.name, description: m.description, category: m.category, price: m.price, image_path: m.imagePath, available: m.available, group_name: m.groupName ?? null, size_label: m.sizeLabel ?? null, portion: m.portion ?? null, bundle: m.bundle ?? null };
      if (m.id) { ok(await sb.from('menu_items').update(row).eq('id', m.id)); return m.id; }
      const { data, error } = await sb.from('menu_items').insert(row).select('id').single(); if (error) throw error; return data.id as string;
    },
    async deleteMenuItem(id) { ok(await sb.from('menu_items').delete().eq('id', id)); },
    async submitFeedback(orderId, f) { await rpc('submit_feedback', { p_order: orderId, p_rating: f.rating, p_satisfaction: f.satisfaction, p_comment: f.comment }); },
    async saveIngredient(i) {
      const row = { name: i.name, unit: i.unit, unit_cost: i.unitCost };
      ok(i.id ? await sb.from('ingredients').update(row).eq('id', i.id) : await sb.from('ingredients').insert(row));
    },
    async deleteIngredient(id) { ok(await sb.from('ingredients').delete().eq('id', id)); },
    async saveRecipe(menuItemId, lines) {
      ok(await sb.from('recipe_lines').delete().eq('menu_item_id', menuItemId));
      if (lines.length) ok(await sb.from('recipe_lines').insert(lines.map(l => ({ menu_item_id: menuItemId, ingredient_id: l.ingredientId, qty: l.qty }))));
    },
    async addExpense(e) { ok(await sb.from('expenses').insert({ spent_on: e.spentOn, label: e.label, category: e.category, amount: e.amount })); },
    async deleteExpense(id) { ok(await sb.from('expenses').delete().eq('id', id)); },
    async setDay(day, capacity, closed) { ok(await sb.from('day_schedule').upsert({ day, capacity, closed })); },
    async sendMessage(customerId, orderId, body) {
      const { data: s } = await sb.auth.getSession(); const me = await profileOf(s.session?.user ?? null);
      ok(await sb.from('messages').insert({ customer_id: customerId, order_id: orderId, body, sender_role: me?.role === 'admin' ? 'admin' : 'client' }));
    },
    async markThreadRead(customerId) { await rpc('mark_thread_read', { p_customer: customerId }); },
    async deleteMessage(id) { await rpc('delete_message', { p_id: id }); },
    async reactMessage(id, emoji) { await rpc('react_message', { p_id: id, p_emoji: emoji }); },
    async saveSettings(s) {
      ok(await sb.from('app_settings').update({ business_name: s.businessName, default_capacity: s.defaultCapacity, delivery_fee: s.deliveryFee, target_margin_pct: s.targetMarginPct }).eq('id', 1));
      await rpc('set_upload_limit_mb', { p_mb: s.maxUploadMb });   // also updates the real bucket size limit
    },
    async savePayment(x) {
      if (!x.payCashEnabled && !x.payGcashEnabled) throw new Error('Keep at least one payment option on.');
      ok(await sb.from('app_settings').update({ pay_cash_enabled: x.payCashEnabled, pay_gcash_enabled: x.payGcashEnabled, gcash_name: x.gcashName.trim(), gcash_number: x.gcashNumber.trim(), gcash_qr: x.gcashQr.trim() }).eq('id', 1));
    },
    async submitPayment(id, x) { await rpc('submit_gcash_payment', { p_order: id, p_ref: x.ref, p_amount: x.amount, p_paid_on: x.paidOn, p_path: x.proofPath ?? null, p_wallet: x.wallet ?? 'GCash' }); },
    async rejectPayment(id, reason) { await rpc('reject_payment', { p_order: id, p_reason: reason }); },
    async setCashFor(id, amount) { await rpc('set_cash_for', { p_order: id, p_amount: amount }); },
    async saveGraphics(g) { ok(await sb.from('app_settings').update({ delivered_banner_path: g.deliveredBannerPath, chef_path: g.chefPath }).eq('id', 1)); },
    async saveBanner(b) { ok(await sb.from('app_settings').update({ banner_path: b.path, banner_title: b.title, banner_subtitle: b.subtitle }).eq('id', 1)); },
    async uploadMedia(bucket: Bucket, path, blob) {
      const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: blob.type || 'image/webp', cacheControl: '31536000', upsert: false });
      if (error && !/already exists|Duplicate/i.test(error.message)) throw error;   // re-sending the same file is fine
    },
    async mediaUrl(bucket: Bucket, path) {
      if (bucket === 'menu-images') return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
      const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 3600);
      return error ? null : data.signedUrl;
    },
    async latestRelease(app) {
      const { data } = await sb.from('app_releases').select('*').eq('app', app).maybeSingle();
      const db: Release | null = data ? { app, latestVersion: data.latest_version, minVersion: data.min_version, apkUrl: data.apk_url, notes: data.notes, forceUpdate: data.force_update, latestBuild: data.latest_build ?? null, apkSha256: data.apk_sha256 ?? null } : null;
      const gh = await githubRelease(app);                       // the newest GitHub Release: works even when nobody published the update in the admin app
      return gh && (!db || (gh.latestBuild ?? 0) > (db.latestBuild ?? 0)) ? { ...gh, minVersion: db?.minVersion ?? gh.minVersion, forceUpdate: db?.forceUpdate ?? false } : db;
    },
    async publishRelease(r) {
      ok(await sb.from('app_releases').upsert({ app: r.app, latest_version: r.latestVersion, min_version: r.minVersion, apk_url: r.apkUrl, notes: r.notes, force_update: r.forceUpdate, latest_build: r.latestBuild ?? null, apk_sha256: r.apkSha256 || null, published_at: new Date().toISOString() }));
    },
    subscribe(cb) {
      let t: ReturnType<typeof setTimeout> | undefined;
      const fire = () => { clearTimeout(t); t = setTimeout(cb, 400); };
      const ch = sb.channel('eatmate-live-' + Math.random().toString(36).slice(2));
      for (const table of ['orders', 'messages', 'menu_items', 'day_schedule', 'order_feedback']) ch.on('postgres_changes', { event: '*', schema: 'public', table }, fire);
      ch.subscribe();
      return () => { clearTimeout(t); void sb.removeChannel(ch); };
    },
  };
}
