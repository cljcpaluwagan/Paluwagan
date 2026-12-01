import { useEffect, useState } from 'react';
import { APP_NAME, APP_VERSION } from '../env';
import { installedBuild } from '../lib/updater';

export const DEVELOPER = 'Dexter M. Mornaol';
/** Version (+ build number inside the Android app), developer credit and an optional "Check for updates" link. */
export function AppFooter({ className = '', prefix, extra, check = false }: { className?: string; prefix?: string; extra?: string; check?: boolean }) {
  const [build, setBuild] = useState<number | null>(null);
  useEffect(() => { void installedBuild().then(setBuild); }, []);
  return (
    <div className={'text-center text-[11px] leading-relaxed ' + className}>
      <p>{prefix ? prefix + ' · ' : ''}{APP_NAME} · v{APP_VERSION}{build ? ` (build ${build})` : ''}{extra ? ' · ' + extra : ''}</p>
      <p>System Developer: <b>{DEVELOPER}</b></p>
      {check && <button type="button" className="mt-1 font-bold underline" onClick={() => window.dispatchEvent(new Event('eatmate-check-update'))}>Check for updates</button>}
    </div>
  );
}
