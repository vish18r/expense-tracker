import { collectionViewer, readLocalDataOwner, writeLocalDataOwner } from './api/client';
import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { normalizePayeeKey } from './utils/payee';
import { setPickedCategoryIcons } from './categoryIconStore';
import { computeCandidateFingerprint } from './fingerprint';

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

/** `icon` is the icon the user picked on this phone (local only); null means "suggest from the name". */
export type Category = { id: number; name: string; type: TxType; icon?: string | null };

export type MonthSummary = {
  income: number;
  expense: number;
  byCategory: { category: string; total: number }[];
};

/** Added in version 12. Existing installs get these once (see migrate); new installs get the full list. */
const NEW_DEFAULT_CATEGORIES: [string, TxType][] = [
  ['Groceries', 'expense'],
  ['Vegetables', 'expense'],
  ['Dairy', 'expense'],
  ['Tea & coffee', 'expense'],
  ['Snacks', 'expense'],
  ['Restaurant', 'expense'],
  ['Drinks', 'expense'],
  ['Fuel', 'expense'],
  ['Public transport', 'expense'],
  ['Train', 'expense'],
  ['Flights', 'expense'],
  ['Hotel', 'expense'],
  ['Rent', 'expense'],
  ['Electricity', 'expense'],
  ['Water bill', 'expense'],
  ['Gas bill', 'expense'],
  ['Mobile recharge', 'expense'],
  ['Internet', 'expense'],
  ['Subscriptions', 'expense'],
  ['Clothing', 'expense'],
  ['Footwear', 'expense'],
  ['Salon', 'expense'],
  ['Personal care', 'expense'],
  ['Medicine', 'expense'],
  ['Doctor', 'expense'],
  ['Insurance', 'expense'],
  ['Gym', 'expense'],
  ['Sports', 'expense'],
  ['Movies', 'expense'],
  ['Games', 'expense'],
  ['Music', 'expense'],
  ['Books', 'expense'],
  ['School fees', 'expense'],
  ['Tuition', 'expense'],
  ['Electronics', 'expense'],
  ['Furniture', 'expense'],
  ['Home repair', 'expense'],
  ['Pets', 'expense'],
  ['Donations', 'expense'],
  ['Bank charges', 'expense'],
  ['Loan EMI', 'expense'],
  ['Investments', 'expense'],
  ['Freelance', 'income'],
  ['Interest', 'income'],
  ['Commission', 'income'],
  ['Sales', 'income'],
  ['Bonus', 'income'],
  ['Dividend', 'income'],
];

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
  ...NEW_DEFAULT_CATEGORIES,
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

let localChangeListener: (() => void) | null = null;

/** Lets the sync layer know a local write happened (to refresh the pending count and sync soon). */
export function setLocalChangeListener(fn: (() => void) | null): void {
  localChangeListener = fn;
}

function notifyLocalChange(): void {
  try {
    localChangeListener?.();
  } catch {
    // never let a listener break a local write
  }
}

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = initDb();
  return dbPromise;
}

/**
 * Current schema version, tracked via SQLite's PRAGMA user_version. Bump this and add a new
 * `if (version < N)` block in migrate() below whenever the schema changes -- never drop or
 * recreate existing tables, only ALTER TABLE / CREATE TABLE IF NOT EXISTS.
 */
