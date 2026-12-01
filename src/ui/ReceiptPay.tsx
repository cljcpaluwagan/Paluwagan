import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Camera, CheckCircle2, Image as ImageIcon, TriangleAlert } from 'lucide-react';
import { useApp } from '../data/store';
import { addDays, peso, todayISO } from '../lib/format';
import { cropImage } from '../lib/image';
import { METHODS } from '../lib/receipt';
import { scanReceipt } from '../lib/ocr';
import { cacheImage, prepareImage } from '../lib/media';
import { PayAccountView } from './PayAccount';
import { Field } from './kit';
import type { GcashPayment } from '../types';

/** What the customer fills in (or the app reads from the GCash receipt). */
export interface PayEntry { wallet: string; amount: string; reference: string; paidOn: string; proof: string | null }
export const emptyPay = (): PayEntry => ({ wallet: 'GCash', amount: '', reference: '', paidOn: todayISO(), proof: null });
export const payEntryActive = (e: PayEntry) => !!(e.reference.trim() || e.amount.trim() || e.proof);
export function payEntryError(e: PayEntry, total: number): string | null {
  if (!e.wallet) return 'Choose the bank or e-wallet you used.';
  if (e.reference.replace(/[^A-Za-z0-9]/g, '').length < 6) return 'Enter the reference number from your GCash receipt.';
  const amt = Number(e.amount.replace(/,/g, ''));
  if (!(amt > 0)) return 'Enter the amount you sent.';
  if (amt < total) return `The amount sent must be at least ${peso(total)}.`;
  if (!e.paidOn) return 'Enter the date you paid.';
  if (e.paidOn < addDays(todayISO(), -7) || e.paidOn > todayISO()) return 'The payment date must be within the last 7 days.';
  return null;
}
export const toGcashPayment = (e: PayEntry): GcashPayment => ({ wallet: e.wallet, ref: e.reference.trim(), amount: Number(e.amount.replace(/,/g, '')), paidOn: e.paidOn, proofPath: e.proof });

function Overlay({ children }: { children: ReactNode }) { return <div className="fixed inset-0 z-[90] grid place-items-center bg-black/55 p-6"><div className="card w-full max-w-sm text-center">{children}</div></div>; }

