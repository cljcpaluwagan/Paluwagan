import { useCallback, useEffect } from 'react';
import { applyLiveUpdate } from '../lib/liveUpdate';

/** Silent: ordinary updates download in the background and apply the next time the app opens. No banner, no pop-up.
 *  A new APK is only offered when the person taps Settings -> "Check for updates". */
export default function UpdateBanner() {
  const check = useCallback(async () => { try { await applyLiveUpdate(false); } catch { /* offline or blocked: try again later */ } }, []);
  useEffect(() => {
    check();
    const t = window.setInterval(check, 30 * 60 * 1000);
    let off: (() => void) | undefined;
    import('@capacitor/app').then(({ App }) => App.addListener('appStateChange', s => { if (s.isActive) check(); }).then(h => { off = () => h.remove(); })).catch(() => { /* web */ });
    return () => { window.clearInterval(t); off?.(); };
  }, [check]);
  return null;
}
