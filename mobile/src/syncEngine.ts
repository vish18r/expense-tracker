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
  /** True for errors where retrying single rows cannot help (no connection, login rejected). Default: false. */
  isFatal?(error: unknown): boolean;
};

/** Some rows were rejected by the server and stay pending; everything else went through. */
export class PartialPushError extends Error {
  failedRows: number;
  firstError: unknown;

  constructor(failedRows: number, firstError: unknown) {
    super(`${failedRows} change${failedRows === 1 ? '' : 's'} could not be pushed`);
    this.failedRows = failedRows;
    this.firstError = firstError;
  }
}

const MAX_ISOLATED_FAILURES = 5;

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

type Failures = { count: number; first: unknown };

/**
 * Pushes one batch. If the server rejects it for a non-fatal reason, the batch is split in halves so a
 * single bad row cannot block every other row forever; the bad row stays dirty (pending).
 */
async function pushIsolating<R extends PendingRow>(
  rows: R[],
  push: (rows: R[]) => Promise<void>,
  clear: (rows: PendingRow[]) => Promise<void>,
  isFatal: (e: unknown) => boolean,
  failures: Failures,
): Promise<number> {
  try {
    await push(rows);
    await clear(rows.map((r) => ({ id: r.id, updated_at: r.updated_at })));
    return rows.length;
  } catch (e) {
    if (isFatal(e)) throw e;
    if (rows.length === 1) {
      failures.count++;
      failures.first ??= e;
      if (failures.count >= MAX_ISOLATED_FAILURES) throw e; // the server is failing broadly; stop hammering it
      return 0;
    }
    const mid = Math.ceil(rows.length / 2);
    const a = await pushIsolating(rows.slice(0, mid), push, clear, isFatal, failures);
    const b = await pushIsolating(rows.slice(mid), push, clear, isFatal, failures);
    return a + b;
  }
}

/**
 * Pushes pending rows in batches of 50 (categories first). Throws immediately on a fatal error
 * (offline / login rejected); rows the server keeps rejecting are isolated, left pending, and reported
 * with a PartialPushError after everything else has been pushed.
 */
export async function pushPending<CRow extends PendingRow, TRow extends PendingRow, C, T>(
  deps: SyncEngineDeps<CRow, TRow, C, T>,
): Promise<number> {
  const categories = await deps.readDirtyCategories();
  const transactions = await deps.readDirtyTransactions();
  const isFatal = deps.isFatal ?? (() => false);
  const failures: Failures = { count: 0, first: undefined };
  let pushed = 0;

  for (const batch of chunk(categories, PUSH_BATCH_SIZE)) {
    pushed += await pushIsolating(batch, deps.pushCategories, deps.clearCategoriesIfUnchanged, isFatal, failures);
  }
  for (const batch of chunk(transactions, PUSH_BATCH_SIZE)) {
    pushed += await pushIsolating(batch, deps.pushTransactions, deps.clearTransactionsIfUnchanged, isFatal, failures);
  }
  if (failures.count > 0) throw new PartialPushError(failures.count, failures.first);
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
  let pushed = 0;
  let partial: PartialPushError | null = null;
  try {
    pushed = await pushPending(deps);
  } catch (e) {
    if (!(e instanceof PartialPushError)) throw e;
    partial = e; // still pull below so other devices' changes are not held back by one rejected row
  }
  const pages = await pullAll(deps);
  if (partial) throw partial;
  return { pushed, pages };
}
