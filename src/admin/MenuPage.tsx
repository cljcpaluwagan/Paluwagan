import { useMemo, useState } from 'react';
import { Boxes, Layers, Loader2, Pencil, Plus, Search, Tags, Trash2, Utensils } from 'lucide-react';
import { useApp } from '../data/store';
import { commitMedia } from '../lib/media';
import { marginOf, unitCostOf } from '../lib/costing';
import { peso } from '../lib/format';
import { Field, ImagePicker, Sheet, StoredImage, Tag, TopBar } from '../ui/kit';
import type { MenuItem } from '../types';
import type { Nav } from './AdminApp';
import { PackageSheet, SizeSetSheet } from './MenuSets';

const DEFAULT_CATS = ['Meals', 'Pancit', 'Snacks', 'Drinks', 'Dessert'];   // only suggestions for an empty menu; categories are otherwise made by you

export function MenuPage({ nav }: { nav: Nav }) {
  const { snap, repo, run, toast, refresh } = useApp();
  const [edit, setEdit] = useState<Partial<MenuItem> | null>(null); const [busy, setBusy] = useState(false);
  const [opts, setOpts] = useState<{ size: string; price: string; portion: string }[]>([]);   // sizes / options typed right inside the New dish form
  const [convert, setConvert] = useState<MenuItem | null>(null); const [add, setAdd] = useState(false); const [sizes, setSizes] = useState<string | null | undefined>(undefined); const [pkg, setPkg] = useState<MenuItem | null | undefined>(undefined);   // undefined = closed, null = new
  const openItem = (m: MenuItem) => { if (m.bundle) setPkg(m); else if (m.groupName) setSizes(m.groupName); else setEdit(m); };
  const [q, setQ] = useState(''); const [cat, setCat] = useState('All'); const [newCat, setNewCat] = useState(''); const [cats, setCats] = useState(false); const [ren, setRen] = useState<Record<string, string>>({});
  const categories = useMemo(() => { const c = [...new Set(snap.menu.map(m => m.category).filter(Boolean))]; return c.length ? c : DEFAULT_CATS; }, [snap.menu]);
  const shown = snap.menu.filter(m => (cat === 'All' || m.category === cat) && m.name.toLowerCase().includes(q.toLowerCase()));
  async function remove(m: MenuItem) {
    if (!confirm(`Delete “${m.name}”? Past orders keep its name. This can’t be undone.`)) return;
    await run(() => repo.deleteMenuItem(m.id), 'Dish deleted'); setEdit(null);
  }
  async function renameCat(from: string) {
    const to = (ren[from] ?? '').trim(); if (!to || to === from) return;
    await run(async () => { for (const m of snap.menu.filter(x => x.category === from)) await repo.saveMenuItem({ ...m, category: to }); }, 'Category renamed ✓'); setRen(r => ({ ...r, [from]: '' }));
  }
  const orig = edit?.id ? snap.menu.find(m => m.id === edit.id)?.imagePath ?? null : null;
  const cost = edit?.id ? unitCostOf(edit.id, snap.recipes, snap.ingredients) : 0; const mg = marginOf(edit?.price ?? 0, cost);

  async function save() {
    if (edit && !edit.id && opts.length) {
      const n = edit.name?.trim(); const ok = opts.filter(o => o.size.trim());
      if (!n) return toast('Enter the dish name.', 'err');
      if (!(edit.category || '').trim()) return toast('Pick or type a category.', 'err');
      if (!ok.length || ok.some(o => o.price === '' || !(Number(o.price) >= 0))) return toast('Every size/option needs a name and a price.', 'err');
      if (new Set(ok.map(o => o.size.trim().toLowerCase())).size !== ok.length) return toast('Two options have the same name.', 'err');
      setBusy(true);
      try {
        if (edit.imagePath) await commitMedia(repo, 'menu-images', edit.imagePath);
        for (const o of ok) await repo.saveMenuItem({ name: `${n} (${o.size.trim()})`, description: edit.description?.trim() ?? '', category: edit.category!.trim(), price: Number(o.price), imagePath: edit.imagePath ?? null, available: edit.available ?? true, groupName: n, sizeLabel: o.size.trim(), portion: o.portion.trim() || null, bundle: null });
        toast('Dish with sizes saved ✓', 'ok'); setEdit(null); setOpts([]); await refresh();
      } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'err'); } finally { setBusy(false); }
      return;
    }
    if (!edit?.name?.trim() || !(edit.price! >= 0)) return toast('Enter a name and a valid price.', 'err');
    if (!(edit.category || '').trim()) return toast('Pick or type a category.', 'err');
    setBusy(true);
    try {
      if (edit.imagePath && edit.imagePath !== orig) await commitMedia(repo, 'menu-images', edit.imagePath);   // file goes to Supabase Storage FIRST; the row stores the filename only
      await repo.saveMenuItem({ id: edit.id, name: edit.name.trim(), description: edit.description?.trim() ?? '', category: edit.category!.trim(), price: Number(edit.price), imagePath: edit.imagePath ?? null, available: edit.available ?? true });
      toast('Menu saved ✓', 'ok'); setEdit(null); await refresh();
    } catch (e) { toast(e instanceof Error ? e.message : 'Could not save', 'err'); } finally { setBusy(false); }
  }
  return (
    <>
      <TopBar title="Menu Management" onBack={() => nav.go({ more: null })} right={<button className="iconbtn" onClick={() => setAdd(true)} aria-label="Add dish"><Plus size={18} /></button>} />
      <div className="scroll !pt-4">
        <div className="relative"><Search size={17} className="absolute inset-y-0 left-3.5 my-auto text-black/40" /><input className="input !pl-10" placeholder="Search dishes…" value={q} onChange={e => setQ(e.target.value)} /></div>
        <div className="-mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-1">
          {['All', ...categories].map(c => <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{c} <span className="opacity-60">{c === 'All' ? snap.menu.length : snap.menu.filter(m => m.category === c).length}</span></button>)}
          <button className="chip flex items-center gap-1" onClick={() => setCats(true)}><Tags size={13} /> Edit</button>
        </div>
        {!shown.length && <p className="py-10 text-center text-[14px] text-[color:var(--muted)]">{snap.menu.length ? 'No dishes match.' : 'No dishes yet. Tap + to add your first dish.'}</p>}
        <div className="mt-3" />
        {(() => { const seen = new Set<string>(); return shown.filter(m => { if (!m.groupName) return false; if (seen.has(m.groupName)) return false; seen.add(m.groupName); return true; }).map(f => {
          const g = snap.menu.filter(x => x.groupName === f.groupName).sort((a, b) => a.price - b.price); const on = g.some(x => x.available); const name = f.groupName!;
          return (
            <div key={'grp:' + name} className="card mb-3 !p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0"><b className="block break-words text-[16px] leading-tight">{name}</b><small className="text-[11px] text-[color:var(--muted)]">{g.length} sizes · {f.category}</small></div>
                <div className="flex flex-none items-center gap-1.5"><button className="iconbtn !h-8 !w-8" onClick={() => openItem(f)} aria-label={`Edit ${name}`}><Pencil size={14} /></button><button className="iconbtn !h-8 !w-8 !text-red-700" aria-label={`Delete ${name}`} onClick={() => { if (confirm(`Delete “${name}” and all its sizes? Past orders keep their names.`)) void run(async () => { for (const x of g) await repo.deleteMenuItem(x.id); }, 'Deleted'); }}><Trash2 size={14} /></button><label className="flex flex-col items-center text-[10px] font-bold text-[color:var(--muted)]"><input type="checkbox" className="h-5 w-5 accent-yellow-500" checked={on} onChange={e => run(async () => { for (const x of g) await repo.saveMenuItem({ ...x, available: e.target.checked }); })} />{on ? 'ON' : 'SOLD OUT'}</label></div>
              </div>
              <div className="mt-2 flex items-start gap-3"><button onClick={() => openItem(f)} className="flex-none" aria-label={`View ${name}`}><StoredImage bucket="menu-images" path={f.imagePath} category={f.category} className="h-[88px] w-[88px] rounded-xl" /></button>
                <div className="min-w-0 flex-1 divide-y divide-black/5">{g.map(x => <div key={x.id} className={'flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 py-1 text-[13px] ' + (x.available ? '' : 'opacity-50 line-through')}><span className="min-w-0 break-words"><b>{x.sizeLabel}</b>{x.portion && <small className="ml-1 text-[11px] text-[color:var(--muted)]">{x.portion}</small>}</span><b className="flex-none whitespace-nowrap">{peso(x.price)}</b></div>)}</div></div>
            </div>); }); })()}
        {shown.filter(m => !m.groupName).map(m => { const c = unitCostOf(m.id, snap.recipes, snap.ingredients); const g = marginOf(m.price, c); return (
          <div key={m.id} className="card mb-3 !p-3">
            <div className="flex items-center justify-between gap-2"><div className="min-w-0"><b className="block break-words text-[16px] leading-tight">{m.name}</b><small className="text-[11px] text-[color:var(--muted)]">{m.category}</small></div><div className="flex flex-none items-center gap-1.5"><button className="iconbtn !h-8 !w-8" onClick={() => openItem(m)} aria-label={`Edit ${m.name}`}><Pencil size={14} /></button><button className="iconbtn !h-8 !w-8 !text-red-700" onClick={() => void remove(m)} aria-label={`Delete ${m.name}`}><Trash2 size={14} /></button><label className="flex flex-col items-center text-[10px] font-bold text-[color:var(--muted)]"><input type="checkbox" className="h-5 w-5 accent-yellow-500" checked={m.available} onChange={e => run(() => repo.saveMenuItem({ ...m, available: e.target.checked }))} />{m.available ? 'ON' : 'SOLD OUT'}</label></div></div>
            <div className="mt-2 flex items-start gap-3"><button onClick={() => openItem(m)} className="flex-none" aria-label={`View ${m.name}`}><StoredImage bucket="menu-images" path={m.imagePath} category={m.category} className="h-[88px] w-[88px] rounded-xl" /></button><div className="min-w-0 flex-1"><b className="text-[15px]">{peso(m.price)}</b>{m.bundle && <span className="ml-2 rounded-full bg-red-600 px-2 py-px text-[10px] font-extrabold text-white">PACKAGE</span>}{m.portion && <small className="ml-2 text-[11px] text-[color:var(--muted)]">{m.portion}</small>}<div className="mt-1">{c > 0 ? <Tag tone={g.marginPct >= snap.settings.targetMarginPct ? 'green' : g.marginPct >= snap.settings.targetMarginPct * .7 ? 'gold' : 'red'}>{g.marginPct.toFixed(0)}% margin</Tag> : <small className="text-[11px] text-[color:var(--muted)]">no recipe</small>}</div></div></div>
          </div>); })}
      </div>
      {add && (
        <Sheet title="Add to menu" onClose={() => setAdd(false)}>
          {([['single', 'Single dish', 'One dish with one price', <Utensils size={22} />], ['sizes', 'Dish with sizes', 'Small / Medium / Large bilao — set how many it serves', <Layers size={22} />], ['package', 'Package / promo', 'Bundle dishes + drinks at one promo price', <Boxes size={22} />]] as const).map(([k, t, sub, ic]) => (
            <button key={k} className="card mb-2 flex w-full items-center gap-3 text-left !p-3" onClick={() => { setAdd(false); if (k === 'single') { setNewCat(''); setOpts([]); setEdit({ available: true, category: cat !== 'All' ? cat : categories[0], price: 0, imagePath: null }); } else if (k === 'sizes') setSizes(null); else setPkg(null); }}>
              <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-gold/15 text-gold-dark">{ic}</span><span className="flex-1"><b className="block">{t}</b><small className="text-[12px] text-[color:var(--muted)]">{sub}</small></span></button>))}
        </Sheet>
      )}
      {convert && <SizeSetSheet from={convert} onClose={() => setConvert(null)} />}
      {sizes !== undefined && <SizeSetSheet group={sizes ?? undefined} onClose={() => setSizes(undefined)} />}
      {pkg !== undefined && <PackageSheet item={pkg ?? undefined} onClose={() => setPkg(undefined)} />}
      {edit && (
        <Sheet title={edit.id ? 'Edit dish' : 'New dish'} onClose={() => setEdit(null)}>
          <ImagePicker bucket="menu-images" value={edit.imagePath ?? null} onChange={p => setEdit({ ...edit, imagePath: p })} category={edit.category} label="Add dish photo" />
          <Field label="Name"><input className="input" value={edit.name ?? ''} onChange={e => setEdit({ ...edit, name: e.target.value })} maxLength={80} /></Field>
          <Field label="Description"><input className="input" value={edit.description ?? ''} onChange={e => setEdit({ ...edit, description: e.target.value })} /></Field>
          {(edit.id || !opts.length) && <Field label="Price (₱)"><input className="input" type="number" inputMode="decimal" min="0" value={edit.price ?? ''} onChange={e => setEdit({ ...edit, price: e.target.value === '' ? undefined : Number(e.target.value) })} /></Field>}
          {!edit.id && <div className="mt-3 rounded-2xl border bg-white/70 p-3" style={{ borderColor: 'var(--line)' }}>
            <p className="label !mt-0">Sizes / Options <span className="font-medium normal-case text-[color:var(--muted)]">(optional — each has its own price)</span></p>
            {([['Sizes', ['Small', 'Medium', 'Large', 'Extra Large']], ['Pcs / Box (softdrinks, snacks…)', ['1 pc', '3 pcs', '6 pcs', '12 pcs', '24 pcs', 'Box']]] as const).map(([lbl, names]) => (
              <div key={lbl} className="mb-1.5"><small className="mb-1 block text-[11px] font-bold uppercase tracking-wide text-[color:var(--muted)]">{lbl}</small>
                <div className="flex flex-wrap gap-1.5">{names.map(n => { const has = opts.some(o => o.size.toLowerCase() === n.toLowerCase()); return <button key={n} type="button" disabled={has} className={'chip' + (has ? ' on' : '')} onClick={() => setOpts([...opts, { size: n, price: '', portion: '' }])}>{has ? '✓ ' : '＋ '}{n}</button>; })}</div></div>))}
            <button type="button" className="chip" onClick={() => setOpts([...opts, { size: '', price: '', portion: '' }])}>＋ Other (type your own, e.g. 18 pcs)</button>
            {opts.map((o, i) => (
              <div key={i} className="mt-2 rounded-xl border bg-white p-2" style={{ borderColor: 'var(--line)' }}>
                <div className="flex gap-2"><input className="input !py-2" placeholder="Name (Small, 6 pcs, Box…)" maxLength={20} value={o.size} onChange={e => setOpts(opts.map((x, k) => k === i ? { ...x, size: e.target.value } : x))} />
                  <input className="input !w-24 !py-2" type="number" inputMode="decimal" min="0" placeholder="₱ price" value={o.price} onChange={e => setOpts(opts.map((x, k) => k === i ? { ...x, price: e.target.value } : x))} />
                  <button type="button" aria-label="Remove option" className="text-red-600" onClick={() => setOpts(opts.filter((_, k) => k !== i))}><Trash2 size={17} /></button></div>
                <input className="input mt-2 !py-2" placeholder="Note (Good for 8–10 pax / 330ml each) — optional" maxLength={40} value={o.portion} onChange={e => setOpts(opts.map((x, k) => k === i ? { ...x, portion: e.target.value } : x))} />
              </div>))}
            {opts.length > 0 && <p className="mt-2 text-[12px] text-[color:var(--muted)]">With options, customers pick a size/box when they order. The single price above is not used.</p>}
          </div>}
          {edit.id && !edit.groupName && !edit.bundle && <button className="btn mt-3" onClick={() => { const m = snap.menu.find(x => x.id === edit.id); if (m) { setEdit(null); setConvert(m); } }}><Layers size={16} /> Add sizes (Small / Medium / Large…)</button>}
          <p className="label">Category</p>
          <div className="flex flex-wrap gap-2">{[...new Set([...categories, ...(edit.category ? [edit.category] : [])])].map(c => <button key={c} type="button" className={'chip' + (edit.category === c ? ' on' : '')} onClick={() => { setEdit({ ...edit, category: c }); setNewCat(''); }}>{c}</button>)}</div>
          <div className="mt-2 flex gap-2"><input className="input !py-2" placeholder="＋ New category (e.g. Bilao, Rice Meals)" maxLength={30} value={newCat} onChange={e => { setNewCat(e.target.value); if (e.target.value.trim()) setEdit({ ...edit, category: e.target.value.trim() }); }} /></div>
          {edit.id && <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-ink p-3 text-center text-white"><div><small className="block text-[10px] text-white/55">FOOD COST</small><b>{peso(cost)}</b></div><div><small className="block text-[10px] text-white/55">PROFIT</small><b className="text-gold">{peso(mg.profit)}</b></div><div><small className="block text-[10px] text-white/55">MARGIN</small><b>{mg.marginPct.toFixed(0)}%</b></div></div>}
          <label className="mt-3 flex items-center gap-2 text-[14px]"><input type="checkbox" className="h-5 w-5 accent-yellow-500" checked={edit.available ?? true} onChange={e => setEdit({ ...edit, available: e.target.checked })} /> Available to order</label>
          <button className="btn mt-5" disabled={busy} onClick={save}>{busy && <Loader2 className="animate-spin" size={18} />}Save dish</button>
          {edit.id && <button className="btn-danger mt-2" onClick={() => void remove(edit as MenuItem)}><Trash2 size={16} /> Delete dish</button>}
          {edit.id && <button className="btn-line mt-2" onClick={() => { setEdit(null); nav.go({ more: 'costing' }); }}>Edit recipe & costing</button>}
        </Sheet>
      )}
      {cats && (
        <Sheet title="Categories" onClose={() => setCats(false)}>
          <p className="mb-2 text-[13px] text-[color:var(--muted)]">Categories come from your dishes. Rename one to update every dish in it. To remove a category, move or delete its dishes.</p>
          {categories.map(c => <div key={c} className="mb-2 flex items-center gap-2"><input className="input !py-2" placeholder={c} value={ren[c] ?? ''} onChange={e => setRen({ ...ren, [c]: e.target.value })} /><small className="w-12 flex-none text-center text-[12px] text-[color:var(--muted)]">{snap.menu.filter(m => m.category === c).length} dishes</small><button className="btn btn-sm" disabled={!(ren[c] ?? '').trim()} onClick={() => void renameCat(c)}>Rename</button></div>)}
        </Sheet>
      )}
    </>
  );
}
