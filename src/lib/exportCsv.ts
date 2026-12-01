/** Exports rows as CSV. Uses the Android share sheet when available (WebView blocks plain downloads), else a normal download. */
export async function exportCsv(filename: string, rows: (string | number)[][]): Promise<void> {
  const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const text = '\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\n');
  const file = new File([text], filename, { type: 'text/csv' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) { try { await nav.share({ files: [file], title: filename }); return; } catch { /* cancelled → fall through */ } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
