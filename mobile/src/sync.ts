import {isExiting} from './sessionExit';
import {
  ApiError,
  AuthError,
  NetworkError,
  isLoggedIn, getToken, fetchMe, getMustChangePassword,
  pullSync,
  pushSync,
  type SyncCategoryItem,
  type SyncPullResult,
  type SyncTransactionItem,
} from './api/client';
import { categoryFill } from './categoryStyle';
import { fetchPayees, putPayee } from './api/payees';
import { getReminderSettings, putReminderSettings } from './api/client';
import { syncDailyCloudBestEffort } from './dailyCloudSync';
import {
  clearReminderDirty,
  getReminderSettings as getLocalReminderSettings,
  readReminderSyncState,
  writeReminderLocal,
} from './reminders';
import {
  clearCategoriesDirtyIfUnchanged,
  clearPayeeDirtyIfUnchanged,
  clearTransactionsDirtyIfUnchanged,
  countPendingChanges,
  getSyncMeta,
  markAllForInitialUpload,
  markTransactionSkipped,
  setSyncMeta,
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
import { PartialPushError, runSync, type PullPage, type SyncEngineDeps } from './syncEngine';
import { ledgerSyncNow } from './ledgerSync';
import { clockOffsetMs, keepUnsentIds, rowsToClear, serverEditTimeMs } from './syncRules';
import { markSyncAuthFailure, markSyncFailure, markSyncing, markSyncSuccess, setPendingCount } from './syncStatus';

let clockOffset = 0;
let offsetLoaded = false;
let lastKeepUnsent = new Set<number>();

/** Edit time in server-clock terms, so an edit made on a phone with a slow clock is not skipped as old. */
function toIso(ms: number): string {
  return new Date(serverEditTimeMs(ms || Date.now(), clockOffset)).toISOString();
}

async function loadClockOffset(): Promise<void> {
  if (offsetLoaded) return;
  offsetLoaded = true;
  const saved = Number(await getSyncMeta('clock_offset_ms'));
  if (Number.isFinite(saved)) clockOffset = saved;
}

async function pushCategories(rows: SyncCategoryRow[]): Promise<void> {
  const items: SyncCategoryItem[] = rows.map((c) => ({
    id: c.uuid,
    name: c.name,
    type: c.type,
    deleted: c.deleted === 1,
    updatedAt: toIso(c.updated_at),
    icon: c.icon,
    color: categoryFill(c.name),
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
      categoryName: t.category,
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
  lastKeepUnsent = new Set();
  const result = await pushSync([], items);
  if (result.skippedDueToConflict === 0) return;
  // The server skipped part of this batch but does not say which rows, so every row in it stays unsent
  // and counts one try. A row the server keeps skipping is given up after MAX_SKIP_ATTEMPTS.
  const attemptsById: Record<number, number> = {};
  const ids: number[] = [];
  for (const r of rows) {
    attemptsById[r.id] = await markTransactionSkipped(r.id);
    ids.push(r.id);
  }
  lastKeepUnsent = keepUnsentIds(ids, attemptsById);
}

/** A local database write failed while applying a pulled record: reported separately from network errors. */
export class LocalSaveError extends Error {
  readonly what: 'category' | 'transaction';
  constructor(what: 'category' | 'transaction', cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause));
    this.name = 'LocalSaveError';
    this.what = what;
  }
}

async function saveLocally(what: 'category' | 'transaction', write: () => Promise<void>): Promise<void> {
  try {
    await write();
  } catch (e) {
    throw new LocalSaveError(what, e);
  }
}

async function applyPage(page: PullPage<SyncCategoryItem, SyncTransactionItem>): Promise<void> {
  for (const c of page.categories) {
    if (!c.id) continue;
    const uuid = c.id;
    await saveLocally('category', () =>
      upsertCategoryFromServer({
        uuid,
        name: c.name,
        type: c.type as TxType,
        deleted: c.deleted,
        updatedAt: Date.parse(c.updatedAt),
        icon: c.icon ?? null,
      }),
    );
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

    const uuid = t.id;
    await saveLocally('transaction', () =>
      upsertTransactionFromServer({
        uuid,
        category: category?.name ?? null,
        type: t.type as TxType,
        amount: t.amount,
        note: t.note ?? '',
        payment: t.payment ?? 'Cash',
        date: t.transactionDate,
        deleted: t.deleted,
        updatedAt: Date.parse(t.updatedAt),
        receiptUri,
      }),
    );
  }
}

const realDeps: SyncEngineDeps<SyncCategoryRow, SyncTransactionRow, SyncCategoryItem, SyncTransactionItem> = {
  readDirtyCategories: getDirtyCategories,
  readDirtyTransactions: getDirtyTransactions,
  pushCategories,
  pushTransactions,
  clearCategoriesIfUnchanged: clearCategoriesDirtyIfUnchanged,
  clearTransactionsIfUnchanged: (rows) => clearTransactionsDirtyIfUnchanged(rowsToClear(rows, lastKeepUnsent)),
  pullPage: async (since, cursor): Promise<SyncPullResult> => {
    const page = await pullSync(since, cursor);
    const off = clockOffsetMs(page.serverTime, Date.now());
    if (off !== null) {
      clockOffset = off;
      await setSyncMeta('clock_offset_ms', String(off));
    }
    return page;
  },
  applyPage,
  getLastSyncedAt,
  setLastSyncedAt,
  // Retrying single rows cannot help when there is no connection or the login was rejected.
  isFatal: (e) => e instanceof NetworkError || e instanceof AuthError || (e instanceof ApiError && e.status===403),
};

/** Short, human reason shown next to "Sync problem". */
export function failureReason(e: unknown): string {
  if (e instanceof NetworkError) return 'no connection';
  if (e instanceof PartialPushError) return `${e.failedRows} change${e.failedRows === 1 ? '' : 's'} rejected by the server`;
  if (e instanceof LocalSaveError) return `could not save a ${e.what} on this phone`;
  if (e instanceof ApiError) return e.status !== undefined && e.status >= 500 ? 'server error' : 'server rejected the request';
  const detail = e instanceof Error ? e.message : String(e);
  return ('unexpected error: ' + detail.replace(/\s+/g, ' ').slice(0, 90)).trim();
}

/** Payee renames sync best-effort: a missing endpoint or offline never fails the main sync. */
/**
 * Reminder settings: pushes local changes made since the last sync, otherwise applies the server's copy
 * when it is newer. Best effort: a failure here never blocks the main sync.
 */
async function syncReminderSettingsBestEffort(): Promise<void> {
  try {
    const local = await readReminderSyncState();
    if (local.dirty) {
      const settings = await getLocalReminderSettings();
      await putReminderSettings({
        reminderEnabled: settings.enabled,
        reminderHour: settings.hour,
        reminderMinute: settings.minute,
        updatedAt: new Date(local.updatedAtMs || Date.now()).toISOString(),
      });
      await clearReminderDirty();
      return;
    }
    const server = await getReminderSettings();
    const serverMs = Date.parse(server.updatedAt);
    if (Number.isFinite(serverMs) && serverMs > local.updatedAtMs) {
      await writeReminderLocal(
        { enabled: server.reminderEnabled, hour: server.reminderHour, minute: server.reminderMinute },
        serverMs,
      );
    }
  } catch {
    // Retried on the next sync. The error text may include settings, so it is not logged.
  }
}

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
 * Concurrent callers await the current session sync. Updates the sync status store and, on failure,
 * schedules a retry after 30 s, then 2 min, then 10 min.
 */
let sessionWork: Promise<void>|undefined;
export async function stopSyncForLogout(){
  // Wait for an in-flight sync, but never longer than 1.5 s, so logout cannot hang on a slow network.
  await Promise.race([sessionWork?.catch(()=>{}),new Promise<void>(r=>setTimeout(r,50))]);
  if(retryTimer)clearTimeout(retryTimer);
  retryTimer=null;
}
export async function syncNow(): Promise<void> {
  if(isExiting())return;
  if(sessionWork)return sessionWork;
  sessionWork=runForSession();
  try{await sessionWork}finally{sessionWork=undefined}
}
async function runForSession(): Promise<void> {
  if (syncing) return;
  if (!(await isLoggedIn())||await getMustChangePassword()) return;

  syncing = true;
  markSyncing();
  try {
    const token=await getToken();
    if(!token)return;
    const me=await fetchMe();
    if(token!==await getToken())return;
    await import('./useRole').then(state=>state.rememberRole(me));
    if(me.role==='GENERAL_USER'){
      await import('./shop').then(shop=>shop.syncKhata({token,me}));
      markSyncSuccess(Date.now(),0);
      return;
    }
    await loadClockOffset();
    if ((await getSyncMeta('initial_upload_v1')) !== '1') {
      await markAllForInitialUpload();
      await setSyncMeta('initial_upload_v1', '1');
    }
    await runSync(realDeps);
    await syncPayeesBestEffort();
    await syncReminderSettingsBestEffort();
    await syncDailyCloudBestEffort();
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    markSyncSuccess(Date.now(), await countPendingChanges().catch(() => 0));
  } catch (e) {
    const pending = await countPendingChanges().catch(() => 0);
    if (e instanceof AuthError) {
      // The server rejected our token: retrying on a timer cannot help, the user must log in again.
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      markSyncAuthFailure(pending);
    } else {
      const delay = markSyncFailure(e instanceof NetworkError ? 'offline' : 'error', Date.now(), pending, failureReason(e));
      scheduleRetry(delay);
    }
  } finally {
    syncing = false;
    // The shop ledger outbox is sent after every normal sync; it never throws and does nothing for non-staff roles.
    void ledgerSyncNow();
  }
}
