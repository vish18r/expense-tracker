export const PUSH_BATCH_SIZE = 50;
export const PULL_PAGE_LIMIT = 200;
const MAX_PULL_PAGES = 1000;

/** A locally changed row waiting to be pushed (a per-row "outbox" entry: dirty=1 + updated_at). */
export type PendingRow = { id: number; updated_at: number };

export type PullPage<C, T> = {
  categories: C[];
  transactions: T[];
  serverTime: string;
  nextCursor?: string | null;
};

export type SyncEngineDeps<CRow extends PendingRow, TRow extends PendingRow, C, T> = {
  readDirtyCategories(): Promise<CRow[]>;
  readDirtyTransactions(): Promise<TRow[]>;
  /** Sends one batch; must throw if the server did not confirm it. */
  pushCategories(rows: CRow[]): Promise<void>;
  pushTransactions(rows: TRow[]): Promise<void>;
  /** Clears dirty only for rows whose updated_at still equals the value that was read. */
  clearCategoriesIfUnchanged(rows: PendingRow[]): Promise<void>;
  clearTransactionsIfUnchanged(rows: PendingRow[]): Promise<void>;
  pullPage(since: string, cursor: string | null): Promise<PullPage<C, T>>;
  applyPage(page: PullPage<C, T>): Promise<void>;
  getLastSyncedAt(): Promise<string | null>;
  setLastSyncedAt(iso: string): Promise<void>;
};

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Pushes pending rows in batches of 50 (categories first). Throws on the first failed batch. */
export async function pushPending<CRow extends PendingRow, TRow extends PendingRow, C, T>(
  deps: SyncEngineDeps<CRow, TRow, C, T>,
): Promise<number> {
  const categories = await deps.readDirtyCategories();
  const transactions = await deps.readDirtyTransactions();
  let pushed = 0;

  for (const batch of chunk(categories, PUSH_BATCH_SIZE)) {
    await deps.pushCategories(batch);
    await deps.clearCategoriesIfUnchanged(batch.map((r) => ({ id: r.id, updated_at: r.updated_at })));
    pushed += batch.length;
  }
  for (const batch of chunk(transactions, PUSH_BATCH_SIZE)) {
    await deps.pushTransactions(batch);
    await deps.clearTransactionsIfUnchanged(batch.map((r) => ({ id: r.id, updated_at: r.updated_at })));
    pushed += batch.length;
  }
  return pushed;
}

/** Pulls every page, following nextCursor; last-synced moves only after the whole loop succeeded. */
export async function pullAll<CRow extends PendingRow, TRow extends PendingRow, C, T>(
  deps: SyncEngineDeps<CRow, TRow, C, T>,
): Promise<number> {
  const since = (await deps.getLastSyncedAt()) ?? new Date(0).toISOString();
  let cursor: string | null = null;
  let firstServerTime: string | null = null;
  let pages = 0;

  do {
    const page: PullPage<C, T> = await deps.pullPage(since, cursor);
    firstServerTime ??= page.serverTime;
    await deps.applyPage(page);
    pages++;
    const next: string | null = page.nextCursor ?? null;
    if (next !== null && next === cursor) break; // server returned the same cursor; avoid looping forever
    cursor = next;
  } while (cursor !== null && pages < MAX_PULL_PAGES);

  if (firstServerTime) await deps.setLastSyncedAt(firstServerTime);
  return pages;
}

export async function runSync<CRow extends PendingRow, TRow extends PendingRow, C, T>(
  deps: SyncEngineDeps<CRow, TRow, C, T>,
): Promise<{ pushed: number; pages: number }> {
  const pushed = await pushPending(deps);
  const pages = await pullAll(deps);
  return { pushed, pages };
}
