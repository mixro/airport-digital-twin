/** The running session is several megabytes, so it goes to IndexedDB and not to localStorage. */
const open = () => new Promise<IDBDatabase>((ok, bad) => {
  const r = indexedDB.open('mr0-twin', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('kv');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => bad(r.error);
});
export async function saveSession(json: string): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((ok, bad) => { const x = db.transaction('kv', 'readwrite'); x.objectStore('kv').put(json, 'session'); x.oncomplete = () => ok(); x.onerror = () => bad(x.error); });
    db.close();
  } catch { /* private windows may refuse storage; the twin still runs */ }
}
export async function loadSession(): Promise<string | undefined> {
  try {
    const db = await open();
    const v = await new Promise<string | undefined>((ok, bad) => { const r = db.transaction('kv').objectStore('kv').get('session'); r.onsuccess = () => ok(r.result as string | undefined); r.onerror = () => bad(r.error); });
    db.close();
    return v;
  } catch { return undefined; }
}