const SCHEMA_VERSION = 21;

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

  if (version < 4) {
    // Version 4: user-chosen display names for payees (rename), synced via /api/payees.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS payee_names (
        raw_key TEXT PRIMARY KEY,
        raw_name TEXT NOT NULL,
        display_name TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        dirty INTEGER NOT NULL DEFAULT 1
      )
    `);
    await db.execAsync('PRAGMA user_version = 4');
  }

  if (version < 5) {
    // Version 5: the shop's Daily collection (Paytm for Business payments, cash sales). A separate
    // table on purpose: no personal balance, income, expense, budget, insight or AI query reads it.
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS collection_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fingerprint TEXT NOT NULL UNIQUE,
        source TEXT NOT NULL,
        event_type TEXT NOT NULL,
        payer_name TEXT NOT NULL,
        amount REAL NOT NULL,
        occurred_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        synced INTEGER NOT NULL DEFAULT 0,
        idempotency_key TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_collection_occurred ON collection_entries (occurred_at);
    `);
    await db.execAsync('PRAGMA user_version = 5');
  }

  if (version < 6) {
    // Version 6: the shop-ledger outbox. synced: 0 = waiting, 1 = sent, 2 = rejected by the server.
    for (const ddl of [
      'ALTER TABLE collection_entries ADD COLUMN sync_error TEXT',
      'ALTER TABLE collection_entries ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0',
    ]) {
      try {
        await db.execAsync(ddl);
      } catch {
        // Column already exists; ignore.
      }
    }
    await db.execAsync('PRAGMA user_version = 6');
  }

  if (version < 7) {
    // Version 7: per-row count of pushes the server skipped, so a row is only given up after repeated skips.
    try {
      await db.execAsync('ALTER TABLE transactions ADD COLUMN push_attempts INTEGER NOT NULL DEFAULT 0');
    } catch {
      // Column already exists; ignore.
    }
    await db.execAsync('PRAGMA user_version = 7');
  }

  if (version < 8) {
    // Version 8: the icon the user picked for a category. Stays on this phone (not synced).
    try {
      await db.execAsync('ALTER TABLE categories ADD COLUMN icon TEXT');
    } catch {
      // Column already exists; ignore.
    }
    await db.execAsync('PRAGMA user_version = 8');
  }

  if (version < 9) {
    // Version 9: the server's ledger id for each collection entry (so it can be reversed later), and a
    // reversed flag so a deleted or replaced entry leaves the list, the totals and the sync queue.
    try {
      await db.execAsync('ALTER TABLE collection_entries ADD COLUMN server_id TEXT');
    } catch {
      // Column already exists; ignore.
    }
    try {
      await db.execAsync('ALTER TABLE collection_entries ADD COLUMN reversed INTEGER NOT NULL DEFAULT 0');
    } catch {
      // Column already exists; ignore.
    }
    await db.execAsync('PRAGMA user_version = 9');
  }
  if (version < 10) {
    // Version 10: captured payments keep parsed fields and a fingerprint only. Raw notification text is
    // cleared (the column stays, because tables are never dropped) and no longer written.
    try {
      await db.execAsync('ALTER TABLE notification_candidates ADD COLUMN fingerprint TEXT');
    } catch {
      // Column already exists; ignore.
    }
    await db.execAsync("UPDATE notification_candidates SET raw_text = '' WHERE raw_text <> ''");
    await db.execAsync(
      'CREATE INDEX IF NOT EXISTS idx_candidates_fingerprint ON notification_candidates (fingerprint)',
    );
    await db.execAsync('PRAGMA user_version = 10');
  }
  if (version < 11) {
    // Version 11: sync columns so Daily collection and captured payments reach the server. daily_synced 0 =
    // not yet on the server (every existing row starts at 0, which is the one-time upload).
    for (const ddl of [
      'ALTER TABLE collection_entries ADD COLUMN client_id TEXT',
      'ALTER TABLE collection_entries ADD COLUMN updated_at INTEGER',
      'ALTER TABLE collection_entries ADD COLUMN daily_synced INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE notification_candidates ADD COLUMN client_id TEXT',
      'ALTER TABLE notification_candidates ADD COLUMN updated_at INTEGER',
      'ALTER TABLE notification_candidates ADD COLUMN daily_synced INTEGER NOT NULL DEFAULT 0',
      'ALTER TABLE notification_candidates ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0',
    ]) {
      try {
        await db.execAsync(ddl);
      } catch {
        // Column already exists; ignore.
      }
    }
    await db.execAsync('UPDATE collection_entries SET updated_at = created_at WHERE updated_at IS NULL');
    await db.execAsync('UPDATE notification_candidates SET updated_at = created_at WHERE updated_at IS NULL');
    await db.execAsync('PRAGMA user_version = 11');
  }
  if (version < 12) {
    // Version 12: more default categories. Only for installs that already have categories; a fresh install
    // gets the full list from the seed below. Each new row is marked dirty so it syncs to the server.
    const count = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM categories');
    if ((count?.c ?? 0) > 0) {
      for (const [name, type] of NEW_DEFAULT_CATEGORIES) {
        await db.runAsync(
          'INSERT OR IGNORE INTO categories (name, type, uuid, updated_at, dirty, deleted) VALUES (?, ?, ?, ?, 1, 0)',
          name,
          type,
          Crypto.randomUUID(),
          Date.now(),
        );
      }
    }
    await db.execAsync('PRAGMA user_version = 12');
  }
  if (version < 13) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(`ALTER TABLE collection_entries ADD COLUMN note TEXT;
        ALTER TABLE collection_entries ADD COLUMN added_by TEXT;
        ALTER TABLE collection_entries ADD COLUMN viewer TEXT;
        ALTER TABLE collection_entries ADD COLUMN amount_paise INTEGER;
        ALTER TABLE collection_entries ADD COLUMN deleted_at INTEGER;
        UPDATE collection_entries SET amount_paise=ROUND(amount*100), deleted_at=CASE WHEN reversed=1 THEN updated_at END;
        CREATE INDEX idx_collection_view ON collection_entries(viewer, occurred_at);
        CREATE TABLE collection_sources(viewer TEXT, clientId TEXT, name TEXT, icon TEXT, color TEXT,
          updatedAt INTEGER, deleted INTEGER DEFAULT 0, pending INTEGER DEFAULT 0, PRIMARY KEY(viewer,clientId));
        PRAGMA user_version = 13;`);
    });
  }
  if (version < 14) {
    await db.execAsync(`CREATE INDEX IF NOT EXISTS idx_find_tx ON transactions(deleted,date,amount);
      CREATE INDEX IF NOT EXISTS idx_find_category ON categories(deleted,name COLLATE NOCASE);
      CREATE INDEX IF NOT EXISTS idx_find_payee ON payee_names(display_name COLLATE NOCASE);
      CREATE INDEX IF NOT EXISTS idx_find_shop ON collection_entries(viewer,reversed,occurred_at,amount_paise);
      CREATE INDEX IF NOT EXISTS idx_find_message ON notification_candidates(deleted,merchant COLLATE NOCASE);
      CREATE TABLE IF NOT EXISTS search_messages(viewer TEXT, sms_id TEXT,sender TEXT,merchant TEXT,amount REAL,date TEXT,
        PRIMARY KEY(viewer,sms_id));
      CREATE INDEX IF NOT EXISTS idx_find_sms ON search_messages(viewer,amount,date);
      CREATE TABLE IF NOT EXISTS search_authors(viewer TEXT, author TEXT, name TEXT, PRIMARY KEY(viewer,author));
      PRAGMA user_version=14;`);
  }
  if(version<15){
    await db.execAsync(`CREATE TABLE IF NOT EXISTS daily_income(
      viewer TEXT NOT NULL, client_id TEXT NOT NULL, source_id TEXT NOT NULL,
      amount_paise INTEGER NOT NULL CHECK(amount_paise>0), note TEXT, customer_name TEXT,
      occurred_at INTEGER NOT NULL, added_by TEXT NOT NULL, author_name TEXT,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER, void_reason TEXT,
      PRIMARY KEY(viewer,client_id));
      CREATE INDEX IF NOT EXISTS idx_income_time ON daily_income(viewer,occurred_at);
      CREATE INDEX IF NOT EXISTS idx_income_author ON daily_income(added_by,occurred_at);
      CREATE INDEX IF NOT EXISTS idx_income_channel ON daily_income(viewer,source_id,occurred_at);
      CREATE TABLE IF NOT EXISTS income_sources(
        viewer TEXT NOT NULL,client_id TEXT NOT NULL,name TEXT NOT NULL,icon TEXT NOT NULL,color TEXT NOT NULL,
        sort INTEGER NOT NULL,updated_at INTEGER NOT NULL,deleted_at INTEGER,PRIMARY KEY(viewer,client_id));
      CREATE TABLE IF NOT EXISTS income_outbox(
        seq INTEGER PRIMARY KEY AUTOINCREMENT,viewer TEXT NOT NULL,kind TEXT NOT NULL,
        payload TEXT,accepted INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS idx_income_queue ON income_outbox(viewer,accepted,kind,seq);
      PRAGMA user_version=15;`);
  }
  if (version < 16) {
    await db.execAsync(`CREATE INDEX IF NOT EXISTS idx_tx_month_recent
      ON transactions(substr(date, 1, 7), date DESC, id DESC) WHERE deleted = 0;
      PRAGMA user_version=16;`);
  }
  if (version < 17) {
    // Expenses captured before keyword categorising were all saved as 'Other'. Re-categorise the ones
    // that have a note. Rows with no note stay 'Other' (edit them by hand). Changed rows are marked dirty so they sync.
    const { categoryForText } = await import('./quickEntry');
    const rows = await db.getAllAsync<{ id: number; note: string }>(
      "SELECT id, note FROM transactions WHERE deleted = 0 AND type = 'expense' AND category = 'Other' AND note IS NOT NULL AND note != ''",
    );
    const now = Date.now();
    for (const r of rows) {
      const category = categoryForText(r.note);
      if (category !== 'Other') {
        await db.runAsync('UPDATE transactions SET category = ?, updated_at = ?, dirty = 1 WHERE id = ?', category, now, r.id);
      }
    }
    await db.execAsync('PRAGMA user_version = 17');
  }
  if (version < 18) {
    // Undo the version-17 guess that put "fruit" notes into Vegetables. Only rows that were
    // Other before that migration (a fruit word in the note, category still Vegetables) go back to Other.
    await db.runAsync(
      "UPDATE transactions SET category = 'Other', updated_at = ?, dirty = 1 WHERE deleted = 0 AND type = 'expense' AND category = 'Vegetables' AND lower(note) LIKE '%fruit%'",
      Date.now(),
    );
    await db.execAsync('PRAGMA user_version = 18');
  }
  if (version < 19) {
    await db.withTransactionAsync(async () => {
      await db.execAsync('ALTER TABLE daily_income ADD COLUMN expense INTEGER NOT NULL DEFAULT 0');
      await db.execAsync('PRAGMA user_version = 19');
    });
  }

  if (version < 20) {
    // Version 20: forget the incremental-sync checkpoint once, so the next sync re-reads every
    // transaction. Rows saved as 'Other' before their category was known now get the server's
    // category (see upsertTransactionFromServer). Local rows are never deleted.
    await db.withTransactionAsync(async () => {
      await db.execAsync(`DELETE FROM sync_meta WHERE key = 'last_synced_at'`);
      await db.execAsync('PRAGMA user_version = 20');
    });
  }

  if (version < 21) {
    // Version 21: a generic offline cache. Screens whose data lives on the server (personal
    // transactions, dashboard) save their last good copy here so they can show it offline.
    // Each phone database belongs to one account (see localDbFileName), so the cache is per account.
    await db.withTransactionAsync(async () => {
      await db.execAsync(`CREATE TABLE IF NOT EXISTS offline_cache (
        cache_key TEXT PRIMARY KEY NOT NULL,
        payload TEXT NOT NULL,
        saved_at INTEGER NOT NULL
      )`);
      await db.execAsync('PRAGMA user_version = 21');
    });
  }
}

