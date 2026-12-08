import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';

export type TxType = 'expense' | 'income';

export type Transaction = {
  id: number;
  type: TxType;
  amount: number;
  category: string;
  note: string;
  payment: string;
  date: string; // YYYY-MM-DD
  receiptUri: string | null;
};

export type TransactionInput = Omit<Transaction, 'id'> & { id?: number };

export type Category = { id: number; name: string; type: TxType };

export type MonthSummary = {
  income: number;
  expense: number;
  byCategory: { category: string; total: number }[];
};

const DEFAULT_CATEGORIES: [string, TxType][] = [
  ['Food', 'expense'],
  ['Travel', 'expense'],
  ['Bills', 'expense'],
  ['Shopping', 'expense'],
  ['Health', 'expense'],
  ['Entertainment', 'expense'],
  ['Other', 'expense'],
  ['Salary', 'income'],
  ['Business', 'income'],
  ['Gift', 'income'],
  ['Other', 'income'],
];

/** Fills in uuid/updated_at for rows created before sync columns existed. */
async function backfillSyncColumns(db: SQLite.SQLiteDatabase, table: 'categories' | 'transactions') {
  const rows = await db.getAllAsync<{ id: number }>(`SELECT id FROM ${table} WHERE uuid IS NULL`);
  const now = Date.now();
  for (const row of rows) {
    await db.runAsync(
      `UPDATE ${table} SET uuid = ?, updated_at = ?, dirty = 1 WHERE id = ?`,
      Crypto.randomUUID(),
      now,
      row.id,
    );
  }
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = initDb();
  return dbPromise;
}

/**
 * Current schema version, tracked via SQLite's PRAGMA user_version. Bump this and add a new
 * `if (version < N)` block in migrate() below whenever the schema changes -- never drop or
 * recreate existing tables, only ALTER TABLE / CREATE TABLE IF NOT EXISTS.
 */
const SCHEMA_VERSION = 3;

/**
 * Applies any migration steps the database hasn't seen yet, tracked via PRAGMA user_version.
 * Each version block only runs once per install and never drops data.
 */
async function migrate(db: SQLite.SQLiteDatabase): Promise<void> {
  const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = versionRow?.user_version ?? 0;

  if (version < 1) {
    // Version 1: add receiptUri + backend-sync bookkeeping columns (uuid/updated_at/dirty/
    // deleted) for installs that predate them. Wrapped in try/catch since some installs
    // already have these columns from before this versioned migration path existed.
    try {
      await db.execAsync('ALTER TABLE transactions ADD COLUMN receiptUri TEXT');
    } catch {
      // Column already exists; ignore.
    }
    for (const table of ['categories', 'transactions'] as const) {
      for (const ddl of [
        `ALTER TABLE ${table} ADD COLUMN uuid TEXT`,
        `ALTER TABLE ${table} ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0`,
        `ALTER TABLE ${table} ADD COLUMN dirty INTEGER NOT NULL DEFAULT 1`,
        `ALTER TABLE ${table} ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0`,
      ]) {
        try {
          await db.execAsync(ddl);
        } catch {
          // Column already exists; ignore.
        }
      }
    }
    await backfillSyncColumns(db, 'categories');
    await backfillSyncColumns(db, 'transactions');
    await db.execAsync('PRAGMA user_version = 1');
  }

  if (version < 2) {
    // Version 2: add ref_id to imported_sms, so a re-imported SMS can be recognized by its
    // UPI reference number (unique per real transaction) instead of only its row id, without
    // treating two separate same-day/same-amount/same-merchant purchases as duplicates.
    try {
      await db.execAsync('ALTER TABLE imported_sms ADD COLUMN ref_id TEXT');
    } catch {
      // Column already exists; ignore.
    }
    await db.execAsync('PRAGMA user_version = 2');
  }

  if (version < 3) {
    // Version 3: add SMS-fingerprint dedup columns to transactions, for the "Scan today"
    // import flow -- a row is skipped only when both its exact SMS fingerprint and received
    // time match an existing row, so two genuinely separate payments at different times (even
    // with the same amount and merchant) are never merged.
    for (const ddl of [
      'ALTER TABLE transactions ADD COLUMN sms_fingerprint TEXT',
      'ALTER TABLE transactions ADD COLUMN sms_received_at INTEGER',
      'ALTER TABLE transactions ADD COLUMN sms_sender TEXT',
    ]) {
      try {
        await db.execAsync(ddl);
      } catch {
        // Column already exists; ignore.
      }
    }
    await db.execAsync(
      'CREATE INDEX IF NOT EXISTS idx_tx_sms_dedup ON transactions (sms_fingerprint, sms_received_at)',
    );
    await db.execAsync('PRAGMA user_version = 3');
  }
}

