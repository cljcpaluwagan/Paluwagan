import { useState } from 'react';
import { Banknote, Smartphone } from 'lucide-react';
import { useApp } from '../data/store';
import { peso } from '../lib/format';
import { checkAccount, normalizeNumber } from '../lib/qrph';
import { GcashSetup, PayAccountView, type GcashAccount } from '../ui/PayAccount';
import { TopBar } from '../ui/kit';
import type { Nav } from './AdminApp';

type Tab = 'cash' | 'gcash';

function Switch({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-2xl border bg-white p-3" style={{ borderColor: 'var(--line)' }}>
      <span className="flex-1"><b className="block text-[15px]">{label}</b><small className="text-[12px] text-[color:var(--muted)]">{hint}</small></span>
      <input type="checkbox" role="switch" className="h-6 w-6 accent-yellow-500" checked={on} onChange={e => onChange(e.target.checked)} />
    </label>
  );
}

/** Admin → More → Payment options. Two tabs: Cash on delivery (hand over cash, rider gives change) and GCash (QR + customer sends a screenshot). */
export function PaymentOptionsPage({ nav }: { nav: Nav }) {
  const { snap, repo, run, toast } = useApp(); const s = snap.settings;
  const [tab, setTab] = useState<Tab>('cash');
  const [cashOn, setCashOn] = useState(s.payCashEnabled); const [gcashOn, setGcashOn] = useState(s.payGcashEnabled);
  const [acct, setAcct] = useState<GcashAccount>({ name: s.gcashName, number: s.gcashNumber, qr: s.gcashQr });
  const flip = (which: Tab, v: boolean) => {
    if (!v && !(which === 'cash' ? gcashOn : cashOn)) return toast('Keep at least one payment option on.', 'err');
    (which === 'cash' ? setCashOn : setGcashOn)(v);
  };
  const save = async () => {
    if (gcashOn) {
      if (!acct.number.trim() && !acct.qr) return toast('GCash is on: add your GCash number or your QR first.', 'err');
      if (acct.number.trim()) { const err = checkAccount({ method: 'GCash', name: acct.name || 'x', number: acct.number }); if (err) return toast(err, 'err'); }
    }
    await run(() => repo.savePayment({ payCashEnabled: cashOn, payGcashEnabled: gcashOn, gcashName: acct.name, gcashNumber: acct.number.trim() ? normalizeNumber(acct.number) : '', gcashQr: acct.qr }), 'Payment options saved ✓');
  };
  const tabs: { id: Tab; label: string; icon: React.ReactNode; on: boolean }[] = [
    { id: 'cash', label: 'Cash on delivery', icon: <Banknote size={18} />, on: cashOn }, { id: 'gcash', label: 'GCash / QR', icon: <Smartphone size={18} />, on: gcashOn }];
  return (
    <>
      <TopBar title="Payment options" onBack={() => nav.go({ more: null })} />
      <div className="scroll">
        <p className="text-[13px] text-[color:var(--muted)]">Choose how customers can pay. They see the same two tabs when they check out.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-2xl bg-black/[.05] p-1" role="tablist">
          {tabs.map(t => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={'rounded-xl px-2 py-3 text-[13.5px] font-extrabold ' + (tab === t.id ? 'bg-white shadow ring-2 ring-gold/40' : 'text-[color:var(--muted)]')}>
              <span className="mx-auto flex items-center justify-center gap-1.5">{t.icon}{t.label}</span>
              <small className={'mt-0.5 block text-[11px] font-bold ' + (t.on ? 'text-green-700' : 'text-red-600')}>{t.on ? 'ON' : 'OFF'}</small>
            </button>))}
        </div>

        {tab === 'cash' && (
          <div className="card mt-3">
            <Switch on={cashOn} onChange={v => flip('cash', v)} label="Accept cash on delivery" hint="The customer pays the rider when the order arrives." />
            <div className="mt-3 rounded-2xl bg-black/[.04] p-3 text-[13px] leading-relaxed">
              <b>How it works</b>
              <ol className="mt-1 list-decimal pl-5 text-[color:var(--muted)]">
                <li>The customer picks <b>Cash on delivery</b> and can say how much they will hand over (for example ₱1,000), so you bring the right change.</li>
                <li>When you tap <b>Mark delivered</b>, enter the cash you received. The app shows the <b>change to give</b>.</li>
                <li>The order is then saved as <b>Paid</b> with the cash received and the change given.</li>
              </ol>
              <p className="mt-2 text-[12px] text-[color:var(--muted)]">Example: order {peso(350)}, customer hands {peso(500)} → change {peso(150)}.</p>
            </div>
          </div>)}

        {tab === 'gcash' && (
          <div className="card mt-3">
            <Switch on={gcashOn} onChange={v => flip('gcash', v)} label="Accept GCash" hint="The customer sends the amount, then attaches the screenshot. You verify it in the order." />
            <div className="mt-3"><GcashSetup value={acct} onChange={setAcct} /></div>
            <b className="mt-4 block text-[14px]">What customers see</b>
            <div className="mt-2 opacity-95"><PayAccountView account={acct} amount={350} /></div>
          </div>)}

        <button className="btn mt-4" onClick={save}>Save payment options</button>
      </div>
    </>
  );
}
