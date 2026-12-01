/** Thrown by signUp when Supabase requires the email to be confirmed first (no session yet). The UI shows a friendly modal, not an error. */
export class NeedsEmailConfirm extends Error { constructor(public email: string) { super('Check your email to confirm your account.'); } }

export type Role = 'client' | 'admin';
export type OrderStatus = 'pending' | 'ongoing' | 'preparing' | 'packing' | 'delivery' | 'delivered' | 'cancelled';
export type ScheduleStatus = 'requested' | 'confirmed' | 'for_negotiation';
export type PayMethod = 'gcash' | 'cash' | 'cod';
/** What the customer types (or the app reads from the GCash receipt) when paying. */
export interface GcashPayment { ref: string; amount: number; paidOn: string; wallet?: string; proofPath?: string | null }
export interface PaymentOptions { payCashEnabled: boolean; payGcashEnabled: boolean; gcashName: string; gcashNumber: string; gcashQr: string }
export type PayStatus = 'unpaid' | 'pending_verification' | 'paid' | 'refunded';
export type Bucket = 'menu-images' | 'user-uploads';
export type Satisfaction = 'satisfied' | 'love' | 'good';

export interface Profile { id: string; role: Role; email: string; fullName: string; mobile: string; location: string; address: string; avatarPath: string | null }
export interface BundleLine { id: string; qty: number }
/** groupName/sizeLabel/portion: one product sold in sizes (Small/Medium/Large). bundle: a package/promo made of other dishes. */
export interface MenuItem { id: string; name: string; description: string; category: string; price: number; imagePath: string | null; available: boolean; sortOrder: number; groupName?: string | null; sizeLabel?: string | null; portion?: string | null; bundle?: BundleLine[] | null }
export interface Ingredient { id: string; name: string; unit: string; unitCost: number }
export interface RecipeLine { menuItemId: string; ingredientId: string; qty: number }
export interface Expense { id: string; spentOn: string; label: string; category: string; amount: number }
export interface OrderItem { menuItemId: string | null; name: string; qty: number; unitPrice: number; unitCost: number }
export interface Order {
  id: string; code: string; customerId: string; customerName: string; mobile: string; address: string;
  scheduledDate: string; scheduledTime: string; proposedDate: string | null; proposedTime: string | null;
  status: OrderStatus; scheduleStatus: ScheduleStatus; paymentMethod: PayMethod; paymentStatus: PayStatus;
  paymentProofPath: string | null; subtotal: number; deliveryFee: number; total: number; cogs: number;
  note: string; createdAt: string; deliveredAt: string | null; cashReceived: number | null; changeGiven: number | null; cashFor: number | null; paymentWallet: string | null; paymentRef: string | null; paymentAmount: number | null; paymentPaidOn: string | null; paymentRejectReason: string | null; items: OrderItem[]; pendingSync?: boolean;
}
/** Customer rating of a delivered order (one per order). */
export interface Feedback { orderId: string; customerId: string; customerName: string; itemIds: string[]; rating: number; satisfaction: Satisfaction; comment: string; createdAt: string }
export interface DayInfo { day: string; capacity: number; booked: number; closed: boolean }
export interface Message { id: string; customerId: string; orderId: string | null; senderRole: Role; body: string; createdAt: string; readAt: string | null; deleted: boolean; reactions: Record<string, string> }
export interface Settings { businessName: string; gcashNumber: string; defaultCapacity: number; deliveryFee: number; targetMarginPct: number; maxUploadMb: number; bannerPath: string | null; bannerTitle: string; bannerSubtitle: string; deliveredBannerPath: string | null; chefPath: string | null; payCashEnabled: boolean; payGcashEnabled: boolean; gcashName: string; gcashQr: string }
export interface Snapshot {
  menu: MenuItem[]; ingredients: Ingredient[]; recipes: RecipeLine[]; expenses: Expense[];
  orders: Order[]; customers: Profile[]; messages: Message[]; settings: Settings; feedback: Feedback[];
}
export interface Release { app: 'client' | 'admin'; latestVersion: string; minVersion: string; apkUrl: string; notes: string; forceUpdate: boolean; latestBuild?: number | null; apkSha256?: string | null }
export interface OrderDraft { key: string; date: string; time: string; method: PayMethod; cashFor?: number | null; pay?: GcashPayment | null; note: string; items: { id: string; qty: number }[]; proofPath?: string | null }