export const incomeDatabase = getDb;
export const incomeChanged = notifyLocalChange;

async function shopViewer(db: SQLite.SQLiteDatabase) {
  const viewer = await collectionViewer();
  if (viewer === 'local') return viewer;
  await db.runAsync(`UPDATE collection_entries SET viewer=?, fingerprint=? || ':' || fingerprint
    WHERE viewer IS NULL`, viewer, viewer);
  return viewer;
}

/** Gives every row a client id (a UUID the server keys on) and every old candidate a fingerprint. */
async function backfillSyncIds(db: SQLite.SQLiteDatabase): Promise<void> {
  const collection = await db.getAllAsync<{ id: number }>('SELECT id FROM collection_entries WHERE client_id IS NULL');
  for (const r of collection) {
    await db.runAsync('UPDATE collection_entries SET client_id = ? WHERE id = ?', Crypto.randomUUID(), r.id);
  }
  const candidates = await db.getAllAsync<{ id: number; type: string; amount: number; merchant: string; date: string; fingerprint: string | null }>(
    'SELECT id, type, amount, merchant, date, fingerprint FROM notification_candidates WHERE client_id IS NULL OR fingerprint IS NULL',
  );
  for (const r of candidates) {
    const fingerprint =
      r.fingerprint ?? (await computeCandidateFingerprint(r.type as TxType, r.amount, r.merchant, r.date));
    await db.runAsync(
      'UPDATE notification_candidates SET client_id = COALESCE(client_id, ?), fingerprint = ? WHERE id = ?',
      Crypto.randomUUID(),
      fingerprint,
      r.id,
    );
  }
}

/** Loads the picked icons into memory so every category icon on screen can read them without a query. */
async function loadPickedCategoryIcons(db: SQLite.SQLiteDatabase): Promise<void> {
  const rows = await db.getAllAsync<{ name: string; icon: string | null }>(
    'SELECT name, icon FROM categories WHERE icon IS NOT NULL AND deleted = 0',
  );
  setPickedCategoryIcons(rows);
}

/** Call when the category list changes (for example after a rename) so icons stay in step. */
export async function refreshCategoryIcons(): Promise<void> {
  await loadPickedCategoryIcons(await getDb());
}

/** One database file per account, so each account's local data stays separate on this phone. */
export function localDbFileName(owner: string | null): string {
  if (!owner) return 'expenses.db';
  return 'expenses-' + owner.replace(/[^a-z0-9]/g, (c) => '_' + c.charCodeAt(0).toString(16)) + '.db';
}

let activeOwner: string | null | undefined;

async function currentOwner(): Promise<string | null> {
  if (activeOwner === undefined) activeOwner = await readLocalDataOwner();
  return activeOwner;
}

/** Signing in as an account switches to its own database. Other accounts' databases are left untouched. */
export async function switchLocalDataOwner(owner: string): Promise<void> {
  if (owner === (await currentOwner()) && dbPromise) return;
  const previous = dbPromise;
  dbPromise = null;
  activeOwner = owner;
  await writeLocalDataOwner(owner);
  if (previous) await (await previous).closeAsync().catch(() => {});
}

async function initDb(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync(localDbFileName(await currentOwner()));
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
  await backfillSyncIds(db);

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
  await loadPickedCategoryIcons(db);
  return db;
}

// ---------- Categories ----------

export async function listCategories(type: TxType): Promise<Category[]> {
  const db = await getDb();
  return db.getAllAsync<Category>(
    'SELECT id, name, type, icon FROM categories WHERE type = ? AND deleted = 0 ORDER BY name',
    type,
  );
}

export async function addCategory(name: string, type: TxType, icon?: string | null): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR IGNORE INTO categories (name, type, uuid, updated_at, dirty, deleted, icon) VALUES (?, ?, ?, ?, 1, 0, ?)',
    name.trim(),
    type,
    Crypto.randomUUID(),
    Date.now(),
    icon ?? null,
  );
  await loadPickedCategoryIcons(db);
}

