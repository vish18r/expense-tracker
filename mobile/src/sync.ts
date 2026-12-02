import { isLoggedIn, pullSync, pushSync, type SyncCategoryItem, type SyncTransactionItem } from './api/client';
import {
  clearCategoryDirty,
  clearTransactionDirty,
  getCategoryNameByUuid,
  getCategoryUuidByName,
  getDirtyCategories,
  getDirtyTransactions,
  getLastSyncedAt,
  setLastSyncedAt,
  upsertCategoryFromServer,
  upsertTransactionFromServer,
  type TxType,
} from './db';
import { guessMimeTypeFromUri, readReceiptFileAsBase64, writeReceiptFileFromBase64 } from './receiptStorage';

function toIso(ms: number): string {
  return new Date(ms || Date.now()).toISOString();
}

async function push(): Promise<void> {
  const [dirtyCategories, dirtyTransactions] = await Promise.all([getDirtyCategories(), getDirtyTransactions()]);
  if (dirtyCategories.length === 0 && dirtyTransactions.length === 0) return;

  const categoryItems: SyncCategoryItem[] = dirtyCategories.map((c) => ({
    id: c.uuid,
    name: c.name,
    type: c.type,
    deleted: c.deleted === 1,
    updatedAt: toIso(c.updated_at),
  }));

  const categoryUuidByLocalName = new Map(dirtyCategories.map((c) => [`${c.type}:${c.name}`, c.uuid]));
  const transactionItems: SyncTransactionItem[] = [];
  for (const t of dirtyTransactions) {
    const categoryUuid =
      categoryUuidByLocalName.get(`${t.type}:${t.category}`) ?? (await getCategoryUuidByName(t.category, t.type));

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

    transactionItems.push({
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

  await pushSync(categoryItems, transactionItems);
  await clearCategoryDirty(dirtyCategories.map((c) => c.id));
  await clearTransactionDirty(dirtyTransactions.map((t) => t.id));
}

async function pull(): Promise<void> {
  const since = (await getLastSyncedAt()) ?? new Date(0).toISOString();
  const result = await pullSync(since);

  for (const c of result.categories) {
    if (!c.id) continue;
    await upsertCategoryFromServer({
      uuid: c.id,
      name: c.name,
      type: c.type as TxType,
      deleted: c.deleted,
      updatedAt: Date.parse(c.updatedAt),
    });
  }

  for (const t of result.transactions) {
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

  await setLastSyncedAt(result.serverTime);
}

let syncing = false;

/** Pushes local changes then pulls server changes. No-op when not logged in or already running. */
export async function syncNow(): Promise<void> {
  if (syncing) return;
  if (!(await isLoggedIn())) return;

  syncing = true;
  try {
    await push();
    await pull();
  } finally {
    syncing = false;
  }
}
