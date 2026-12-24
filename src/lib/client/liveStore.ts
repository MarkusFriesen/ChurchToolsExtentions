// What the Live section keeps on the device (IndexedDB): the setlists of opened events, so they open without
// network, and the device's preferences (event filter, key/capo per song, text size).

import type { LiveSetlist } from '@/lib/liveTypes';

const DB_NAME = 'songs-live';
const DB_VERSION = 1;
type StoreName = 'setlists' | 'prefs';

/** Saved setlists are deleted this long after their event ended. */
const RETENTION_DAYS = 45;

let dbPromise: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of ['setlists', 'prefs'] as StoreName[]) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = null; reject(req.error); };
  });
  return dbPromise;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const req = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

const idbGet = <T>(store: StoreName, key: IDBValidKey) => run<T | undefined>(store, 'readonly', (s) => s.get(key));
const idbGetAll = <T>(store: StoreName) => run<T[]>(store, 'readonly', (s) => s.getAll());
const idbPut = (store: StoreName, value: unknown, key: IDBValidKey) => run<IDBValidKey>(store, 'readwrite', (s) => s.put(value, key));
const idbDelete = (store: StoreName, key: IDBValidKey) => run<undefined>(store, 'readwrite', (s) => s.delete(key));
const idbClear = (store: StoreName) => run<undefined>(store, 'readwrite', (s) => s.clear());

export const loadSavedSetlist = (eventId: number) => idbGet<LiveSetlist>('setlists', eventId).catch(() => undefined);

export async function saveSetlist(setlist: LiveSetlist): Promise<void> {
  // The server sends the songs even if it could not read the event itself (no name, no dates). Without a date the
  // saved event would drop out of the event list, so the details saved earlier are kept then.
  const event = setlist.event.startDate
    ? setlist.event
    : ((await loadSavedSetlist(setlist.event.id))?.event ?? setlist.event);
  await idbPut('setlists', { ...setlist, event }, event.id).catch(() => undefined);
}

/** Saved events, oldest first. */
export async function listSavedSetlists(): Promise<LiveSetlist[]> {
  const all = await idbGetAll<LiveSetlist>('setlists').catch(() => [] as LiveSetlist[]);
  return all.sort((a, b) => a.event.startDate.localeCompare(b.event.startDate));
}

/** Drops saved setlists whose event ended more than RETENTION_DAYS ago. */
export async function pruneSetlists(): Promise<void> {
  const cutoff = Date.now() - RETENTION_DAYS * 86_400_000;
  for (const s of await listSavedSetlists()) {
    if (Date.parse(s.event.endDate || s.event.startDate) < cutoff) await idbDelete('setlists', s.event.id).catch(() => undefined);
  }
}

/**
 * Removes the saved setlists (event names, song texts) from the device. Called on an explicit logout only:
 * being offline or an expired session keeps them, because offline use depends on them. Preferences stay.
 */
export async function clearSavedSetlists(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  await idbClear('setlists').catch(() => undefined);
}

export async function getPref<T>(key: string, fallback: T): Promise<T> {
  try { return (await idbGet<T>('prefs', key)) ?? fallback; } catch { return fallback; }
}
export const setPref = (key: string, value: unknown) => idbPut('prefs', value, key).catch(() => undefined);
export const deletePref = (key: string) => idbDelete('prefs', key).catch(() => undefined);

/** Pref key of the key/capo choice for a song arrangement. */
export const keyPrefKey = (songId: number, arrangementId: number) => `key:${songId}:${arrangementId}`;
