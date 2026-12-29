import type { ImportData } from './types';

/** Saved only when the person turns on "Keep my trips on this phone". IndexedDB only, never localStorage. */
export interface KeptSession {
  data: ImportData;
  names: Record<string, string>;
  year: number;
  savedAt: number;
}

const DB = 'backseat';
const STORE = 'kept';
const KEY = 'session';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        t.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        t.onerror = () => {
          db.close();
          reject(t.error);
        };
      }),
  );
}

export function saveSession(s: KeptSession): Promise<unknown> {
  return tx('readwrite', (st) => st.put(s, KEY));
}

export async function loadSession(): Promise<KeptSession | undefined> {
  if (typeof indexedDB === 'undefined') return undefined;
  try {
    return (await tx<KeptSession | undefined>('readonly', (st) => st.get(KEY))) ?? undefined;
  } catch {
    return undefined;
  }
}

/** Deletes the whole database. Resolves true when it is gone. */
export function deleteEverything(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(true);
    const req = indexedDB.deleteDatabase(DB);
    req.onsuccess = () => resolve(true);
    req.onerror = () => resolve(false);
    req.onblocked = () => resolve(false);
  });
}
