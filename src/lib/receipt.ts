// Reads the text of a bank / e-wallet receipt screenshot and picks out bank, amount, reference number and date.
// OCR is never perfect, so the member always reviews the result and the Cashier checks the picture.
export interface ParsedReceipt { method?: string; amount?: number; reference?: string; paidAt?: string }

export const METHODS = ['GCash', 'Maya', 'GoTyme', 'SeaBank', 'BPI', 'BDO', 'UnionBank', 'Metrobank', 'Landbank', 'Security Bank', 'PNB', 'RCBC', 'China Bank', 'Bank transfer', 'Other'];
const BANKS: [RegExp, string][] = [
  [/g\s?cash/i, 'GCash'], [/pay\s?maya|\bmaya\b/i, 'Maya'], [/go\s?tyme/i, 'GoTyme'], [/sea\s?bank/i, 'SeaBank'],
  [/\bbpi\b/i, 'BPI'], [/\bbdo\b/i, 'BDO'], [/union\s?bank|\bubp\b/i, 'UnionBank'], [/metro\s?bank/i, 'Metrobank'],
  [/land\s?bank|\blbp\b/i, 'Landbank'], [/security\s?bank/i, 'Security Bank'], [/\bpnb\b/i, 'PNB'], [/\brcbc\b/i, 'RCBC'],
  [/china\s?bank/i, 'China Bank'], [/insta\s?pay|pesonet|bank transfer|fund transfer/i, 'Bank transfer'],
];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONEY = /\d{1,3}(?:,\d{3})+\.\d{2}|\d+\.\d{2}/g;
const IGNORE = /fee|balance|available|change|charge/i;
const LABEL = /amount|total|sent|you paid|paid|transfer/i;

export function detectMethod(text: string): string | undefined {
  let best: { i: number; name: string } | undefined;
  for (const [re, name] of BANKS) { const m = re.exec(text); if (m && (!best || m.index < best.i)) best = { i: m.index, name }; }   // the app named first is the sender
  return best?.name;
}
export function detectAmount(text: string): number | undefined {
  const lines = text.split(/\r?\n/);
  const toNum = (s: string) => Number(s.replace(/,/g, ''));
  for (let i = 0; i < lines.length; i++) {          // a labelled line first ("Amount Sent", "Total Amount")
    if (!LABEL.test(lines[i]) || IGNORE.test(lines[i])) continue;
    const m = (lines[i].match(MONEY) || [])[0] ?? (!IGNORE.test(lines[i + 1] || '') ? ((lines[i + 1] || '').match(MONEY) || [])[0] : undefined);
    if (m && toNum(m) > 0) return toNum(m);
  }
  for (const l of lines) { if (IGNORE.test(l)) continue; const m = (l.match(MONEY) || [])[0]; if (m && toNum(m) > 0) return toNum(m); }
  const sym = /(?:php|₱|\bp)\s?(\d{1,3}(?:,\d{3})*|\d+)(?:\.\d{1,2})?\b/i.exec(text);
  return sym ? toNum(sym[1]) || undefined : undefined;
}
export function detectReference(text: string): string | undefined {
  const lines = text.split(/\r?\n/);
  const clean = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  for (let i = 0; i < lines.length; i++) {
    const m = /ref(?:erence)?\.?\s*(?:no|number|num|id|code|#)?\.?\s*[:#]?\s*(.*)$/i.exec(lines[i]);
    if (!m) continue;
    let v = clean(m[1].split(/\s{3,}/)[0]);
    if (v.length < 6 && lines[i + 1]) v = clean(lines[i + 1].split(/\s{3,}/)[0]);          // value on the next line
    if (v.length >= 6) return v.slice(0, 40);
  }
  const g = /\b\d{4}\s\d{3}\s\d{6}\b/.exec(text);                                        // GCash style 13 digits
  return g ? clean(g[0]) : undefined;
}
export function detectDate(text: string): string | undefined {
  const iso = /\b(20\d{2})-(\d{2})-(\d{2})\b/.exec(text); if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i.exec(text);
  if (!m) return undefined;
  return `${m[3]}-${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`;
}
export function parseReceipt(text: string): ParsedReceipt {
  return { method: detectMethod(text), amount: detectAmount(text), reference: detectReference(text), paidAt: detectDate(text) };
}
