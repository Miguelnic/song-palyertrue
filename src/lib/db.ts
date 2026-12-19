export interface StoredTrack {
  id: string;
  title: string;
  artist: string;
  album?: string;
  audioBlob: Blob;
  coverBlob?: Blob;
  createdAt: number;
}

const DB_NAME = 'song-player-db';
const DB_VERSION = 1;
const STORE = 'tracks';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

function withStore<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDB().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
        tx.oncomplete = () => db.close();
      }),
  );
}

export async function loadStoredTracks(): Promise<StoredTrack[]> {
  try {
    const all = await withStore<StoredTrack[]>('readonly', (s) => s.getAll() as IDBRequest<StoredTrack[]>);
    return (all ?? []).sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function saveTrackToDB(track: StoredTrack): Promise<void> {
  try {
    await withStore('readwrite', (s) => s.put(track));
  } catch (err) {
    console.error('Failed to persist track:', err);
  }
}

export async function deleteTrackFromDB(id: string): Promise<void> {
  try {
    await withStore('readwrite', (s) => s.delete(id));
  } catch (err) {
    console.error('Failed to delete track:', err);
  }
}
