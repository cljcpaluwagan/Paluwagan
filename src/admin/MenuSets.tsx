// Menu: one dish sold in SIZES (Small / Medium / Large bilao) and PACKAGES (promo bundles, e.g. bilao + drinks).
import { useState } from 'react';
import { Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../data/store';
import { bundleRecipe, bundleRegular } from '../lib/bundles';
import { unitCostOf } from '../lib/costing';
import { commitMedia } from '../lib/media';
import { peso } from '../lib/format';
import { Field, ImagePicker, Sheet } from '../ui/kit';
import type { BundleLine, MenuItem } from '../types';

function CategoryPick({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  const { snap } = useApp(); const cats = [...new Set(snap.menu.map(m => m.category).filter(Boolean))]; const [n, setN] = useState('');
  return (<>
    <p className="label">Category</p>
    <div className="flex flex-wrap gap-2">{[...new Set([...cats, ...(value ? [value] : [])])].map(c => <button key={c} type="button" className={'chip' + (value === c ? ' on' : '')} onClick={() => { onChange(c); setN(''); }}>{c}</button>)}</div>
    <input className="input mt-2 !py-2" placeholder="＋ New category (e.g. Bilao, Packages)" maxLength={30} value={n} onChange={e => { setN(e.target.value); if (e.target.value.trim()) onChange(e.target.value.trim()); }} />
  </>);
}

interface SizeRow { id?: string; size: string; portion: string; price: string }

/** Create / edit ONE product that has several sizes. `group` = existing group name when editing. */
export function SizeSetSheet({ group, from, onClose }: { group?: string; from?: MenuItem; onClose: () => void }) {
  const { snap, repo, run, toast, refresh } = useApp();
  const sibs = group ? snap.menu.filter(m => m.groupName === group) : [];
  const first = sibs[0] ?? from;
  const [name, setName] = useState(group ?? from?.name ?? ''); const [desc, setDesc] = useState(first?.description ?? ''); const [cat, setCat] = useState(first?.category ?? 'Bilao');
  const [img, setImg] = useState<string | null>(first?.imagePath ?? null); const [avail, setAvail] = useState(first?.available ?? true); const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<SizeRow[]>(sibs.length ? sibs.map(m => ({ id: m.id, size: m.sizeLabel ?? '', portion: m.portion ?? '', price: String(m.price) })) : [{ id: from?.id, size: 'Small', portion: 'Good for 8–10 pax', price: from ? String(from.price) : '' }, { size: 'Medium', portion: 'Good for 12–15 pax', price: '' }, { size: 'Large', portion: 'Good for 18–20 pax', price: '' }, { size: 'Extra Large', portion: 'Good for 25–30 pax', price: '' }]);
  const set = (i: number, p: Partial<SizeRow>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  async function save() {
    const n = name.trim();
    // a NEW row left with no price is simply not offered (so unused defaults like Small/Medium/Large don't block saving); existing sizes keep their check
    const ok = rows.filter(r => r.size.trim() && (r.id || r.price !== ''));
    if (!n) return toast('Enter the dish name (e.g. Pancit Bilao).', 'err');
    if (rows.some(r => !r.size.trim() && r.price !== '')) return toast('A row has a price but no size/pcs name.', 'err');
    if (!ok.length || ok.some(r => r.price === '' || !(Number(r.price) >= 0))) return toast('Add at least one size with a name and a price.', 'err');
    if (new Set(ok.map(r => r.size.trim().toLowerCase())).size !== ok.length) return toast('Two sizes have the same name.', 'err');
    setBusy(true);
    try {
      if (img && img !== (first?.imagePath ?? null)) await commitMedia(repo, 'menu-images', img);
      const keep = new Set(ok.map(r => r.id).filter(Boolean));
      for (const r of ok) await repo.saveMenuItem({ id: r.id, name: `${n} (${r.size.trim()})`, description: desc.trim(), category: cat.trim() || 'Bilao', price: Number(r.price), imagePath: img, available: avail, groupName: n, sizeLabel: r.size.trim(), portion: r.portion.trim() || null, bundle: null });
      for (const m of sibs) if (!keep.has(m.id)) await repo.deleteMenuItem(m.id);
      toast('Sizes saved ✓', 'ok'); onClose(); await refresh();
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'err'); } finally { setBusy(false); }
  }
  return (
    <Sheet title={group ? 'Edit sizes' : from ? 'Add sizes to dish' : 'New dish with sizes'} onClose={onClose}>
      <p className="mb-2 text-[12.5px] text-[color:var(--muted)]">One dish, different sizes — e.g. Pancit Bilao Small / Medium / Large. Set how many it serves and the price of each.</p>
      <ImagePicker bucket="menu-images" value={img} onChange={setImg} category={cat} label="Add dish photo" />
      <Field label="Dish name"><input className="input" value={name} maxLength={60} onChange={e => setName(e.target.value)} placeholder="Pancit Bilao" /></Field>
      <Field label="Description"><input className="input" value={desc} onChange={e => setDesc(e.target.value)} /></Field>
      <p className="label">Sizes</p>
      {rows.map((r, i) => (
        <div key={i} className="mb-2 rounded-2xl border bg-white p-2.5" style={{ borderColor: 'var(--line)' }}>
          <div className="flex gap-2"><input className="input !py-2" placeholder="Size (Small)" value={r.size} maxLength={20} onChange={e => set(i, { size: e.target.value })} />
            <input className="input !w-28 !py-2" type="number" inputMode="decimal" min="0" placeholder="₱ price" value={r.price} onChange={e => set(i, { price: e.target.value })} />
            <button type="button" aria-label="Remove size" className="text-red-600" onClick={() => setRows(rows.filter((_, k) => k !== i))}><Trash2 size={17} /></button></div>
          <input className="input mt-2 !py-2" placeholder="How many it serves (Good for 8–10 pax / 30 pcs)" value={r.portion} maxLength={40} onChange={e => set(i, { portion: e.target.value })} />
        </div>))}
      <div className="mb-2 flex flex-wrap gap-1.5">{['1 pc', '3 pcs', '6 pcs', '12 pcs', '24 pcs', 'Box'].filter(n => !rows.some(r => r.size.toLowerCase() === n.toLowerCase())).map(n => <button key={n} type="button" className="chip" onClick={() => setRows([...rows, { size: n, portion: '', price: '' }])}>＋ {n}</button>)}</div>
      <button type="button" className="btn-line btn-sm" onClick={() => setRows([...rows, { size: '', portion: '', price: '' }])}><Plus size={15} /> Add another size</button>
      <CategoryPick value={cat} onChange={setCat} />
      <label className="mt-3 flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5 accent-yellow-500" checked={avail} onChange={e => setAvail(e.target.checked)} /> Available to order</label>
      <button className="btn mt-5" disabled={busy} onClick={save}>{busy && <Loader2 className="animate-spin" size={18} />}Save sizes</button>
      {group && <button className="btn-danger mt-2" onClick={async () => { if (confirm(`Delete “${group}” and all its sizes? Past orders keep their names.`)) { await run(async () => { for (const m of sibs) await repo.deleteMenuItem(m.id); }, 'Deleted'); onClose(); } }}><Trash2 size={16} /> Delete all sizes</button>}
    </Sheet>
  );
}

/** Create / edit a PACKAGE (bundle / promo): several dishes sold together at one price. */
export function PackageSheet({ item, onClose }: { item?: MenuItem; onClose: () => void }) {
  const { snap, repo, run, toast, refresh } = useApp();
  const [name, setName] = useState(item?.name ?? ''); const [desc, setDesc] = useState(item?.description ?? ''); const [cat, setCat] = useState(item?.category ?? 'Packages');
  const [img, setImg] = useState<string | null>(item?.imagePath ?? null); const [avail, setAvail] = useState(item?.available ?? true); const [busy, setBusy] = useState(false);
  const [price, setPrice] = useState(item ? String(item.price) : ''); const [parts, setParts] = useState<BundleLine[]>(item?.bundle ?? []);
  const pickable = snap.menu.filter(m => !m.bundle && m.id !== item?.id && !parts.some(p => p.id === m.id));
  const regular = bundleRegular(parts, snap.menu); const cost = parts.reduce((a, p) => a + p.qty * unitCostOf(p.id, snap.recipes, snap.ingredients), 0);
  const save$ = Number(price) > 0 ? regular - Number(price) : 0;
  async function save() {
    if (!name.trim()) return toast('Give the package a name (e.g. Bilao + 4 Drinks Promo).', 'err');
    if (!parts.length) return toast('Add at least one dish to the package.', 'err');
    if (!(Number(price) >= 0) || price === '') return toast('Enter the package price.', 'err');
    setBusy(true);
    try {
      if (img && img !== (item?.imagePath ?? null)) await commitMedia(repo, 'menu-images', img);
      const id = await repo.saveMenuItem({ id: item?.id, name: name.trim(), description: desc.trim(), category: cat.trim() || 'Packages', price: Number(price), imagePath: img, available: avail, groupName: null, sizeLabel: null, portion: null, bundle: parts });
      await repo.saveRecipe(id, bundleRecipe(parts, snap.recipes));   // package cost = cost of its parts
      toast('Package saved ✓', 'ok'); onClose(); await refresh();
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'err'); } finally { setBusy(false); }
  }
  return (
    <Sheet title={item ? 'Edit package' : 'New package / promo'} onClose={onClose}>
      <p className="mb-2 text-[12.5px] text-[color:var(--muted)]">Sell dishes together at one price — e.g. a Large bilao + 4 drinks.</p>
      <ImagePicker bucket="menu-images" value={img} onChange={setImg} category={cat} label="Add package photo" />
      <Field label="Package name"><input className="input" value={name} maxLength={80} onChange={e => setName(e.target.value)} placeholder="Bilao + 4 Drinks Promo" /></Field>
      <Field label="Description"><input className="input" value={desc} onChange={e => setDesc(e.target.value)} placeholder="Perfect for parties and gatherings" /></Field>
      <p className="label">What’s inside</p>
      {parts.map((p, i) => { const m = snap.menu.find(x => x.id === p.id); return (
        <div key={p.id} className="mb-2 flex items-center gap-2 rounded-2xl border bg-white p-2.5" style={{ borderColor: 'var(--line)' }}>
          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{m?.name ?? 'Removed dish'}<small className="block text-[11px] font-normal text-[color:var(--muted)]">{peso(m?.price ?? 0)} each</small></span>
          <button type="button" className="iconbtn !h-8 !w-8" aria-label="Less" onClick={() => setParts(p.qty > 1 ? parts.map((x, k) => (k === i ? { ...x, qty: x.qty - 1 } : x)) : parts.filter((_, k) => k !== i))}><Minus size={14} /></button>
          <b className="w-6 text-center">{p.qty}</b>
          <button type="button" className="iconbtn !h-8 !w-8" aria-label="More" onClick={() => setParts(parts.map((x, k) => (k === i ? { ...x, qty: Math.min(50, x.qty + 1) } : x)))}><Plus size={14} /></button>
        </div>); })}
      {pickable.length > 0 && <select className="input" value="" onChange={e => e.target.value && setParts([...parts, { id: e.target.value, qty: 1 }])}><option value="">+ Add a dish…</option>{pickable.map(m => <option key={m.id} value={m.id}>{m.name} — {peso(m.price)}</option>)}</select>}
      {!snap.menu.some(m => !m.bundle) && <p className="text-[13px] text-[color:var(--muted)]">Add your dishes and drinks to the menu first.</p>}
      <Field label="Package price (₱)"><input className="input" type="number" inputMode="decimal" min="0" value={price} onChange={e => setPrice(e.target.value)} /></Field>
      {parts.length > 0 && <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-ink p-3 text-center text-white">
        <div><small className="block text-[10px] text-white/55">BOUGHT SEPARATELY</small><b>{peso(regular)}</b></div>
        <div><small className="block text-[10px] text-white/55">CUSTOMER SAVES</small><b className="text-gold">{peso(Math.max(0, save$))}</b></div>
        <div><small className="block text-[10px] text-white/55">YOUR PROFIT</small><b>{cost > 0 ? peso(Number(price || 0) - cost) : '—'}</b></div></div>}
      <CategoryPick value={cat} onChange={setCat} />
      <label className="mt-3 flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5 accent-yellow-500" checked={avail} onChange={e => setAvail(e.target.checked)} /> Available to order</label>
      <button className="btn mt-5" disabled={busy} onClick={save}>{busy && <Loader2 className="animate-spin" size={18} />}Save package</button>
      {item && <button className="btn-danger mt-2" onClick={async () => { if (confirm(`Delete “${item.name}”?`)) { await run(() => repo.deleteMenuItem(item.id), 'Package deleted'); onClose(); } }}><Trash2 size={16} /> Delete package</button>}
    </Sheet>
  );
}
