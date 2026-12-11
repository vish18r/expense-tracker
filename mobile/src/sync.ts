import {
  isLoggedIn,
  pullSync,
  pushSync,
  type SyncCategoryItem,
  type SyncPullResult,
  type SyncTransactionItem,
} from './api/client';
import { fetchPayees, putPayee } from './api/payees';
import {
  clearCategoriesDirtyIfUnchanged,
  clearPayeeDirtyIfUnchanged,
  clearTransactionsDirtyIfUnchanged,
  countPendingChanges,
  getCategoryNameByUuid,
  getCategoryUuidByName,
  getDirtyCategories,
  getDirtyPayees,
  getDirtyTransactions,
  getLastSyncedAt,
  setLastSyncedAt,
  upsertCategoryFromServer,
  upsertPayeeFromServer,
  upsertTransactionFromServer,
  type SyncCategoryRow,
  type SyncTransactionRow,
  type TxType,
} from './db';
import { guessMimeTypeFromUri, readReceiptFileAsBase64, writeReceiptFileFromBase64 } from './receiptStorage';
import { runSync, type PullPage, type SyncEngineDeps } from './syncEngine';
import { markSyncFailure, markSyncing, markSyncSuccess, setPendingCount } from './syncStatus';

function toIso(ms: number): string {
  return new Date(ms || Date.now()).toISOString();
}

async function pushCategories(rows: SyncCategoryRow[]): Promise<void> {
  const items: SyncCategoryItem[] = rows.map((c) => ({
    id: c.uuid,
    name: c.name,
    type: c.type,
    deleted: c.deleted === 1,
    updatedAt: toIso(c.updated_at),
  }));
  await pushSync(items, []);
}

async function pushTransactions(rows: SyncTransactionRow[]): Promise<void> {
  const items: SyncTransactionItem[] = [];
  for (const t of rows) {
    const categoryUuid = await getCategoryUuidByName(t.category, t.type);

    let receiptData: string | null = null;
    let receiptMimeType: string | null = null;
    if (t.receiptUri) {
      try {
        receiptData = await readReceiptFileAsBase64(t.receiptUri);
        receiptMimeType = guessMimeTypeFromUri(t.receiptUri);
      } catch {
        // Local file may have been removed; sync the rest of the record without its receipt.
      }
    }

    items.push({
      id: t.uuid,
      categoryId: categoryUuid ?? null,
      type: t.type,
      amount: t.amount,
      note: t.note,
      payment: t.payment,
      transactionDate: t.date,
      deleted: t.deleted === 1,
      updatedAt: toIso(t.updated_at),
      receiptData,
      receiptMimeType,
    });
  }
  await pushSync([], items);
}

async function applyPage(page: PullPage<SyncCategoryItem, SyncTransactionItem>): Promise<void> {
  for (const c of page.categories) {
    if (!c.id) continue;
    await upsertCategoryFromServer({
      uuid: c.id,
      name: c.name,
      type: c.type as TxType,
      deleted: c.deleted,
      updatedAt: Date.parse(c.updatedAt),
    });
  }

  for (const t of page.transactions) {
    if (!t.id) continue;
    const category = t.categoryId ? await getCategoryNameByUuid(t.categoryId) : null;

    let receiptUri: string | null = null;
    if (t.receiptData) {
      try {
        receiptUri = await writeReceiptFileFromBase64(t.receiptData, t.receiptMimeType);
      } catch {
        // Keep the rest of the pulled record even if the receipt itself fails to write locally.
      }
    }

    await upsertTransactionFromServer({
      uuid: t.id,
      category: category?.name ?? 'Other',
      type: t.type as TxType,
      amount: t.amount,
      note: t.note,
      payment: t.payment,
      date: t.transactionDate,
      deleted: t.deleted,
      updatedAt: Date.parse(t.updatedAt),
      receiptUri,
    });
  }
}

const realDeps: SyncEngineDeps<SyncCategoryRow, SyncTransactionRow, SyncCategoryItem, SyncTransactionItem> = {
  readDirtyCategories: getDirtyCategories,
  readDirtyTransactions: getDirtyTransactions,
  pushCategories,
  pushTransactions,
  clearCategoriesIfUnchanged: clearCategoriesDirtyIfUnchanged,
  clearTransactionsIfUnchanged: clearTransactionsDirtyIfUnchanged,
  pullPage: (since, cursor): Promise<SyncPullResult> => pullSync(since, cursor),
  applyPage,
  getLastSyncedAt,
  setLastSyncedAt,
};

/** Payee renames sync best-effort: a missing endpoint or offline never fails the main sync. */
async function syncPayeesBestEffort(): Promise<void> {
  try {
    for (const p of await getDirtyPayees()) {
      await putPayee(p.raw_name, p.display_name);
      await clearPayeeDirtyIfUnchanged(p.raw_key, p.updated_at);
    }
  } catch {
    // keep dirty, retried next sync
  }
  try {
    for (const p of await fetchPayees()) {
      await upsertPayeeFromServer({ raw: p.raw, displayName: p.displayName, updatedAt: Date.parse(p.updatedAt) || 0 });
    }
  } catch {
    // endpoint not available yet or offline
  }
}

let syncing = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;

export async function refreshPendingCount(): Promise<void> {
  try {
    setPendingCount(await countPendingChanges());
  } catch {
    // db not ready yet
  }
}

function scheduleRetry(delayMs: number) {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void syncNow();
  }, delayMs);
}

/**
 * Pushes local changes (batches of 50) then pulls server changes (following nextCursor).
 * No-op when not logged in or already running. Updates the sync status store and, on failure,
 * schedules a retry after 30 s, then 2 min, then 10 min.
 */
export async function syncNow(): Promise<void> {
  if (syncing) return;
  if (!(await isLoggedIn())) return;

  syncing = true;
  markSyncing();
  try {
    await runSync(realDeps);
    await syncPayeesBestEffort();
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    markSyncSuccess(Date.now(), await countPendingChanges().catch(() => 0));
  } catch (e) {
    const unreachable = e instanceof Error && e.message.startsWith('Could not reach the server');
    const delay = markSyncFailure(unreachable ? 'offline' : 'error', Date.now(), await countPendingChanges().catch(() => 0));
    scheduleRetry(delay);
  } finally {
    syncing = false;
  }
}
