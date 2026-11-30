import { useCallback, useEffect } from 'react';
import { applyLiveUpdate, applyPendingNow } from '../lib/liveUpdate';

/** Silent: ordinary updates download in the background and switch on when the app goes to the background (so the next time it opens it is already new). No banner, no pop-up.
 *  A new APK is only offered when the person taps Settings -> "Check for updates". */
export default function UpdateBanner() {
  const check = useCallback(async () => { try { await applyLiveUpdate(false); } catch { /* offline or blocked: try again later */ } }, []);
  useEffect(() => {
    check();
    const t = window.setInterval(check, 30 * 60 * 1000);
    let off: (() => void) | undefined;
    import('@capacitor/app').then(({ App }) => App.addListener('appStateChange', s => { if (s.isActive) check(); else applyPendingNow(); }).then(h => { off = () => h.remove(); })).catch(() => { /* web */ });
    return () => { window.clearInterval(t); off?.(); };
  }, [check]);
  return null;
}
