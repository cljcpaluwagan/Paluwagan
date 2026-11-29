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
const fixOcr = (t: string) => t.replace(/(\d)[,\s](\d{2})(?!\d)(?=\s*$)/gm, '$1.$2');   // "103 00" or "103,00" at the end of a line -> "103.00"
const IGNORE = /fee|balance|available|change|charge/i;
const LABEL = /amount|total|sent|you paid|paid|transfer/i;

export function detectMethod(text: string): string | undefined {
  let best: { i: number; name: string } | undefined;
  for (const [re, name] of BANKS) { const m = re.exec(text); if (m && (!best || m.index < best.i)) best = { i: m.index, name }; }   // the app named first is the sender
  if (best) return best.name;
  if (/\b\d{4}\s?\d{3}\s?\d{6}\b/.test(text) || /total amount sent|express send|carbon footprint/i.test(text)) return 'GCash';   // the GCash receipt layout, when the logo text itself was not readable
  return undefined;
}
export function detectAmount(raw: string): number | undefined {
  const text = fixOcr(raw), lines = text.split(/\r?\n/);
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
  const g = /\b\d{4}\s?\d{3}\s?\d{6}\b/.exec(text);                                    // GCash style 13 digits
  return g ? clean(g[0]) : undefined;
}
export function detectDate(text: string): string | undefined {
  const ok = (y: number, mo: number, d: number) => mo >= 1 && mo <= 12 && d >= 1 && d <= 31 && y >= 2020 && y <= 2100 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : undefined;
  const mon = (w: string) => MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1;
  let m = /\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(text); if (m) { const r = ok(+m[1], +m[2], +m[3]); if (r) return r; }
  m = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i.exec(text); if (m) { const r = ok(+m[3], mon(m[1]), +m[2]); if (r) return r; }   // Nov 28, 2026
  m = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?,?\s+(20\d{2})\b/i.exec(text); if (m) { const r = ok(+m[3], mon(m[2]), +m[1]); if (r) return r; }       // 28 Nov 2026
  m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})\b/.exec(text); if (m) { const r = +m[1] > 12 ? ok(+m[3], +m[2], +m[1]) : ok(+m[3], +m[1], +m[2]); if (r) return r; }                   // 11/28/2026 (month first, as in the Philippines)
  return undefined;
}
export function parseReceipt(text: string): ParsedReceipt {
  return { method: detectMethod(text), amount: detectAmount(text), reference: detectReference(text), paidAt: detectDate(text) };
}

/** Combines the results of several reading passes: the first value found for each box wins. */
export function mergeReceipts(a: ParsedReceipt, b: ParsedReceipt): ParsedReceipt {
  return { method: a.method ?? b.method, amount: a.amount ?? b.amount, reference: a.reference ?? b.reference, paidAt: a.paidAt ?? b.paidAt };
}
export const receiptComplete = (r: ParsedReceipt) => !!r.method && r.amount !== undefined && !!r.reference;

/** A box in the picture, as fractions (0 to 1) of its width and height. */
export interface Box { x: number; y: number; w: number; h: number }
export interface OcrLine { text: string; bbox: { x0: number; y0: number; x1: number; y1: number } }

/** Finds the lines of the Reference number and the date, and returns one box around them (pixels of the scanned picture). Used to zoom the preview to what matters. */
export function findFocusBox(lines: OcrLine[], r: ParsedReceipt): { x0: number; y0: number; x1: number; y1: number } | undefined {
  const clean = (t: string) => t.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const hit = lines.filter(l => {
    if (!l.bbox || !l.text.trim()) return false;
    const refLine = /\bref(?:erence)?\b/i.test(l.text) || (!!r.reference && r.reference.length >= 6 && clean(l.text).includes(r.reference));
    return refLine || (!!r.paidAt && detectDate(l.text) === r.paidAt);
  });
  if (!hit.length) return undefined;
  return { x0: Math.min(...hit.map(l => l.bbox.x0)), y0: Math.min(...hit.map(l => l.bbox.y0)), x1: Math.max(...hit.map(l => l.bbox.x1)), y1: Math.max(...hit.map(l => l.bbox.y1)) };
}
