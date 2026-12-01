// Tiny IndexedDB wrapper (kv snapshot cache, phone media cache, outbox). Falls back to memory if IDB is unavailable.
export type Store = 'kv' | 'media' | 'outbox';
const mem: Record<Store, Map<string, unknown>> = { kv: new Map(), media: new Map(), outbox: new Map() };
let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (!dbp) dbp = new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') return rej(new Error('no idb'));
    const r = indexedDB.open('eatmate-local', 1);
    r.onupgradeneeded = () => { for (const s of ['kv', 'media', 'outbox']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
async function tx<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => { const r = fn(db.transaction(store, mode).objectStore(store)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
export async function idbGet<T>(store: Store, key: string): Promise<T | undefined> {
  try { return await tx<T | undefined>(store, 'readonly', s => s.get(key)); } catch { return mem[store].get(key) as T | undefined; }
}
export async function idbPut(store: Store, key: string, value: unknown): Promise<void> {
  try { await tx(store, 'readwrite', s => s.put(value, key)); } catch { mem[store].set(key, value); }
}
export async function idbDel(store: Store, key: string): Promise<void> {
  try { await tx(store, 'readwrite', s => s.delete(key)); } catch { mem[store].delete(key); }
}
export async function idbEntries<T>(store: Store): Promise<{ key: string; value: T }[]> {
  try {
    const [keys, vals] = await Promise.all([tx<IDBValidKey[]>(store, 'readonly', s => s.getAllKeys()), tx<T[]>(store, 'readonly', s => s.getAll())]);
    return keys.map((k, i) => ({ key: String(k), value: vals[i] }));
  } catch { return [...mem[store].entries()].map(([key, value]) => ({ key, value: value as T })); }
}