export interface Repo {
  mode: 'supabase' | 'demo';
  getProfile(): Promise<Profile | null>;
  signUp(email: string, password: string, p: Pick<Profile, 'fullName' | 'mobile' | 'location' | 'address'>): Promise<Profile>;
  signIn(email: string, password: string): Promise<Profile>;
  signOut(): Promise<void>;
  /** Turns the signed-in account into an admin if the invite code is right (server checks it). */
  claimAdmin(code: string): Promise<Profile>;
  adminCode(): Promise<string>;
  regenerateAdminCode(): Promise<string>;
  updateProfile(patch: Partial<Pick<Profile, 'fullName' | 'mobile' | 'location' | 'address' | 'avatarPath'>>): Promise<Profile>;
  load(profile: Profile): Promise<Snapshot>;
  availability(from: string, to: string): Promise<DayInfo[]>;
  placeOrder(d: OrderDraft): Promise<Order>;
  setOrderStatus(id: string, s: OrderStatus): Promise<void>;
  setPaymentStatus(id: string, s: PayStatus): Promise<void>;
  /** Admin collects payment at the door: how it was really paid, cash received and change given. Marks the order paid. */
  collectPayment(id: string, p: { method: 'cash' | 'gcash'; received: number; change: number; ref?: string; wallet?: string; paidOn?: string; proofPath?: string | null }): Promise<void>;
  attachProof(id: string, path: string): Promise<void>;
  /** Customer (cash on delivery): how much they will hand over, so the rider brings change. null clears it. */
  setCashFor(id: string, amount: number | null): Promise<void>;
  /** Customer (GCash): reference number, amount and date of the payment (+ screenshot). Waits for the admin to approve. */
  submitPayment(id: string, p: GcashPayment): Promise<void>;
  /** Admin: the GCash payment could not be verified; the order goes back to Unpaid. */
  rejectPayment(id: string, reason: string): Promise<void>;
  proposeReschedule(id: string, date: string, time: string): Promise<void>;
  respondReschedule(id: string, accept: boolean): Promise<void>;
  confirmSchedule(id: string): Promise<void>;
  cancelOrder(id: string): Promise<void>;
  /** Creates or updates a dish and returns its id. */
  saveMenuItem(m: Omit<MenuItem, 'id' | 'sortOrder'> & { id?: string }): Promise<string>;
  /** Removes a dish. Past orders keep its name; its recipe lines are removed with it. */
  deleteMenuItem(id: string): Promise<void>;
  /** Customer rates a delivered order (once). */
  submitFeedback(orderId: string, f: { rating: number; satisfaction: Satisfaction; comment: string }): Promise<void>;
  saveIngredient(i: Omit<Ingredient, 'id'> & { id?: string }): Promise<void>;
  deleteIngredient(id: string): Promise<void>;
  saveRecipe(menuItemId: string, lines: Omit<RecipeLine, 'menuItemId'>[]): Promise<void>;
  addExpense(e: Omit<Expense, 'id'>): Promise<void>;
  deleteExpense(id: string): Promise<void>;
  setDay(day: string, capacity: number, closed: boolean): Promise<void>;
  sendMessage(customerId: string, orderId: string | null, body: string): Promise<void>;
  /** Marks the other side's messages in this thread as read (shows "Seen" to them). */
  markThreadRead(customerId: string): Promise<void>;
  /** Unsend one of my own messages. */
  deleteMessage(id: string): Promise<void>;
  /** React with an emoji (same emoji again, or null, removes my reaction). */
  reactMessage(id: string, emoji: string | null): Promise<void>;
  saveSettings(s: Settings): Promise<void>;
  /** Admin: which payment options customers see, and the store's GCash name, number and QR text. */
  savePayment(p: PaymentOptions): Promise<void>;
  saveGraphics(g: { deliveredBannerPath: string | null; chefPath: string | null }): Promise<void>;
  saveBanner(b: { path: string | null; title: string; subtitle: string }): Promise<void>;
  uploadMedia(bucket: Bucket, path: string, blob: Blob): Promise<void>;
  mediaUrl(bucket: Bucket, path: string): Promise<string | null>;
  subscribe(cb: () => void): () => void;
  latestRelease(app: 'client' | 'admin'): Promise<Release | null>;
  publishRelease(r: Release): Promise<void>;
}
