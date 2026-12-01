import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../data/store';
import { marginOf, suggestedPrice, unitCostOf } from '../lib/costing';
import { rebuildBundles } from '../lib/bundles';
import { peso, pct, prettyDate, todayISO } from '../lib/format';
import { Field, Sheet, StoredImage, Tag, TopBar } from '../ui/kit';
import type { Ingredient, MenuItem } from '../types';
import type { Nav } from './AdminApp';

type Tab = 'dishes' | 'ingredients' | 'expenses';

export function Costing({ nav }: { nav: Nav }) {
  const { snap, repo, run } = useApp(); const [tab, setTab] = useState<Tab>('dishes');
  const [dish, setDish] = useState<MenuItem | null>(null); const [ing, setIng] = useState<Partial<Ingredient> | null>(null);
  const [exp, setExp] = useState<{ label: string; category: string; amount: string; spentOn: string } | null>(null);
  const target = snap.settings.targetMarginPct;
  const rows = snap.menu.map(m => { const c = unitCostOf(m.id, snap.recipes, snap.ingredients); return { m, c, g: marginOf(m.price, c) }; });
  const withCost = rows.filter(r => r.c > 0); const avg = withCost.length ? withCost.reduce((a, r) => a + r.g.marginPct, 0) / withCost.length : 0;
  const month = todayISO().slice(0, 7); const monthExp = snap.expenses.filter(e => e.spentOn.startsWith(month)).reduce((a, e) => a + e.amount, 0);

  return (
    <>
      <TopBar title="Costing" onBack={() => nav.go({ more: null })} right={tab !== 'dishes' ? <button className="iconbtn" aria-label="Add" onClick={() => tab === 'ingredients' ? setIng({ unit: 'kg' }) : setExp({ label: '', category: 'Supplies', amount: '', spentOn: todayISO() })}><Plus size={18} /></button> : undefined} />
      <div className="scroll">
        <div className="grid grid-cols-3 gap-2"><div className="kpi !p-3"><small>Avg margin</small><b className="!text-[19px]">{pct(avg)}</b></div><div className="kpi dark !p-3"><small className="!text-white/60">Target</small><b className="!text-[19px]">{pct(target)}</b></div><div className="kpi dark !p-3"><small className="!text-white/60">Expenses (mo)</small><b className="!text-[19px]">{peso(monthExp)}</b></div></div>
        <div className="mt-4 flex gap-2">{(['dishes', 'ingredients', 'expenses'] as Tab[]).map(t => <button key={t} className={'chip flex-1 capitalize' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{t}</button>)}</div>

        {tab === 'dishes' && <div className="mt-3">{rows.map(({ m, c, g }) => (
          <button key={m.id} onClick={() => setDish(m)} className="card mb-2 flex w-full items-center gap-3 text-left !p-3"><StoredImage bucket="menu-images" path={m.imagePath} category={m.category} className="h-12 w-12 flex-none rounded-xl" />
            <span className="min-w-0 flex-1"><b className="block truncate">{m.name}</b><small className="text-[12px] text-[color:var(--muted)]">Price {peso(m.price)} · Cost {c ? peso(c) : '—'}</small></span>
            {c > 0 ? <span className="text-right"><Tag tone={g.marginPct >= target ? 'green' : g.marginPct >= target * .7 ? 'gold' : 'red'}>{g.marginPct.toFixed(0)}%</Tag><small className="block text-[11px] text-green-700">+{peso(g.profit)}</small></span> : <Tag tone="gold">Add recipe</Tag>}</button>))}</div>}

        {tab === 'ingredients' && <div className="mt-3"><button className="btn btn-sm mb-3" onClick={() => setIng({ unit: 'kg' })}><Plus size={16} /> Add ingredient</button>{!snap.ingredients.length && <p className="py-8 text-center text-[color:var(--muted)]">No ingredients yet. Add what you buy (pork, noodles, oil…) and its price per unit.</p>}{snap.ingredients.map(i => (
          <button key={i.id} onClick={() => setIng(i)} className="card mb-2 flex w-full items-center justify-between text-left !p-3"><b>{i.name}</b><span className="flex items-center gap-2 text-[14px]">{peso(i.unitCost)} <small className="text-[color:var(--muted)]">/ {i.unit}</small><Pencil size={14} className="text-gold-dark" /></span></button>))}</div>}

        {tab === 'expenses' && <div className="mt-3"><button className="btn btn-sm mb-3" onClick={() => setExp({ label: '', category: 'Supplies', amount: '', spentOn: todayISO() })}><Plus size={16} /> Add expense</button>{!snap.expenses.length && <p className="py-10 text-center text-[color:var(--muted)]">Track gas, packaging, rent… to see real net profit.</p>}{snap.expenses.map(e => (
          <div key={e.id} className="card mb-2 flex items-center gap-3 !p-3"><div className="min-w-0 flex-1"><b className="block truncate">{e.label}</b><small className="text-[12px] text-[color:var(--muted)]">{e.category} · {prettyDate(e.spentOn)}</small></div><b>{peso(e.amount)}</b><button className="text-red-600" aria-label="Delete" onClick={() => { if (confirm('Delete this expense?')) void run(() => repo.deleteExpense(e.id)); }}><Trash2 size={17} /></button></div>))}</div>}
      </div>

      {dish && <RecipeSheet dish={dish} onClose={() => setDish(null)} />}
      {ing && (
        <Sheet title={ing.id ? 'Edit ingredient' : 'New ingredient'} onClose={() => setIng(null)}>
          <Field label="Name"><input className="input" value={ing.name ?? ''} onChange={e => setIng({ ...ing, name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Unit (kg, L, pc…)"><input className="input" value={ing.unit ?? ''} onChange={e => setIng({ ...ing, unit: e.target.value })} /></Field><Field label="Cost per unit (₱)"><input className="input" type="number" inputMode="decimal" min="0" value={ing.unitCost ?? ''} onChange={e => setIng({ ...ing, unitCost: e.target.value === '' ? undefined : Number(e.target.value) })} /></Field></div>
          <p className="mt-2 text-[12px] text-[color:var(--muted)]">New prices apply to future orders. Past orders keep the cost they were made with.</p>
          <button className="btn mt-4" onClick={async () => { if (!ing.name?.trim() || ing.unitCost === undefined) return; await run(() => repo.saveIngredient({ id: ing.id, name: ing.name!.trim(), unit: ing.unit?.trim() || 'kg', unitCost: ing.unitCost! }), 'Ingredient saved ✓'); setIng(null); }}>Save</button>
          {ing.id && <button className="btn-danger mt-2" onClick={async () => { if (confirm('Delete ingredient?')) { await run(() => repo.deleteIngredient(ing.id!), 'Deleted'); setIng(null); } }}>Delete</button>}
        </Sheet>)}
      {exp && (
        <Sheet title="New expense" onClose={() => setExp(null)}>
          <Field label="What for?"><input className="input" value={exp.label} onChange={e => setExp({ ...exp, label: e.target.value })} placeholder="LPG refill" /></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Category"><select className="input" value={exp.category} onChange={e => setExp({ ...exp, category: e.target.value })}>{['Supplies', 'Utilities', 'Labor', 'Rent', 'Transport', 'Marketing', 'Other'].map(c => <option key={c}>{c}</option>)}</select></Field><Field label="Amount (₱)"><input className="input" type="number" inputMode="decimal" min="0" value={exp.amount} onChange={e => setExp({ ...exp, amount: e.target.value })} /></Field></div>
          <Field label="Date"><input className="input" type="date" value={exp.spentOn} onChange={e => setExp({ ...exp, spentOn: e.target.value })} /></Field>
          <button className="btn mt-4" onClick={async () => { const a = Number(exp.amount); if (!exp.label.trim() || !(a >= 0) || exp.amount === '') return; await run(() => repo.addExpense({ label: exp.label.trim(), category: exp.category, amount: a, spentOn: exp.spentOn }), 'Expense added ✓'); setExp(null); }}>Add expense</button>
        </Sheet>)}
    </>
  );
}

function RecipeSheet({ dish, onClose }: { dish: MenuItem; onClose: () => void }) {
  const { snap, repo, run, refresh } = useApp(); const isPkg = !!dish.bundle;
  const [qa, setQa] = useState<{ name: string; unit: string; cost: string } | null>(null); const [pend, setPend] = useState<string | null>(null);
  const [lines, setLines] = useState(snap.recipes.filter(r => r.menuItemId === dish.id).map(r => ({ ingredientId: r.ingredientId, qty: r.qty })));
  const [price, setPrice] = useState(dish.price); const by = new Map(snap.ingredients.map(i => [i.id, i]));
  const cost = lines.reduce((a, l) => a + l.qty * (by.get(l.ingredientId)?.unitCost ?? 0), 0); const g = marginOf(price, cost); const sug = suggestedPrice(cost, snap.settings.targetMarginPct);
  const free = snap.ingredients.filter(i => !lines.some(l => l.ingredientId === i.id));
  // a just-created ingredient is added to this recipe automatically once it shows up
  useEffect(() => { if (!pend) return; const n = snap.ingredients.find(i => i.name === pend); if (n) { setLines(ls => (ls.some(l => l.ingredientId === n.id) ? ls : [...ls, { ingredientId: n.id, qty: 0.1 }])); setPend(null); } }, [snap.ingredients, pend]);
  async function quickAdd() {
    if (!qa?.name.trim() || qa.cost === '' || !(Number(qa.cost) >= 0)) return;
    const name = qa.name.trim(); await run(() => repo.saveIngredient({ name, unit: qa.unit.trim() || 'kg', unitCost: Number(qa.cost) }), 'Ingredient added ✓'); setQa(null); setPend(name); await refresh();
  }
  return (
    <Sheet title={dish.name} onClose={onClose}>
      {isPkg ? <p className="rounded-xl bg-amber-50 p-3 text-[13px] text-amber-900">This is a package. Its food cost is worked out automatically from the dishes inside it, so there is no recipe to edit here — change the dishes' recipes instead.</p> : <p className="text-[12.5px] text-[color:var(--muted)]">Ingredients used for ONE serving.</p>}
      {!isPkg && <>      {lines.map((l, k) => { const i = by.get(l.ingredientId); return (
        <div key={l.ingredientId} className="mt-2 flex items-center gap-2"><span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{i?.name}</span>
          <input className="input !w-24 !py-2" type="number" inputMode="decimal" min="0" step="0.01" value={l.qty} onChange={e => setLines(lines.map((x, j) => j === k ? { ...x, qty: Number(e.target.value) } : x))} /><span className="w-8 text-[12px]">{i?.unit}</span>
          <b className="w-16 text-right text-[13px]">{peso(l.qty * (i?.unitCost ?? 0))}</b><button className="text-red-600" aria-label="Remove" onClick={() => setLines(lines.filter((_, j) => j !== k))}><Trash2 size={16} /></button></div>); })}
</>}
      {!isPkg && (<>
        {free.length > 0 && <select className="input mt-3" value="" onChange={e => e.target.value && setLines([...lines, { ingredientId: e.target.value, qty: 0.1 }])}><option value="">+ Add ingredient…</option>{free.map(i => <option key={i.id} value={i.id}>{i.name} ({peso(i.unitCost)}/{i.unit})</option>)}</select>}
        {!qa ? <button type="button" className="btn-line btn-sm mt-3" onClick={() => setQa({ name: '', unit: 'kg', cost: '' })}><Plus size={15} /> {snap.ingredients.length ? 'New ingredient' : 'Add your first ingredient'}</button> : (
          <div className="mt-3 rounded-2xl border bg-white p-3" style={{ borderColor: 'var(--line)' }}>
            <p className="label !mt-0">New ingredient</p>
            <input className="input" placeholder="Name (e.g. Pancit canton)" value={qa.name} onChange={e => setQa({ ...qa, name: e.target.value })} />
            <div className="mt-2 grid grid-cols-2 gap-2"><input className="input" placeholder="Unit (kg, L, pc)" value={qa.unit} onChange={e => setQa({ ...qa, unit: e.target.value })} /><input className="input" type="number" inputMode="decimal" min="0" placeholder="₱ per unit" value={qa.cost} onChange={e => setQa({ ...qa, cost: e.target.value })} /></div>
            <div className="mt-2 flex gap-2"><button type="button" className="btn btn-sm" onClick={() => void quickAdd()}>Save ingredient</button><button type="button" className="btn-line btn-sm" onClick={() => setQa(null)}>Cancel</button></div>
          </div>)}
      </>)}
      <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-ink p-3 text-center text-white"><div><small className="block text-[10px] text-white/55">FOOD COST</small><b>{peso(cost)}</b></div><div><small className="block text-[10px] text-white/55">PROFIT</small><b className="text-gold">{peso(g.profit)}</b></div><div><small className="block text-[10px] text-white/55">MARGIN / MARKUP</small><b>{g.marginPct.toFixed(0)}% / {g.markupPct.toFixed(0)}%</b></div></div>
      <Field label="Selling price (₱)"><input className="input" type="number" inputMode="decimal" min="0" value={price} onChange={e => setPrice(Number(e.target.value))} /></Field>
      {cost > 0 && <button className="btn-line btn-sm mt-2" onClick={() => setPrice(Math.ceil(sug))}>Suggested for {snap.settings.targetMarginPct}% margin: {peso(Math.ceil(sug))} — use it</button>}
      <button className="btn mt-4" onClick={async () => { await run(async () => { if (!isPkg) { const ls = lines.filter(l => l.qty > 0); await repo.saveRecipe(dish.id, ls); await rebuildBundles(repo, snap.menu, snap.recipes, dish.id, ls); } if (price !== dish.price) await repo.saveMenuItem({ ...dish, price }); }, 'Recipe saved ✓'); onClose(); }}>Save recipe & price</button>
    </Sheet>
  );
}
