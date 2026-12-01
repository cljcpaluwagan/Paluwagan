import React from 'react';
import { RefreshCw } from 'lucide-react';

export default function UpdateProgress({ percent, status, version }: { percent: number; status: string; version?: string }) {
  const value = Math.max(0, Math.min(100, Math.round(percent)));
  return <div className="update-progress-back" role="dialog" aria-modal="true" aria-label="Updating application"><div className="update-progress-card"><div className="update-progress-icon"><RefreshCw size={32} className="update-spin"/></div><h2>Updating Paluwagan</h2>{version && <p className="update-progress-version">Version {version}</p>}<p>{status || 'Preparing update…'}</p><div className="update-progress-track"><i style={{ width: `${value}%` }} /></div><strong className="update-progress-percent">{value}%</strong><small>Please keep the app open until the update finishes.</small></div></div>;
}
