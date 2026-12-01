/** Compares "1.2.3" style versions. Returns <0 if a<b, 0 if equal, >0 if a>b. */
export function cmpVersion(a: string, b: string): number {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (pa[i] || 0) - (pb[i] || 0); if (d) return d; }
  return 0;
}
export const isVersion = (v: string) => /^\d+\.\d+\.\d+$/.test(v);