async function initDb(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('expenses.db');
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      UNIQUE (name, type)
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      category TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      payment TEXT NOT NULL DEFAULT 'Cash',
      date TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions (date);
    CREATE TABLE IF NOT EXISTS sync_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS imported_sms (
      sms_id TEXT PRIMARY KEY,
      transaction_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS notification_candidates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      merchant TEXT NOT NULL,
      date TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      imported INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL
    );
  `);

  await migrate(db);

  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM categories',
  );
  if (row && row.c === 0) {
    for (const [name, type] of DEFAULT_CATEGORIES) {
      await db.runAsync(
        'INSERT OR IGNORE INTO categories (name, type) VALUES (?, ?)',
        name,
        type,
      );
    }
  }
  return db;
}

// ---------- Categories ----------

export async function listCategories(type: TxType): Promise<Category[]> {
  const db = await getDb();
  return db.getAllAsync<Category>(
    'SELECT id, name, type FROM categories WHERE type = ? AND deleted = 0 ORDER BY name',
    type,
  );
}

export async function addCategory(name: string, type: TxType): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR IGNORE INTO categories (name, type, uuid, updated_at, dirty, deleted) VALUES (?, ?, ?, ?, 1, 0)',
    name.trim(),
    type,
    Crypto.randomUUID(),
    Date.now(),
  );
}

export async function deleteCategory(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE categories SET deleted = 1, dirty = 1, updated_at = ? WHERE id = ?',
    Date.now(),
    id,
  );
}

// ---------- Transactions ----------

/** Transactions in a month ("YYYY-MM"), optionally filtered by text in note or category */
export async function listTransactions(
  month: string,
  search: string,
): Promise<Transaction[]> {
  const db = await getDb();
  const like = `%${search.trim()}%`;
  return db.getAllAsync<Transaction>(
    `SELECT * FROM transactions
     WHERE substr(date, 1, 7) = ? AND deleted = 0 AND (note LIKE ? OR category LIKE ?)
     ORDER BY date DESC, id DESC`,
    month,
    like,
    like,
  );
}

/** Returns true if at least one non-deleted transaction is dated today (device-local date). */
export async function hasEntriesToday(): Promise<boolean> {
  const db = await getDb();
  const today = new Date().toISOString().slice(0, 10);
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM transactions WHERE date = ? AND deleted = 0',
    today,
  );
  return (row?.c ?? 0) > 0;
}

export async function getTransaction(id: number): Promise<Transaction | null> {
  const db = await getDb();
  return db.getFirstAsync<Transaction>(
    'SELECT * FROM transactions WHERE id = ?',
    id,
  );
}

export async function saveTransaction(input: TransactionInput): Promise<number> {
  const db = await getDb();
  const now = Date.now();
  if (input.id) {
    await db.runAsync(
      `UPDATE transactions
       SET type = ?, amount = ?, category = ?, note = ?, payment = ?, date = ?, receiptUri = ?,
           updated_at = ?, dirty = 1
       WHERE id = ?`,
      input.type,
      input.amount,
      input.category,
      input.note,
      input.payment,
      input.date,
      input.receiptUri,
      now,
      input.id,
    );
    return input.id;
  }
  const result = await db.runAsync(
    `INSERT INTO transactions (type, amount, category, note, payment, date, receiptUri, uuid, updated_at, dirty, deleted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
    input.type,
    input.amount,
    input.category,
    input.note,
    input.payment,
    input.date,
    input.receiptUri,
    Crypto.randomUUID(),
    now,
  );
  return result.lastInsertRowId;
}