/** Saves the icon the user picked. Local only: it does not mark the category for sync. */
export async function setCategoryIcon(id: number, icon: string | null): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE categories SET icon = ? WHERE id = ?', icon, id);
  await loadPickedCategoryIcons(db);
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
  limit = -1,
): Promise<Transaction[]> {
  const db = await getDb();
  const like = `%${search.trim()}%`;
  return db.getAllAsync<Transaction>(
    `SELECT * FROM transactions
     WHERE substr(date, 1, 7) = ? AND deleted = 0 AND (note LIKE ? OR category LIKE ?)
     ORDER BY date DESC, id DESC LIMIT ?`,
    month,
    like,
    like,
    limit,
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

export async function localTransactionId(uuid:string) {
  const row=await (await getDb()).getFirstAsync<{id:number}>('SELECT id FROM transactions WHERE uuid=? AND deleted=0',uuid);
  return row?.id;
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
    notifyLocalChange();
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
  notifyLocalChange();
  return result.lastInsertRowId;
}

export async function deleteTransaction(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE transactions SET deleted = 1, dirty = 1, updated_at = ? WHERE id = ?',
    Date.now(),
    id,
  );
  notifyLocalChange();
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

/** Called from the headless notification-listener task to queue a captured payment. Stores parsed fields only. */
export async function addNotificationCandidate(c: {
  type: TxType;
  amount: number;
  merchant: string;
  date: string;
}): Promise<void> {
  const db = await getDb();
  const fingerprint = await computeCandidateFingerprint(c.type, c.amount, c.merchant, c.date);
  // Avoid queuing an exact duplicate of a still-unreviewed candidate (notification apps often re-post updates).
  const existing = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM notification_candidates WHERE fingerprint = ? AND imported = 0 AND deleted = 0',
    fingerprint,
  );
  if (existing) return;
  await db.runAsync(
    "INSERT INTO notification_candidates (type, amount, merchant, date, raw_text, imported, created_at, fingerprint, client_id, updated_at, daily_synced, deleted) VALUES (?, ?, ?, ?, '', 0, ?, ?, ?, ?, 0, 0)",
    c.type,
    c.amount,
    c.merchant,
    c.date,
    Date.now(),
    fingerprint,
    Crypto.randomUUID(),
    Date.now(),
  );
}

export async function listPendingNotificationCandidates(): Promise<NotificationCandidate[]> {
  const db = await getDb();
  return db.getAllAsync<NotificationCandidate>(
    'SELECT * FROM notification_candidates WHERE imported = 0 AND deleted = 0 ORDER BY created_at DESC',
  );
}

export async function markNotificationCandidateImported(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE notification_candidates SET imported = 1, updated_at = ?, daily_synced = 0 WHERE id = ?', Date.now(), id);
}

export async function dismissNotificationCandidate(id: number): Promise<void> {
  const db = await getDb();
  // Soft delete so the removal reaches the server and other phones.
  await db.runAsync('UPDATE notification_candidates SET deleted = 1, updated_at = ?, daily_synced = 0 WHERE id = ?', Date.now(), id);
}

export async function countPendingNotificationCandidates(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM notification_candidates WHERE imported = 0 AND deleted = 0',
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

export type SyncCategoryRow = { id: number; uuid: string; name: string; type: TxType; deleted: number; updated_at: number; icon: string | null };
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
    'SELECT id, uuid, name, type, deleted, updated_at, icon FROM categories WHERE dirty = 1',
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
  icon?: string | null;
}): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: number; updated_at: number }>(
    'SELECT id, updated_at FROM categories WHERE uuid = ?',
    c.uuid,
  );
  if (existing) {
    if (c.updatedAt <= existing.updated_at) return; // local copy is already current or newer
    await db.runAsync(
      'UPDATE categories SET name = ?, type = ?, deleted = ?, updated_at = ?, icon = ?, dirty = 0 WHERE id = ?',
      c.name,
      c.type,
      c.deleted ? 1 : 0,
      c.updatedAt,
      c.icon ?? null,
      existing.id,
    );
    return;
  }
  // A fresh install seeds default categories with no uuid. The same name and type already exists locally,
  // and UNIQUE(name, type) would reject a plain insert, which failed the whole restore. Adopt the server's
  // identity instead. Transactions store the category by name, so nothing else needs to change.
  const sameName = await db.getFirstAsync<{ id: number; updated_at: number; dirty: number }>(
    'SELECT id, updated_at, dirty FROM categories WHERE name = ? AND type = ?',
    c.name,
    c.type,
  );
  if (sameName) {
    const localNewerAndPending = sameName.dirty === 1 && sameName.updated_at > c.updatedAt;
    if (localNewerAndPending) {
      await db.runAsync('UPDATE categories SET uuid = ? WHERE id = ?', c.uuid, sameName.id);
    } else {
      await db.runAsync(
        'UPDATE categories SET uuid = ?, deleted = ?, updated_at = ?, icon = ?, dirty = 0 WHERE id = ?',
        c.uuid,
        c.deleted ? 1 : 0,
        c.updatedAt,
        c.icon ?? null,
        sameName.id,
      );
    }
    return;
  }
  await db.runAsync(
    'INSERT INTO categories (name, type, uuid, updated_at, dirty, deleted, icon) VALUES (?, ?, ?, ?, 0, ?, ?)',
    c.name,
    c.type,
    c.uuid,
    c.updatedAt,
    c.deleted ? 1 : 0,
    c.icon ?? null,
  );
}

