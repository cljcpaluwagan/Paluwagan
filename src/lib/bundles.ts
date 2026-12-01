import type { BundleLine, MenuItem, RecipeLine, Repo } from '../types';

/** Total price if every part of a package were bought separately. */
export const bundleRegular = (parts: BundleLine[], menu: MenuItem[]) => parts.reduce((a, p) => a + p.qty * (menu.find(m => m.id === p.id)?.price ?? 0), 0);

/** Ingredient lines of a package = the parts' recipes added together (so food cost / profit work for packages too). */
export function bundleRecipe(parts: BundleLine[], recipes: RecipeLine[]): { ingredientId: string; qty: number }[] {
  const by = new Map<string, number>();
  for (const p of parts) for (const r of recipes.filter(x => x.menuItemId === p.id)) by.set(r.ingredientId, (by.get(r.ingredientId) ?? 0) + r.qty * p.qty);
  return [...by].map(([ingredientId, qty]) => ({ ingredientId, qty: Math.round(qty * 10000) / 10000 })).filter(l => l.qty > 0);
}

/** Re-generate the recipe of every package that contains `changedDishId` (call after that dish's recipe was saved). */
export async function rebuildBundles(repo: Repo, menu: MenuItem[], recipes: RecipeLine[], changedDishId: string, newLines: { ingredientId: string; qty: number }[]) {
  const merged = [...recipes.filter(r => r.menuItemId !== changedDishId), ...newLines.map(l => ({ ...l, menuItemId: changedDishId }))];
  for (const b of menu.filter(m => m.bundle?.some(p => p.id === changedDishId))) await repo.saveRecipe(b.id, bundleRecipe(b.bundle!, merged));
}
