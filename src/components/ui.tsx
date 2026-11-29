import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
export const Btn = ({ children, onClick, tone = 'main', disabled, className = '' }: { children: React.ReactNode; onClick?: () => void; tone?: 'main' | 'ghost' | 'danger'; disabled?: boolean; className?: string }) =>
  <button className={('btn ' + tone + ' ' + className).trim()} onClick={onClick} disabled={disabled}>{children}</button>;
export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="fld"><small>{label}</small>{children}</label>;
export const Title = ({ children }: { children: React.ReactNode }) => <div className="section-title">{children}</div>;
export const Note = ({ children, tone = 'info' }: { children: React.ReactNode; tone?: 'info' | 'warn' | 'bad' }) => <div className={'note' + (tone === 'info' ? '' : ' ' + tone)}>{children}</div>;
export const Stat = ({ a, b }: { a: string; b: string | number }) => <div className="card stat"><small>{a}</small><b>{b}</b></div>;
export function monthRange(start: string, end: string): string[] {
  const out: string[] = []; let [y, m] = start.split('-').map(Number); const [ey, em] = end.split('-').map(Number);
  while (y < ey || (y === ey && m <= em)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } if (out.length > 120) break; }
  return out;
}

/** Full-screen loading box. Blocks taps while the app is busy reading a picture. progress is 0 to 1 (leave out for a plain spinner). */
export const LoadingModal = ({ title, hint, progress, moving }: { title: string; hint?: string; progress?: number; moving?: boolean }) => createPortal(
  <div className="modal-back" role="alertdialog" aria-busy="true" aria-label={title}>
    <div className="modal-box"><div className="spinner" />
      <b>{title}</b>
      {progress !== undefined && <><div className="progress"><i className={moving ? 'moving' : ''} style={{ width: Math.max(3, Math.round(progress * 100)) + '%' }} /></div><small className="muted">{Math.round(progress * 100)}%</small></>}
      {hint && <small className="muted">{hint}</small>}</div>
  </div>, document.body);   // portal: the cards have a blur effect that would trap a full-screen box inside them
/** Gray picture shown until a real one is added. */
export const GrayImage = ({ icon, label, square }: { icon: React.ReactNode; label: string; square?: boolean }) => <div className={'gray-img' + (square ? ' square' : '')}>{icon}<small>{label}</small></div>;

/** Animated result box: a drawing check mark (ok), warning (warn) or shaking cross (fail), with an OK button. */
export const ResultModal = ({ kind, title, text, detail, onClose }: { kind: 'ok' | 'warn' | 'fail'; title: string; text: string; detail?: string; onClose: () => void }) => createPortal(
  <div className="modal-back" role="alertdialog" aria-label={title}>
    <div className={'modal-box result ' + kind}>
      <svg className="res-icon" viewBox="0 0 52 52" aria-hidden="true"><circle className="res-ring" cx="26" cy="26" r="23" fill="none" strokeWidth="3" />
        {kind === 'ok' && <path className="res-mark" d="M15 27l8 8 15-17" fill="none" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />}
        {kind === 'fail' && <path className="res-mark" d="M18 18l16 16M34 18L18 34" fill="none" strokeWidth="4" strokeLinecap="round" />}
        {kind === 'warn' && <path className="res-mark" d="M26 14v15M26 37v.5" fill="none" strokeWidth="4" strokeLinecap="round" />}</svg>
      <b>{title}</b><small className="muted">{text}</small>{detail && <small className="res-detail">{detail}</small>}
      <button className="btn" onClick={onClose}>OK</button>
    </div>
  </div>, document.body);

/** Whole-number box that can be cleared and retyped (a plain number input kept a stuck "0"). Keeps the value inside min..max. */
export function NumInput({ value, onChange, min = 0, max = 999, disabled }: { value: number; onChange: (n: number) => void; min?: number; max?: number; disabled?: boolean }) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  const [txt, setTxt] = useState(String(value));
  useEffect(() => { setTxt(t => (t !== '' && clamp(Number(t)) === value ? t : String(value))); }, [value]);   // follow outside changes, but never fight the typing
  return <input inputMode="numeric" pattern="[0-9]*" value={txt} disabled={disabled}
    onFocus={e => e.target.select()}
    onChange={e => { const t = e.target.value.replace(/\D/g, '').slice(0, String(max).length); setTxt(t); if (t !== '') onChange(clamp(Number(t))); }}
    onBlur={() => { const n = txt === '' ? clamp(min) : clamp(Number(txt)); setTxt(String(n)); onChange(n); }} />;
}