/** Inserts or updates a locally-known transaction from a server record, keyed by its uuid. */
export async function upsertTransactionFromServer(t: {
  uuid: string;
  /** null when the server record's category is unknown here: an existing row keeps its category, a new row is Other. */
  category: string | null;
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
    if (t.updatedAt <= existing.updated_at) {
      // Same version as on-device, but the local copy can be stuck on 'Other' from an earlier pull
      // that did not know the category yet. Repair it, but never overwrite an unsynced local edit.
      if (t.category && t.category !== 'Other') {
        await db.runAsync(
          `UPDATE transactions SET category = ? WHERE id = ? AND category = 'Other' AND dirty = 0`,
          t.category,
          existing.id,
        );
      }
      return;
    }
    await db.runAsync(
      `UPDATE transactions
       SET type = ?, amount = ?, category = COALESCE(?, category), note = ?, payment = ?, date = ?, deleted = ?, updated_at = ?, dirty = 0, receiptUri = ?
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
      t.category ?? 'Other',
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

// ---------- Home / Transactions helpers ----------

/** All-time income and expense totals (non-deleted). */
export async function allTimeTotals(): Promise<{ income: number; expense: number }> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ type: TxType; total: number }>(
    'SELECT type, SUM(amount) AS total FROM transactions WHERE deleted = 0 GROUP BY type',
  );
  return {
    income: rows.find((r) => r.type === 'income')?.total ?? 0,
    expense: rows.find((r) => r.type === 'expense')?.total ?? 0,
  };
}

/** Non-deleted transactions with date between from and to (inclusive, "YYYY-MM-DD"), newest first. */
export async function listTransactionsBetween(from: string, to: string): Promise<Transaction[]> {
  const db = await getDb();
  return db.getAllAsync<Transaction>(
    `SELECT * FROM transactions WHERE deleted = 0 AND date >= ? AND date <= ? ORDER BY date DESC, id DESC`,
    from,
    to,
  );
}

/** Most recent non-deleted transactions across all months. */
export async function listRecentTransactions(limit: number): Promise<Transaction[]> {
  const db = await getDb();
  return db.getAllAsync<Transaction>(
    'SELECT * FROM transactions WHERE deleted = 0 ORDER BY date DESC, id DESC LIMIT ?',
    limit,
  );
}

/** Non-deleted transactions of one type dated within [from, to] (YYYY-MM-DD, inclusive); `from` null = no lower bound. */
export async function transactionsBetween(
  from: string | null,
  to: string,
  type: TxType,
): Promise<{ date: string; category: string; amount: number }[]> {
  const db = await getDb();
  return db.getAllAsync<{ date: string; category: string; amount: number }>(
    `SELECT date, category, amount FROM transactions
     WHERE deleted = 0 AND type = ? AND date <= ?${from === null ? '' : ' AND date >= ?'}`,
    type,
    to,
    ...(from === null ? [] : [from]),
  );
}

// ---------- Offline sync helpers ----------

/** Clears dirty only for rows that were not edited again since they were read for pushing. */
export async function clearTransactionsDirtyIfUnchanged(rows: { id: number; updated_at: number }[]): Promise<void> {
  if (rows.length === 0) return;
  const db = await getDb();
  for (const r of rows) {
    await db.runAsync('UPDATE transactions SET dirty = 0 WHERE id = ? AND updated_at = ?', r.id, r.updated_at);
  }
}

export async function clearCategoriesDirtyIfUnchanged(rows: { id: number; updated_at: number }[]): Promise<void> {
  if (rows.length === 0) return;
  const db = await getDb();
  for (const r of rows) {
    await db.runAsync('UPDATE categories SET dirty = 0 WHERE id = ? AND updated_at = ?', r.id, r.updated_at);
  }
}

/** How many local changes (transactions, categories, payee renames) have not reached the server. */
export async function countPendingChanges(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT (SELECT COUNT(*) FROM transactions WHERE dirty = 1) + (SELECT COUNT(*) FROM categories WHERE dirty = 1) + (SELECT COUNT(*) FROM payee_names WHERE dirty = 1) AS c',
  );
  return row?.c ?? 0;
}

// ---------- Payee names ----------

/** normalized raw name -> display name */
export async function getPayeeNames(): Promise<Record<string, string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ raw_key: string; display_name: string }>(
    'SELECT raw_key, display_name FROM payee_names',
  );
  const out: Record<string, string> = {};
  for (const r of rows) out[r.raw_key] = r.display_name;
  return out;
}

/** Saves a rename (empty display name removes the rename by setting it back to the raw name). */
export async function renamePayee(raw: string, displayName: string): Promise<void> {
  const key = normalizePayeeKey(raw);
  if (!key) return;
  const display = displayName.trim() || raw.trim();
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO payee_names (raw_key, raw_name, display_name, updated_at, dirty) VALUES (?, ?, ?, ?, 1) ON CONFLICT(raw_key) DO UPDATE SET display_name = excluded.display_name, updated_at = excluded.updated_at, dirty = 1',
    key,
    raw.trim(),
    display,
    Date.now(),
  );
  notifyLocalChange();
}

export type DirtyPayee = { raw_key: string; raw_name: string; display_name: string; updated_at: number };

export async function getDirtyPayees(): Promise<DirtyPayee[]> {
  const db = await getDb();
  return db.getAllAsync<DirtyPayee>('SELECT raw_key, raw_name, display_name, updated_at FROM payee_names WHERE dirty = 1');
}

export async function clearPayeeDirtyIfUnchanged(rawKey: string, updatedAt: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE payee_names SET dirty = 0 WHERE raw_key = ? AND updated_at = ?', rawKey, updatedAt);
}

/** Applies a server payee name when it is newer than the local one. */
export async function upsertPayeeFromServer(p: { raw: string; displayName: string; updatedAt: number }): Promise<void> {
  const key = normalizePayeeKey(p.raw);
  if (!key) return;
  const db = await getDb();
  const existing = await db.getFirstAsync<{ updated_at: number }>('SELECT updated_at FROM payee_names WHERE raw_key = ?', key);
  if (existing && p.updatedAt <= existing.updated_at) return;
  await db.runAsync(
    'INSERT INTO payee_names (raw_key, raw_name, display_name, updated_at, dirty) VALUES (?, ?, ?, ?, 0) ON CONFLICT(raw_key) DO UPDATE SET display_name = excluded.display_name, updated_at = excluded.updated_at, dirty = 0',
    key,
    p.raw.trim(),
    p.displayName,
    p.updatedAt,
  );
}

// ---------- Duplicate merge ----------

export type DuplicateRef = { id: number; uuid: string };

/** Non-deleted transactions with the same type, amount, date and normalized note, oldest first. [] if none. */
export async function findDuplicateGroup(transactionId: number): Promise<DuplicateRef[]> {
  const db = await getDb();
  const tx = await db.getFirstAsync<{ type: string; amount: number; date: string; note: string }>(
    'SELECT type, amount, date, note FROM transactions WHERE id = ? AND deleted = 0',
    transactionId,
  );
  if (!tx) return [];
  const rows = await db.getAllAsync<DuplicateRef>(
    'SELECT id, uuid FROM transactions WHERE deleted = 0 AND type = ? AND amount = ? AND date = ? AND lower(trim(note)) = ? ORDER BY id ASC',
    tx.type,
    tx.amount,
    tx.date,
    tx.note.trim().toLowerCase(),
  );
  return rows.length > 1 ? rows : [];
}

/** Soft-deletes the given transactions (dirty, so normal sync pushes the deletes). */
export async function softDeleteTransactions(ids: number[]): Promise<void> {
  if (ids.length === 0) return;
  const db = await getDb();
  const now = Date.now();
  for (const id of ids) {
    await db.runAsync('UPDATE transactions SET deleted = 1, dirty = 1, updated_at = ? WHERE id = ?', now, id);
  }
  notifyLocalChange();
}

// ---------- Category edit / usage (additive helpers) ----------

/** How many non-deleted entries currently use the category name of the given type. */
export async function countTransactionsInCategory(name: string, type: TxType): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM transactions WHERE category = ? AND type = ? AND deleted = 0',
    name,
    type,
  );
  return row?.c ?? 0;
}

export type RenameCategoryResult = { ok: true } | { ok: false; message: string };

/**
 * Renames a category and every entry that uses it, in one local transaction. The category and the
 * affected entries are marked dirty so the normal sync pushes the change.
 */
export async function renameCategory(id: number, newName: string): Promise<RenameCategoryResult> {
  const name = newName.trim();
  if (!name) return { ok: false, message: 'Please enter a category name.' };
  const db = await getDb();
  const current = await db.getFirstAsync<{ name: string; type: TxType }>(
    'SELECT name, type FROM categories WHERE id = ? AND deleted = 0',
    id,
  );
  if (!current) return { ok: false, message: 'That category no longer exists.' };
  if (current.name === name) return { ok: true };

  // The UNIQUE (name, type) index also covers soft-deleted rows, so check every row.
  const clash = await db.getFirstAsync<{ id: number }>(
    'SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND type = ? AND id <> ?',
    name,
    current.type,
    id,
  );
  if (clash) return { ok: false, message: 'A category with that name already exists.' };

  const now = Date.now();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE categories SET name = ?, dirty = 1, updated_at = ? WHERE id = ?', name, now, id);
    await db.runAsync(
      'UPDATE transactions SET category = ?, dirty = 1, updated_at = ? WHERE category = ? AND type = ?',
      name,
      now,
      current.name,
      current.type,
    );
  });
  notifyLocalChange();
  return { ok: true };
}

// ---------- Daily collection (separate from personal money) ----------

export type CollectionEntry = {
  id: number;
  fingerprint: string;
  source: string;
  note?: string;
  eventType: string;
  payerName: string;
  amount: number;
  occurredAt: number;
  /** 0 = waiting to sync, 1 = sent to the ledger, 2 = rejected by the server. */
  synced?: number;
  /** The server ledger's id once the entry is saved there. Null for entries saved before this was recorded. */
  serverId?: string | null;
};

/** Stores one collection entry once: a repeated fingerprint is ignored. Returns true if it was new. */
export async function insertCollectionEntry(e: {
  fingerprint?: string;
  source: string;
  note?: string;
  eventType: string;
  payerName: string;
  amount: number;
  occurredAt: number;
  clientId?: string;
  idempotencyKey?: string | null;
}): Promise<boolean> {
  const db = await getDb();
  const viewer = await shopViewer(db);
  const client = e.clientId ?? Crypto.randomUUID();
  // The original SQLite schema requires a non-null unique key for every row.
  const key = e.source === 'paytm_business' ? e.fingerprint : 'manual:' + client;
  if (!key) throw new Error('Missing Paytm identity');
  const paise = Math.round(e.amount * 100);
  const now = Date.now();
  const res = await db.runAsync(
    `INSERT OR IGNORE INTO collection_entries (fingerprint, source, event_type, payer_name, amount, occurred_at,
      created_at, synced, idempotency_key, client_id, updated_at, daily_synced, note, amount_paise, viewer, added_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 0, ?, ?, ?, ?)`,
    viewer + ':' + key, e.source, e.eventType, e.payerName, paise / 100, e.occurredAt, now,
    e.idempotencyKey ?? key, client, now, e.note ?? '', paise, viewer, viewer === 'local' ? null : viewer,
  );
  notifyLocalChange();
  return res.changes > 0;
}

/** Entries with fromMs <= occurredAt < toMs, newest first. */
export async function listCollectionBetween(fromMs: number, toMs: number): Promise<CollectionEntry[]> {
  const db = await getDb();
  return db.getAllAsync<CollectionEntry>(
    'SELECT id, fingerprint, source, note, added_by AS addedBy, event_type AS eventType, payer_name AS payerName, amount, occurred_at AS occurredAt, daily_synced AS synced, server_id AS serverId FROM collection_entries WHERE occurred_at >= ? AND occurred_at < ? AND reversed = 0 AND viewer=? ORDER BY occurred_at DESC, id DESC',
    fromMs,
    toMs,
    await shopViewer(db),
  );
}

export type PendingCollectionRow = {
  id: number;
  idempotencyKey: string;
  source: string;
  eventType: string;
  payerName: string;
  amount: number;
  occurredAt: number;
};

/** Collection entries still waiting to reach the ledger, oldest first. */
export async function listPendingCollection(limit: number): Promise<PendingCollectionRow[]> {
  const db = await getDb();
  return db.getAllAsync<PendingCollectionRow>(
    'SELECT id, COALESCE(idempotency_key, fingerprint) AS idempotencyKey, source, event_type AS eventType, payer_name AS payerName, amount, occurred_at AS occurredAt FROM collection_entries WHERE synced = 0 AND reversed = 0 AND viewer=? ORDER BY occurred_at ASC, id ASC LIMIT ?',
    await shopViewer(db),
    limit,
  );
}

export async function markCollectionSynced(id: number, serverId?: string | null): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE collection_entries SET synced = 1, sync_error = NULL, server_id = COALESCE(?, server_id) WHERE id = ?',
    serverId ?? null,
    id,
  );
}

export async function getCollectionEntry(id: number): Promise<CollectionEntry | null> {
  const db = await getDb();
  return db.getFirstAsync<CollectionEntry>(
    'SELECT id, fingerprint, source, note, added_by AS addedBy, event_type AS eventType, payer_name AS payerName, amount, occurred_at AS occurredAt, synced, server_id AS serverId FROM collection_entries WHERE id = ? AND reversed = 0 AND viewer=?',
    id, await shopViewer(db),
  );
}

/** Hides an entry from the list, the totals and the sync queue. The server keeps its own record. */
export async function markCollectionReversed(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE collection_entries SET reversed = 1, updated_at = MAX(updated_at+1,?), deleted_at=?, daily_synced = 0 WHERE id = ? AND viewer=?', Date.now(), Date.now(), id, await shopViewer(db));
  notifyLocalChange();
}

/** Changes an entry that has not reached the ledger yet. It stays waiting to sync with the new values. */
export async function updatePendingCollectionEntry(id: number, payerName: string, amount: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE collection_entries SET payer_name = ?, amount = ?, updated_at = ?, daily_synced = 0 WHERE id = ? AND synced = 0',
    payerName,
    amount,
    Date.now(),
    id,
  );
}

/** Stores a row the server already has (for example the corrected version of an entry). */
export async function addSyncedCollectionEntry(e: {
  fingerprint: string;
  source: string;
  note?: string;
  eventType: string;
  payerName: string;
  amount: number;
  occurredAt: number;
  serverId: string;
}): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR IGNORE INTO collection_entries (fingerprint, source, event_type, payer_name, amount, occurred_at, created_at, synced, idempotency_key, server_id, client_id, updated_at, daily_synced) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 0)',
    e.fingerprint,
    e.source,
    e.eventType,
    e.payerName,
    e.amount,
    e.occurredAt,
    Date.now(),
    e.fingerprint,
    e.serverId,
    Crypto.randomUUID(),
    Date.now(),
  );
}

export async function markCollectionRejected(id: number, message: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE collection_entries SET synced = 2, sync_error = ?, attempts = attempts + 1 WHERE id = ?', message.slice(0, 200), id);
}

export async function bumpCollectionAttempt(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE collection_entries SET attempts = attempts + 1 WHERE id = ?', id);
}

export async function countCollectionOutbox(): Promise<{ pending: number; rejected: number }> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ pending: number | null; rejected: number | null }>(
    'SELECT SUM(CASE WHEN synced = 0 THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN synced = 2 THEN 1 ELSE 0 END) AS rejected FROM collection_entries WHERE viewer=? AND reversed=0', await shopViewer(db),
  );
  return { pending: row?.pending ?? 0, rejected: row?.rejected ?? 0 };
}

/** Deletes every row of every app table in one transaction (never drops tables). Used after account deletion. */
export async function wipeAllLocalData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const table of [
      'transactions',
      'categories',
      'payee_names',
      'collection_entries',
      'collection_sources',
      'search_messages',
      'search_authors',
      'daily_income',
      'income_sources',
      'income_outbox',
      'sync_meta',
      'imported_sms',
      'notification_candidates',
    ]) {
      await db.runAsync(`DELETE FROM ${table}`);
    }
    // A fresh install starts with the default categories, so the next account can add entries right away.
    for (const [name, type] of DEFAULT_CATEGORIES) {
      await db.runAsync(
        'INSERT OR IGNORE INTO categories (name, type, uuid, updated_at, dirty, deleted) VALUES (?, ?, ?, ?, 1, 0)',
        name,
        type,
        Crypto.randomUUID(),
        Date.now(),
      );
    }
  });
  await loadPickedCategoryIcons(db);
}

export async function getSyncMeta(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM sync_meta WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setSyncMeta(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('INSERT OR REPLACE INTO sync_meta (key, value) VALUES (?, ?)', key, value);
}

/** Counts a server skip for this row and returns the new total. */
export async function markTransactionSkipped(id: number): Promise<number> {
  const db = await getDb();
  await db.runAsync('UPDATE transactions SET push_attempts = push_attempts + 1 WHERE id = ?', id);
  const row = await db.getFirstAsync<{ n: number }>('SELECT push_attempts AS n FROM transactions WHERE id = ?', id);
  return row?.n ?? 0;
}

/** One-time: every local row becomes unsent so the server receives everything the phone already has. */
export async function markAllForInitialUpload(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('UPDATE transactions SET dirty = 1');
    await db.runAsync('UPDATE categories SET dirty = 1');
  });
}

export async function countLocalTransactions(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM transactions WHERE deleted = 0');
  return row?.c ?? 0;
}

// ---------- Cloud sync for Daily collection and captured payments ----------

export type DailyOutboxRow = {
  added_by: string | null;
  amount_paise: number;
  id: number;
  client_id: string;
  fingerprint: string;
  source: string;
  note?: string;
  event_type: string;
  payer_name: string;
  amount: number;
  occurred_at: number;
  reversed: number;
  updated_at: number;
};

/** Daily collection rows the server does not have yet (or has an older copy of). */
export async function listDailyOutbox(limit: number): Promise<DailyOutboxRow[]> {
  const db = await getDb();
  return db.getAllAsync<DailyOutboxRow>(
    'SELECT id, client_id, fingerprint, source, note, added_by, amount_paise, event_type, payer_name, amount, occurred_at, reversed, updated_at FROM collection_entries WHERE daily_synced = 0 AND client_id IS NOT NULL AND viewer=? ORDER BY updated_at ASC, id ASC LIMIT ?',
    await shopViewer(db),
    limit,
  );
}

/** Marks a row uploaded, but only if it did not change while the upload was in flight. */
export async function markDailyUploaded(id: number, updatedAt: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE collection_entries SET daily_synced = 1 WHERE id = ? AND updated_at = ?', id, updatedAt);
}

export type CaptureOutboxRow = {
  id: number;
  client_id: string;
  fingerprint: string;
  type: string;
  amount: number;
  merchant: string;
  date: string;
  imported: number;
  deleted: number;
  updated_at: number;
};

export async function listCaptureOutbox(limit: number): Promise<CaptureOutboxRow[]> {
  const db = await getDb();
  return db.getAllAsync<CaptureOutboxRow>(
    'SELECT id, client_id, fingerprint, type, amount, merchant, date, imported, deleted, updated_at FROM notification_candidates WHERE daily_synced = 0 AND client_id IS NOT NULL ORDER BY updated_at ASC, id ASC LIMIT ?',
    limit,
  );
}

export async function markCaptureUploaded(id: number, updatedAt: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'UPDATE notification_candidates SET daily_synced = 1 WHERE id = ? AND updated_at = ?',
    id,
    updatedAt,
  );
}

/**
 * Applies one Daily collection row from the server. Latest updatedAt wins. Rows that came from the
 * server are marked synced so they are not uploaded again. The shop table is separate from personal
 * money and no personal total reads it.
 */
export async function applyDailyFromServer(r: {
  addedBy?: string;
  clientId: string;
  fingerprint: string;
  source: string;
  note?: string;
  eventType: string;
  payerName: string;
  amount: number;
  occurredAt: number;
  updatedAt: number;
  deleted: boolean;
}): Promise<void> {
  const db = await getDb();
  const viewer = await shopViewer(db);
  const key = viewer + ':' + r.fingerprint;
  const paise = Math.round(r.amount * 100);
  const existing = await db.getFirstAsync<{id:number; updated_at:number}>(
    'SELECT id,updated_at FROM collection_entries WHERE viewer=? AND (client_id=? OR fingerprint=?)',
    viewer, r.clientId, key);
  if (existing && r.updatedAt < existing.updated_at && !r.deleted) return;
  const values = [r.source, r.eventType, r.payerName, r.amount, paise, r.occurredAt, r.updatedAt,
    r.deleted ? 1 : 0, r.deleted ? r.updatedAt : null, r.note ?? '', r.addedBy ?? viewer, r.clientId];
  if (existing) {
    await db.runAsync(`UPDATE collection_entries SET source=?,event_type=?,payer_name=?,amount=?,amount_paise=?,
      occurred_at=?,updated_at=?,reversed=?,deleted_at=?,note=?,added_by=?,client_id=?,daily_synced=1
      WHERE id=? AND (updated_at<=? OR ?=1)`, ...values, existing.id, r.updatedAt, Number(r.deleted));
  } else {
    await db.runAsync(`INSERT OR IGNORE INTO collection_entries(source,event_type,payer_name,amount,amount_paise,
      occurred_at,updated_at,reversed,deleted_at,note,added_by,client_id,viewer,fingerprint,created_at,synced,daily_synced)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,1)`, ...values, viewer, key, Date.now());
  }
}

export async function editIncome(id:number, source:string, payer:string, note:string, paise:number, time:number) {
  const db = await getDb();
  await db.runAsync(`UPDATE collection_entries SET source=?,payer_name=?,note=?,amount_paise=?,amount=?,occurred_at=?,
    event_type=?,updated_at=MAX(updated_at+1,?),daily_synced=0 WHERE id=? AND viewer=? AND reversed=0 AND source!='paytm_business'`,
    source,payer,note,paise,paise/100,time,source==='CASH'?'CASH_SALE':'UPI_SALE',Date.now(),id,await shopViewer(db));
  notifyLocalChange();
}

/** Applies one captured payment from the server. Same rule as applyDailyFromServer. */
export async function applyCaptureFromServer(r: {
  clientId: string;
  fingerprint: string;
  type: TxType;
  amount: number;
  merchant: string;
  date: string;
  imported: boolean;
  updatedAt: number;
  deleted: boolean;
}): Promise<void> {
  const db = await getDb();
  const existing = await db.getFirstAsync<{ id: number; updated_at: number }>(
    'SELECT id, updated_at FROM notification_candidates WHERE fingerprint = ?',
    r.fingerprint,
  );
  if (existing) {
    if (r.updatedAt <= existing.updated_at) return;
    await db.runAsync(
      'UPDATE notification_candidates SET client_id = ?, imported = ?, deleted = ?, updated_at = ?, daily_synced = 1 WHERE id = ?',
      r.clientId,
      r.imported ? 1 : 0,
      r.deleted ? 1 : 0,
      r.updatedAt,
      existing.id,
    );
    return;
  }
  if (r.deleted) return;
  await db.runAsync(
    "INSERT INTO notification_candidates (type, amount, merchant, date, raw_text, imported, created_at, fingerprint, client_id, updated_at, daily_synced, deleted) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, 1, 0)",
    r.type,
    r.amount,
    r.merchant,
    r.date,
    r.imported ? 1 : 0,
    Date.now(),
    r.fingerprint,
    r.clientId,
    r.updatedAt,
  );
}

/** Number of Daily collection and captured payment rows not yet on the server. */
export async function countDailyPending():Promise<number> {
  const db = await getDb();
  const viewer = await shopViewer(db);
  const row = await db.getFirstAsync<{c:number}>(`SELECT
    (SELECT COUNT(*) FROM collection_entries WHERE viewer=? AND daily_synced=0) +
    (SELECT COUNT(*) FROM collection_sources WHERE viewer=? AND pending=1) AS c`,viewer,viewer);
  return row?.c ?? 0;
}

export async function countCloudPending(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ c: number }>(
    'SELECT (SELECT COUNT(*) FROM collection_entries WHERE daily_synced = 0 AND viewer=?) + (SELECT COUNT(*) FROM collection_sources WHERE pending=1 AND viewer=?) + (SELECT COUNT(*) FROM notification_candidates WHERE daily_synced = 0) AS c', await shopViewer(db), await collectionViewer(),
  );
  return row?.c ?? 0;
}

/** Personal totals to compare with the server (transactions and categories only). */
export async function localPersonalTotals(): Promise<{
  transactions: { count: number; sum: number };
  categories: { count: number };
}> {
  const db = await getDb();
  const tx = await db.getFirstAsync<{ c: number; s: number }>(
    'SELECT COUNT(*) AS c, COALESCE(SUM(amount), 0) AS s FROM transactions WHERE deleted = 0',
  );
  const cat = await db.getFirstAsync<{ c: number }>('SELECT COUNT(*) AS c FROM categories WHERE deleted = 0');
  return {
    transactions: { count: tx?.c ?? 0, sum: tx?.s ?? 0 },
    categories: { count: cat?.c ?? 0 },
  };
}

/** Collection totals to compare with the server (Daily collection and captured payments). */
export async function localCollectionTotals(): Promise<{
  dailyCollection: { count: number; sum: number };
  capturedPayments: { count: number };
}> {
  const db = await getDb();
  const daily = await db.getFirstAsync<{ c: number; s: number }>(
    'SELECT COUNT(*) AS c, COALESCE(SUM(amount), 0) AS s FROM collection_entries WHERE reversed = 0 AND viewer=?', await shopViewer(db),
  );
  const cap = await db.getFirstAsync<{ c: number }>(
    'SELECT COUNT(*) AS c FROM notification_candidates WHERE deleted = 0',
  );
  return {
    dailyCollection: { count: daily?.c ?? 0, sum: daily?.s ?? 0 },
    capturedPayments: { count: cap?.c ?? 0 },
  };
}

export type ShopSource = {clientId:string; name:string; icon:string; color:string; updatedAt:number; deleted:number};

export async function shopSources(pending=false) {
  const db = await getDb();
  return db.getAllAsync<ShopSource>(`SELECT clientId,name,icon,color,updatedAt,deleted FROM collection_sources
    WHERE viewer=? AND ${pending?'pending=1':'deleted=0'} ORDER BY updatedAt ${pending?'LIMIT 500':''}`, await collectionViewer());
}

export async function saveShopSource(s:ShopSource, remote=false) {
  const db = await getDb();
  await db.runAsync(`INSERT INTO collection_sources(viewer,clientId,name,icon,color,updatedAt,deleted,pending)
    VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(viewer,clientId) DO UPDATE SET name=excluded.name,icon=excluded.icon,
    color=excluded.color,updatedAt=excluded.updatedAt,deleted=excluded.deleted,pending=excluded.pending
    WHERE excluded.updatedAt>=collection_sources.updatedAt`,await collectionViewer(),s.clientId,s.name,s.icon,s.color,
    s.updatedAt,s.deleted,remote?0:1);
  if (!remote) notifyLocalChange();
}

export async function indexMessages(rows:{smsId:string;sender?:string;merchant:string;amount:number;date:string}[]){
  const db=await getDb();
  const viewer=await collectionViewer();
  await db.withTransactionAsync(async()=>{
    for(const r of rows) await db.runAsync('INSERT OR REPLACE INTO search_messages VALUES(?,?,?,?,?,?)',
      viewer,r.smsId,r.sender??'',r.merchant,r.amount,r.date);
  });
}

export async function searchLocal(scope:string):Promise<import('./search').Hit[]>{
  const db=await getDb();
  const viewer=await collectionViewer();
  switch(scope){
    case 'Transactions': return db.getAllAsync(`SELECT 'Transactions' scope,t.uuid id,t.id localId,
      t.category title,trim(coalesce(t.note,'')||' '||coalesce(p.display_name,'')||' '||t.type) detail,t.amount,t.date
      FROM transactions t LEFT JOIN payee_names p ON lower(t.note)=lower(p.raw_name)
      WHERE t.deleted=0 ORDER BY t.date DESC,t.id DESC`);
    case 'Categories':return db.getAllAsync("SELECT 'Categories' scope,uuid id,name title,type detail FROM categories WHERE deleted=0 ORDER BY name");
    case 'Payees':return db.getAllAsync("SELECT 'Payees' scope,raw_key id,display_name title,raw_name detail FROM payee_names ORDER BY display_name");
    case 'Messages':return db.getAllAsync(`SELECT 'Messages' scope,client_id id,merchant title,'' detail,amount,date FROM notification_candidates WHERE deleted=0
      UNION ALL SELECT 'Messages',sms_id,merchant,sender,amount,date FROM search_messages WHERE viewer=? ORDER BY date DESC`,viewer);
    case 'Shop':return searchShop();
    default:return [];
  }
}

export async function searchShop():Promise<import('./search').Hit[]>{
  const db=await getDb();
  const viewer=await shopViewer(db);
  return db.getAllAsync(`SELECT 'Shop' scope,e.client_id id,e.id localId,
      coalesce(s.name,case e.source when 'paytm_business' then 'Paytm' when 'manual' then 'Cash' else replace(e.source,'_',' ') end) title,
      trim(e.payer_name||' '||coalesce(e.note,'')||' '||coalesce(b.name,'')||' '||coalesce(e.added_by,'')) detail,
      e.amount_paise/100.0 amount,date(e.occurred_at/1000,'unixepoch','+330 minutes') date
      FROM collection_entries e LEFT JOIN collection_sources s ON s.viewer=e.viewer AND e.source=s.clientId
      LEFT JOIN search_authors b ON b.viewer=e.viewer AND b.author=e.added_by
      WHERE e.viewer=? AND e.reversed=0 ORDER BY e.occurred_at DESC`,viewer);
}

export async function indexAuthors(viewer:string,authors:Record<string,string>){
  const db=await getDb();
  for(const [id,name] of Object.entries(authors)){
    await db.runAsync('INSERT OR REPLACE INTO search_authors VALUES(?,?,?)',viewer,id,name);
  }
}