export async function deleteTransaction(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE transactions SET deleted = 1, dirty = 1, updated_at = ? WHERE id = ?',
    Date.now(),
    id,
  );
}

// ---------- SMS import tracking ----------

/** Returns the subset of smsIds that have already been imported as transactions. */
export async function filterAlreadyImportedSmsIds(smsIds: string[]): Promise<Set<string>> {
  if (smsIds.length === 0) return new Set();
  const db = await getDb();
  const placeholders = smsIds.map(() => '?').join(',');
  const rows = await db.getAllAsync<{ sms_id: string }>(
    `SELECT sms_id FROM imported_sms WHERE sms_id IN (${placeholders})`,
    ...smsIds,
  );
  return new Set(rows.map((r) => r.sms_id));
}

/**
 * Returns the set of UPI reference numbers already recorded against an imported SMS. A
 * reference number is unique per real transaction (unlike date+amount+merchant, which two
 * separate same-day purchases can share), so it safely catches a re-scanned SMS even if its
 * row id changed, without mistaking two genuinely different transactions for duplicates.
 */
export async function listImportedRefIds(): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ ref_id: string }>(
    'SELECT ref_id FROM imported_sms WHERE ref_id IS NOT NULL',
  );
  return new Set(rows.map((r) => r.ref_id));
}

export async function markSmsImported(smsId: string, transactionId: number, refId: string | null = null): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO imported_sms (sms_id, transaction_id, ref_id) VALUES (?, ?, ?)',
    smsId,
    transactionId,
    refId,
  );
}

/**
 * Checks whether a non-deleted transaction already exists with this exact SMS fingerprint AND
 * received time (to the millisecond). Both must match to count as the same SMS -- two payments
 * with the same fingerprint inputs but different received times are never treated as the same
 * message, and vice versa.
 */
export async function findSmsTransactionByFingerprint(
  smsFingerprint: string,
  smsReceivedAt: number,
): Promise<boolean> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM transactions WHERE deleted = 0 AND sms_fingerprint = ? AND sms_received_at = ?',
    smsFingerprint,
    smsReceivedAt,
  );
  return (row?.c ?? 0) > 0;
}

export type SmsTransactionInput = {
  type: TxType;
  amount: number;
  category: string;
  note: string;
  payment: string;
  date: string; // YYYY-MM-DD
  smsFingerprint: string;
  smsReceivedAt: number;
  smsSender: string;
};

/**
 * Inserts a new transaction imported from SMS, recording its fingerprint/received-time/sender
 * so a later re-scan of the same SMS can be recognized and skipped. Always inserts a new row --
 * never updates an existing one, so a scan can only ever add rows, never change them.
 */
export async function saveSmsTransaction(input: SmsTransactionInput): Promise<number> {
  const db = await getDb();
  const now = Date.now();
  const result = await db.runAsync(
    `INSERT INTO transactions
       (type, amount, category, note, payment, date, receiptUri, uuid, updated_at, dirty, deleted,
        sms_fingerprint, sms_received_at, sms_sender)
     VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 1, 0, ?, ?, ?)`,
    input.type,
    input.amount,
    input.category,
    input.note,
    input.payment,
    input.date,
    Crypto.randomUUID(),
    now,
    input.smsFingerprint,
    input.smsReceivedAt,
    input.smsSender,
  );
  return result.lastInsertRowId;
}

// ---------- Notification-based capture ----------

