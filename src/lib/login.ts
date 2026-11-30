import { LOGIN_DOMAIN } from '../config';

/** 09XXXXXXXXX from 09.., +639.., 639.. (spaces and dashes allowed). null = not a valid PH mobile number. */
export function normalizeMobile(p: string): string | null {
  let d = p.replace(/[^\d+]/g, '').replace(/^\+/, ''); if (/^639\d{9}$/.test(d)) d = '0' + d.slice(2);
  return /^09\d{9}$/.test(d) ? d : null;
}
/** What Supabase signs in with: a username or mobile number becomes a private address; a real email (older accounts) is used as typed. null = neither. */
export function loginId(input: string): string | null {
  const s = input.trim(); if (s.includes('@')) return /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(s) ? s.toLowerCase() : null;
  const m = normalizeMobile(s); if (m) return `${m}@${LOGIN_DOMAIN}`;
  return /^[a-z0-9][a-z0-9._-]{1,31}$/i.test(s) ? `${s.toLowerCase()}@${LOGIN_DOMAIN}` : null;   // a plain username (letters, numbers . _ -)
}
/** The username to show for an account: the mobile number (hidden address stripped), else the real email, else the phone. */
export const usernameOf = (p: { email?: string | null; phone?: string | null }) => (p.email && p.email.toLowerCase().endsWith('@' + LOGIN_DOMAIN) ? p.email.split('@')[0] : p.email || p.phone || '—');
/** The email to show on screen: the private mobile-number address is hidden. */
export const shownEmail = (e?: string | null) => (e && !e.toLowerCase().endsWith('@' + LOGIN_DOMAIN) ? e : undefined);
/** The rule for a username a member picks for themselves (the database checks it again). null = fine, otherwise what to tell them. */
export function usernameIssue(input: string): string | null {
  const u = input.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,19}$/.test(u)) return 'Username must be 3 to 20 letters or numbers (you may also use . _ -).';
  return null;
}
