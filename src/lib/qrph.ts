// QR Ph / EMVCo payment QR checks. The Cashier uploads their own GCash / Maya "Receive money" QR once; the app reads the text inside it,
// checks that it is a real, untampered, REUSABLE (static) code, and then redraws a clean QR for members to download.
// Only the text is stored, never a picture.
export const crc16 = (s: string): string => {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) { crc ^= s.charCodeAt(i) << 8; for (let j = 0; j < 8; j++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff; }
  return crc.toString(16).toUpperCase().padStart(4, '0');
};
function tlv(s: string): [string, string][] | null {
  const out: [string, string][] = []; let i = 0;
  while (i < s.length) {
    if (i + 4 > s.length) return null;
    const tag = s.slice(i, i + 2), len = s.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(len)) return null;
    const n = Number(len); if (i + 4 + n > s.length) return null;
    out.push([tag, s.slice(i + 4, i + 4 + n)]); i += 4 + n;
  }
  return out;
}
export type QrCheck = { ok: true; name?: string; city?: string } | { ok: false; error: string };
export function checkQrPayload(raw: string): QrCheck {
  const p = (raw || '').trim();
  if (p.length < 30 || p.length > 700 || !/^[\x20-\x7e]+$/.test(p)) return { ok: false, error: 'That is not a payment QR.' };
  if (!p.startsWith('000201')) return { ok: false, error: 'That is not a QR Ph payment code. Use the "Receive Money" QR from GCash or Maya.' };
  const t = tlv(p); if (!t) return { ok: false, error: 'The QR is damaged or incomplete. Try a clearer screenshot.' };
  const last = t[t.length - 1];
  if (last[0] !== '63' || last[1].length !== 4 || crc16(p.slice(0, -4)) !== last[1].toUpperCase()) return { ok: false, error: 'The QR failed its safety check (it may be edited or damaged). Take a new screenshot.' };
  const get = (tag: string) => t.find(x => x[0] === tag)?.[1];
  if (get('01') !== '11') return { ok: false, error: 'That QR is for one single payment only. Use your reusable "Receive Money" QR.' };
  return { ok: true, name: get('59'), city: get('60') };
}
/** Digits only. "+63 917 123 4567" -> "09171234567". */
export const normalizeNumber = (s: string) => { const d = (s || '').replace(/[\s()-]/g, '').replace(/^\+/, ''); return /^639\d{9}$/.test(d) ? '0' + d.slice(2) : d; };
export const WALLETS = ['GCash', 'Maya', 'GoTyme', 'SeaBank'];
export function checkAccount(a: { method: string; name: string; number: string }): string | null {
  if (a.method.trim().length < 2) return 'Choose GCash, Maya or the bank.';
  if (a.name.trim().length < 2 || a.name.length > 80) return 'Enter the account name (2 to 80 letters).';
  const n = normalizeNumber(a.number);
  if (WALLETS.includes(a.method) ? !/^09\d{9}$/.test(n) : !/^\d{6,25}$/.test(n)) return WALLETS.includes(a.method) ? 'Enter the 11-digit mobile number (09XX XXX XXXX).' : 'Enter the account number (digits only).';
  return null;
}