export type NotificationCandidate = {
  id: number;
  type: TxType;
  amount: number;
  merchant: string;
  date: string;
  raw_text: string;
  imported: number;
  created_at: number;
};

/** Called from the headless notification-listener task to queue a captured payment. */
export async function addNotificationCandidate(c: {
  type: TxType;
  amount: number;
  merchant: string;
  date: string;
  rawText: string;
}): Promise<void> {
  const db = await getDb();
  // Avoid queuing an exact duplicate of a still-unreviewed candidate (notification apps often re-post updates).
  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM notification_candidates WHERE raw_text = ? AND imported = 0',
    c.rawText,
  );
  if (existing) return;
  await db.runAsync(
    'INSERT INTO notification_candidates (type, amount, merchant, date, raw_text, imported, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)',
    c.type,
    c.amount,
    c.merchant,
    c.date,
    c.rawText,
    Date.now(),
  );
}

export async function listPendingNotificationCandidates(): Promise<NotificationCandidate[]> {
  const db = await getDb();
  return db.getAllAsync<NotificationCandidate>(
    'SELECT * FROM notification_candidates WHERE imported = 0 ORDER BY created_at DESC',
  );
}

export async function markNotificationCandidateImported(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE notification_candidates SET imported = 1 WHERE id = ?', id);
}

export async function dismissNotificationCandidate(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM notification_candidates WHERE id = ?', id);
}

export async function countPendingNotificationCandidates(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM notification_candidates WHERE imported = 0',
  );
  return row?.c ?? 0;
}

export type MonthTotals = { month: string; income: number; expense: number };

/** Income and expense totals for each of the given months ("YYYY-MM"), in order */
export async function monthlyTrend(months: string[]): Promise<MonthTotals[]> {
  const db = await getDb();
  const result: MonthTotals[] = [];
  for (const m of months) {
    const rows = await db.getAllAsync<{ type: TxType; total: number }>(
      `SELECT type, SUM(amount) AS total FROM transactions
       WHERE substr(date, 1, 7) = ? AND deleted = 0 GROUP BY type`,
      m,
    );
    result.push({
      month: m,
      income: rows.find((r) => r.type === 'income')?.total ?? 0,
      expense: rows.find((r) => r.type === 'expense')?.total ?? 0,
    });
  }
  return result;
}

/** Totals and top spending categories for a month ("YYYY-MM") */
export async function monthSummary(month: string): Promise<MonthSummary> {
  const db = await getDb();
  const totals = await db.getAllAsync<{ type: TxType; total: number }>(
    `SELECT type, SUM(amount) AS total FROM transactions
     WHERE substr(date, 1, 7) = ? AND deleted = 0 GROUP BY type`,
    month,
  );
  const byCategory = await db.getAllAsync<{ category: string; total: number }>(
    `SELECT category, SUM(amount) AS total FROM transactions
     WHERE substr(date, 1, 7) = ? AND deleted = 0 AND type = 'expense'
     GROUP BY category ORDER BY total DESC LIMIT 5`,
    month,
  );
  const income = totals.find((t) => t.type === 'income')?.total ?? 0;
  const expense = totals.find((t) => t.type === 'expense')?.total ?? 0;
  return { income, expense, byCategory };
}

// ---------- Backend sync ----------

export type SyncCategoryRow = { id: number; uuid: string; name: string; type: TxType; deleted: number; updated_at: number };
export type SyncTransactionRow = {
  id: number;
  uuid: string;
  type: TxType;
  amount: number;
  category: string;
  note: string;
  payment: string;
  date: string;
  deleted: number;
  updated_at: number;
  receiptUri: string | null;
};

export async function getDirtyCategories(): Promise<SyncCategoryRow[]> {
  const db = await getDb();
  return db.getAllAsync<SyncCategoryRow>(
    'SELECT id, uuid, name, type, deleted, updated_at FROM categories WHERE dirty = 1',
  );
}