/** Same steps as the Paluwagan app: 1) send the money, 2) the app READS your GCash screenshot, 3) check amount, reference and date. The store then approves it. */
export function ReceiptPayForm({ total, entry, onChange, ownerFolder, nested = false }: { total: number; entry: PayEntry; onChange: (e: PayEntry) => void; ownerFolder?: string; nested?: boolean }) {
  const box = nested ? 'mt-4 border-t pt-4' : 'card mt-3';   // inside another card the steps are plain sections, not cards in a card
  const { snap, toast } = useApp(); const limit = snap.settings.maxUploadMb;
  const cur = useRef(entry); cur.current = entry;
  const patch = (p: Partial<PayEntry>) => { const n = { ...cur.current, ...p }; cur.current = n; onChange(n); };
  const [preview, setPreview] = useState(''); const [crop, setCrop] = useState(''); const [whole, setWhole] = useState(false);
  const [reading, setReading] = useState(false); const [prog, setProg] = useState(0); const [shown, setShown] = useState(0);
  const [msg, setMsg] = useState(''); const [result, setResult] = useState<{ kind: 'ok' | 'warn' | 'fail'; title: string; text: string; detail?: string } | null>(null);
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null), url = useRef(''), cropUrl = useRef('');
  useEffect(() => { if (!reading) return; setShown(0); const t = window.setInterval(() => setShown(s => Math.min(0.92, s + 0.008)), 250); return () => window.clearInterval(t); }, [reading]);
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); if (cropUrl.current) URL.revokeObjectURL(cropUrl.current); }, []);
  const clearPicture = () => { if (url.current) URL.revokeObjectURL(url.current); if (cropUrl.current) URL.revokeObjectURL(cropUrl.current); url.current = ''; cropUrl.current = ''; setPreview(''); setCrop(''); setWhole(false); };

  const pick = async (picked?: File) => {
    if (!picked) return;
    setMsg(''); setReading(true); setProg(0); clearPicture(); url.current = URL.createObjectURL(picked); setPreview(url.current);
    // the screenshot is also kept for the store, so they can compare it with their GCash history
    void (async () => { try { const { blob, ext } = await prepareImage(picked, limit, { maxDim: 1600 }); patch({ proof: await cacheImage('user-uploads', blob, ext, ownerFolder) }); } catch (e) { toast(e instanceof Error ? e.message : 'Could not use that photo', 'err'); } })();
    try {
      const r = await scanReceipt(picked, setProg);
      if (r.focus) { try { cropUrl.current = URL.createObjectURL(await cropImage(picked, r.focus)); setCrop(cropUrl.current); } catch { /* keep the whole picture */ } }
      patch({ wallet: r.method ?? cur.current.wallet, amount: r.amount !== undefined ? String(r.amount) : cur.current.amount, reference: r.reference ?? cur.current.reference, paidOn: r.paidAt ?? (cur.current.paidOn || todayISO()) });
      const found = [r.amount, r.reference].filter(x => x !== undefined).length;
      if (found === 2) { setMsg('Filled in from your receipt. Please check every box before placing the order.'); setResult({ kind: 'ok', title: 'Receipt read successfully', text: 'Amount, reference number and date are filled in. Please check them.' }); }
      else if (found > 0) { setMsg('We could only read part of it. Please fill in the empty boxes.'); setResult({ kind: 'warn', title: 'Only part of it was read', text: 'Please fill in the empty boxes yourself.' }); }
      else { setMsg('Nothing could be read from this picture. Please type the details from your receipt.'); setResult({ kind: 'fail', title: 'Could not read the receipt', text: 'Try a clearer, full screenshot, or type the details yourself.' }); }
    } catch (e: any) { setMsg('The picture could not be read automatically. Please type the details from your receipt.'); setResult({ kind: 'fail', title: 'Could not read the receipt', text: 'Please type the details from your receipt.', detail: String(e?.message || '').slice(0, 140) }); }
    finally { setReading(false); }
  };
  const err = payEntryActive(entry) ? payEntryError(entry, total) : null;
  return (
    <div>
      <div className={nested ? '' : 'card'}><b>1. Send the money to the store</b><div className="mt-2"><PayAccountView amount={total} /></div></div>
      <div className={box} style={nested ? { borderColor: 'var(--line)' } : undefined}><b>2. Add the screenshot of your GCash receipt</b>
        <p className="mt-1 text-[12.5px] text-[color:var(--muted)]">The app reads it and fills in the boxes below. The store also sees the picture to verify your payment.</p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="button" className="btn-line btn-sm !px-2 whitespace-nowrap" disabled={reading} onClick={() => cam.current?.click()}><Camera size={15} /> Take photo</button>
          <button type="button" className="btn-line btn-sm !px-2 whitespace-nowrap" disabled={reading} onClick={() => gal.current?.click()}><ImageIcon size={15} /> Choose</button>
        </div>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        <input ref={gal} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        {preview ? <div className="mt-3"><img className="mx-auto max-h-72 w-full rounded-2xl bg-black/5 object-contain" src={crop && !whole ? crop : preview} alt={crop && !whole ? 'Reference number and date' : 'Receipt'} />
          {crop && <button type="button" className="btn-line btn-sm mt-2" onClick={() => setWhole(w => !w)}>{whole ? 'Zoom to reference & date' : 'Show whole receipt'}</button>}</div>
          : <div className="mt-3 grid h-28 place-items-center rounded-2xl bg-black/[.04] text-[13px] text-[color:var(--muted)]"><span className="flex items-center gap-2"><ImageIcon size={20} /> Your receipt will show here</span></div>}
        {msg && <p className="mt-2 rounded-xl bg-black/[.04] p-2.5 text-[12.5px]">{msg}</p>}
      </div>
      <div className={box} style={nested ? { borderColor: 'var(--line)' } : undefined}><b>3. Check the details</b>
        <Field label="Bank or e-wallet"><select className="input" value={entry.wallet} onChange={e => patch({ wallet: e.target.value })}><option value="">Choose…</option>{METHODS.map(m => <option key={m}>{m}</option>)}</select></Field>
        <Field label="Amount sent (₱)"><input className="input" inputMode="decimal" value={entry.amount} onChange={e => patch({ amount: e.target.value })} placeholder={String(total)} /></Field>
        <Field label="Reference number"><input className="input" value={entry.reference} maxLength={40} autoCapitalize="characters" onChange={e => patch({ reference: e.target.value })} /></Field>
        <Field label="Date paid"><input className="input" type="date" min={addDays(todayISO(), -7)} max={todayISO()} value={entry.paidOn} onChange={e => patch({ paidOn: e.target.value })} /></Field>
        {err ? <p className="mt-3 flex items-start gap-2 rounded-xl bg-red-50 p-2.5 text-[12.5px] text-red-800"><TriangleAlert size={16} className="mt-0.5 flex-none" />{err}</p>
          : <p className="mt-3 text-[12px] text-[color:var(--muted)]">The store checks the reference number in their GCash history and approves it. Then your order shows as <b>Paid</b>.</p>}
      </div>
      {reading && <Overlay><b className="text-[17px]">Reading your receipt…</b><p className="mt-1 text-[13px] text-[color:var(--muted)]">Please wait. The boxes fill in by themselves.</p>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-black/10"><div className="h-full rounded-full bg-gold transition-all" style={{ width: `${Math.round(Math.max(prog, shown) * 100)}%` }} /></div></Overlay>}
      {result && <Overlay>{result.kind === 'ok' ? <CheckCircle2 className="mx-auto text-green-600" size={40} /> : <TriangleAlert className={'mx-auto ' + (result.kind === 'warn' ? 'text-amber-500' : 'text-red-600')} size={40} />}
        <b className="mt-2 block text-[17px]">{result.title}</b><p className="mt-1 text-[13px] text-[color:var(--muted)]">{result.text}</p>{result.detail && <small className="mt-1 block text-[11px] text-[color:var(--muted)]">{result.detail}</small>}
        <button type="button" className="btn mt-4" onClick={() => setResult(null)}>OK</button></Overlay>}
    </div>
  );
}
