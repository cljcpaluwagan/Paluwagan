import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, Download, Loader2 } from 'lucide-react';
import logo from '../assets/logo.png';
import { repo } from '../data/repo';
import { APP_NAME, APP_ROLE, APP_VERSION } from '../env';
import { downloadAndInstall, installedBuild, isAndroidApp } from '../lib/updater';
import { cmpVersion } from '../lib/version';
import type { Release } from '../types';

const RECHECK_MS = 6 * 3600 * 1000;       // re-check when the app comes back to the foreground, at most every 6 hours
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } } };

/** A newer version, or the same version with a higher build number. */
async function isNewer(r: Release) {
  const c = cmpVersion(APP_VERSION, r.latestVersion);
  if (c < 0) return true;
  if (c > 0 || r.latestBuild == null) return false;
  const b = await installedBuild();
  return b != null && r.latestBuild > b;
}

/** Checks quietly on start and whenever the app returns to the foreground. Shows a popup only when a NEWER build exists;
 *  "Update now" downloads the APK inside the app and opens Android's installer (one tap + Install). */
export function UpdateGate({ children }: { children: ReactNode }) {
  const [rel, setRel] = useState<Release | null>(null);
  const [hidden, setHidden] = useState(false);
  const [pct, setPct] = useState<number | null>(null);      // null = not downloading
  const [note, setNote] = useState('');
  const [latest, setLatest] = useState(false);               // "you are up to date" (manual check only)
  const manual = useRef(false);

  useEffect(() => {
    let alive = true;
    const check = async () => {
      const wasManual = manual.current; manual.current = false;
      if (!navigator.onLine) { if (wasManual) setNote('You are offline.'); return; }
      store.set('upd-last', String(Date.now()));
      const r = await repo.latestRelease(APP_ROLE).catch(() => null);
      if (!alive) return;
      if (r && await isNewer(r)) { setRel(r); setHidden(false); setLatest(false); if (wasManual) store.set('upd-skip', ''); }
      else { setRel(null); if (wasManual) setLatest(true); }
    };
    void check();
    const onVis = () => { if (document.visibilityState === 'visible' && Date.now() - Number(store.get('upd-last') || 0) > RECHECK_MS) void check(); };
    const onManual = () => { manual.current = true; setNote(''); void check(); };
    document.addEventListener('visibilitychange', onVis); window.addEventListener('eatmate-check-update', onManual);
    return () => { alive = false; document.removeEventListener('visibilitychange', onVis); window.removeEventListener('eatmate-check-update', onManual); };
  }, []);

  const forced = !!rel && (rel.forceUpdate || cmpVersion(APP_VERSION, rel.minVersion) < 0);
  const today = new Date().toISOString().slice(0, 10);
  const snoozed = !!rel && !forced && store.get('upd-skip') === `${rel.latestVersion}:${rel.latestBuild ?? ''}:${today}`;
  const show = !!rel && !hidden && !snoozed;

  async function update() {
    if (!rel) return;
    setNote(''); setPct(0);
    try {
      const r = await downloadAndInstall(rel.apkUrl, p => setPct(p), rel.apkSha256);
      setNote(r === 'needs-permission' ? 'Turn ON “Allow from this source” for this app, then come back here and tap Update now again.' : isAndroidApp() ? 'Almost done — tap Install on the screen that opened.' : '');
    } catch (e) { setNote(e instanceof Error ? e.message : 'Could not download the update. Check your internet and try again.'); }
    setPct(null);
  }

  return (
    <>
      {children}
      {show && rel && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/85 p-6" role="alertdialog" aria-modal="true" aria-label="Update available">
          <div className="pop w-full max-w-[340px] rounded-3xl border border-gold/50 p-6 text-center" style={{ background: 'radial-gradient(120% 90% at 50% 0%,#6b2d0a,#1d0f07 70%)' }}>
            <img src={logo} alt="" className="mx-auto h-24 w-24 object-contain drop-shadow-[0_0_20px_rgba(232,184,47,.4)]" />
            <h2 className="mt-3 font-display text-[22px] font-bold text-gold">New version available</h2>
            <p className="mt-1 text-[13px] text-white/70">{APP_NAME} <b className="text-gold-2">v{rel.latestVersion}{rel.latestBuild ? ` (build ${rel.latestBuild})` : ''}</b> is ready.<br />You have v{APP_VERSION}.</p>
            {rel.notes && <p className="mt-3 whitespace-pre-line rounded-xl bg-white/5 p-3 text-left text-[12.5px] text-white/75">{rel.notes}</p>}
            {pct !== null ? (
              <div className="mt-5"><div className="h-3 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-gold transition-all" style={{ width: `${Math.max(4, pct)}%` }} /></div>
                <p className="mt-2 flex items-center justify-center gap-2 text-[13px] font-semibold text-white/80"><Loader2 size={15} className="animate-spin" /> Downloading… {pct}%</p></div>
            ) : <button className="btn mt-5" onClick={() => void update()}><Download size={18} /> Update now</button>}
            {note && <p className="mt-3 rounded-xl bg-white/10 p-2.5 text-[12px] font-semibold text-gold-2">{note}</p>}
            {pct === null && !note && <p className="mt-2 text-[11px] text-white/45">{isAndroidApp() ? 'The update downloads here, then Android asks you to tap Install.' : 'Open the downloaded file and tap Install.'}</p>}
            {forced ? <p className="mt-3 text-[11px] font-semibold text-gold-2">This update is required to continue.</p>
              : pct === null && <button className="mt-3 text-[13px] font-semibold text-white/60 underline" onClick={() => { store.set('upd-skip', `${rel.latestVersion}:${rel.latestBuild ?? ''}:${today}`); setHidden(true); }}>Later</button>}
          </div>
        </div>
      )}
      {(latest || (note && !rel)) && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/60 p-6" onClick={() => { setLatest(false); setNote(''); }}>
          <div className="pop w-full max-w-[300px] rounded-3xl bg-white p-6 text-center shadow-2xl">
            <CheckCircle2 size={44} className="mx-auto text-green-600" />
            <p className="mt-2 font-display text-[18px] font-bold">{note || 'You have the latest version'}</p>
            {!note && <p className="mt-1 text-[12.5px] text-[color:var(--muted)]">{APP_NAME} v{APP_VERSION}</p>}
            <button className="btn btn-sm mt-4" onClick={() => { setLatest(false); setNote(''); }}>OK</button>
          </div>
        </div>
      )}
    </>
  );
}