export async function getDirtyTransactions(): Promise<SyncTransactionRow[]> {
  const db = await getDb();
  return db.getAllAsync<SyncTransactionRow>(
    'SELECT id, uuid, type, amount, category, note, payment, date, deleted, updated_at, receiptUri FROM transactions WHERE dirty = 1',
  );
}

export async function clearCategoryDirty(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  await db.runAsync(`UPDATE categories SET dirty = 0 WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids);
}

export async function clearTransactionDirty(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  await db.runAsync(`UPDATE transactions SET dirty = 0 WHERE id IN (${ids.map(() => '?').join(',')})`, ...ids);
}

export async function getCategoryNameByUuid(uuid: string): Promise<{ name: string; type: TxType } | null> {
  const db = await getDb();
  return db.getFirstAsync<{ name: string; type: TxType }>(
    'SELECT name, type FROM categories WHERE uuid = ?',
    uuid,
  );
}

export async function getCategoryUuidByName(name: string, type: TxType): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ uuid: string }>(
    'SELECT uuid FROM categories WHERE name = ? AND type = ?',
    name,
    type,
  );
  return row?.uuid ?? null;
}

/** Inserts or updates a locally-known category from a server record, keyed by its uuid. */
export async function upsertCategoryFromServer(c: {
  uuid: string;
  name: string;
  type: TxType;
  deleted: boolean;
  updatedAt: number;
}): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: number; updated_at: number }>(
    'SELECT id, updated_at FROM categories WHERE uuid = ?',
    c.uuid,
  );
  if (existing) {
    if (c.updatedAt <= existing.updated_at) return; // local copy is already current or newer
    await db.runAsync(
      'UPDATE categories SET name = ?, type = ?, deleted = ?, updated_at = ?, dirty = 0 WHERE id = ?',
      c.name,
      c.type,
      c.deleted ? 1 : 0,
      c.updatedAt,
      existing.id,
    );
  } else {
    await db.runAsync(
      'INSERT INTO categories (name, type, uuid, updated_at, dirty, deleted) VALUES (?, ?, ?, ?, 0, ?)',
      c.name,
      c.type,
      c.uuid,
      c.updatedAt,
      c.deleted ? 1 : 0,
    );
  }
}

/** Inserts or updates a locally-known transaction from a server record, keyed by its uuid. */
export async function upsertTransactionFromServer(t: {
  uuid: string;
  category: string;
  type: TxType;
  amount: number;
  note: string;
  payment: string;
  date: string;
  deleted: boolean;
  updatedAt: number;
  receiptUri: string | null;
}): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: number; updated_at: number }>(
    'SELECT id, updated_at FROM transactions WHERE uuid = ?',
    t.uuid,
  );
  if (existing) {
    if (t.updatedAt <= existing.updated_at) return;
    await db.runAsync(
      `UPDATE transactions
       SET type = ?, amount = ?, category = ?, note = ?, payment = ?, date = ?, deleted = ?, updated_at = ?, dirty = 0, receiptUri = ?
       WHERE id = ?`,
      t.type,
      t.amount,
      t.category,
      t.note,
      t.payment,
      t.date,
      t.deleted ? 1 : 0,
      t.updatedAt,
      t.receiptUri,
      existing.id,
    );
  } else {
    await db.runAsync(
      `INSERT INTO transactions (type, amount, category, note, payment, date, receiptUri, uuid, updated_at, dirty, deleted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      t.type,
      t.amount,
      t.category,
      t.note,
      t.payment,
      t.date,
      t.receiptUri,
      t.uuid,
      t.updatedAt,
      t.deleted ? 1 : 0,
    );
  }
}

export async function getLastSyncedAt(): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM sync_meta WHERE key = ?', 'last_synced_at');
  return row?.value ?? null;
}

export async function setLastSyncedAt(isoInstant: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)',
    'last_synced_at',
    isoInstant,
  );
}
