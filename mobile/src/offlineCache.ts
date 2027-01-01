import { getDb } from './db';

/** Saves a JSON-serialisable snapshot under a key. Overwrites the previous snapshot for that key. */
export async function saveOfflineCache(cacheKey: string, value: unknown): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO offline_cache (cache_key, payload, saved_at) VALUES (?, ?, ?)',
    cacheKey,
    JSON.stringify(value),
    Date.now(),
  );
}

/** Reads a snapshot saved by saveOfflineCache. Returns null when nothing is cached or the row is unreadable. */
export async function loadOfflineCache<T>(cacheKey: string): Promise<{ value: T; savedAt: number } | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ payload: string; saved_at: number }>(
    'SELECT payload, saved_at FROM offline_cache WHERE cache_key = ?',
    cacheKey,
  );
  if (!row) return null;
  try {
    return { value: JSON.parse(row.payload) as T, savedAt: row.saved_at };
  } catch {
    return null;
  }
}
