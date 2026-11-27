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

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) dbPromise = initDb();
  return dbPromise;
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
  `);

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
    'SELECT id, name, type FROM categories WHERE type = ? ORDER BY name',
    type,
  );
}

export async function addCategory(name: string, type: TxType): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT OR IGNORE INTO categories (name, type) VALUES (?, ?)',
    name.trim(),
    type,
  );
}

export async function deleteCategory(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM categories WHERE id = ?', id);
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
     WHERE substr(date, 1, 7) = ? AND (note LIKE ? OR category LIKE ?)
     ORDER BY date DESC, id DESC`,
    month,
    like,
    like,
  );
}

export async function getTransaction(id: number): Promise<Transaction | null> {
  const db = await getDb();
  return db.getFirstAsync<Transaction>(
    'SELECT * FROM transactions WHERE id = ?',
    id,
  );
}

export async function saveTransaction(input: TransactionInput): Promise<void> {
  const db = await getDb();
  if (input.id) {
    await db.runAsync(
      `UPDATE transactions
       SET type = ?, amount = ?, category = ?, note = ?, payment = ?, date = ?
       WHERE id = ?`,
      input.type,
      input.amount,
      input.category,
      input.note,
      input.payment,
      input.date,
      input.id,
    );
  } else {
    await db.runAsync(
      `INSERT INTO transactions (type, amount, category, note, payment, date)
       VALUES (?, ?, ?, ?, ?, ?)`,
      input.type,
      input.amount,
      input.category,
      input.note,
      input.payment,
      input.date,
    );
  }
}

export async function deleteTransaction(id: number): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM transactions WHERE id = ?', id);
}

export type MonthTotals = { month: string; income: number; expense: number };

/** Income and expense totals for each of the given months ("YYYY-MM"), in order */
export async function monthlyTrend(months: string[]): Promise<MonthTotals[]> {
  const db = await getDb();
  const result: MonthTotals[] = [];
  for (const m of months) {
    const rows = await db.getAllAsync<{ type: TxType; total: number }>(
      `SELECT type, SUM(amount) AS total FROM transactions
       WHERE substr(date, 1, 7) = ? GROUP BY type`,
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
     WHERE substr(date, 1, 7) = ? GROUP BY type`,
    month,
  );
  const byCategory = await db.getAllAsync<{ category: string; total: number }>(
    `SELECT category, SUM(amount) AS total FROM transactions
     WHERE substr(date, 1, 7) = ? AND type = 'expense'
     GROUP BY category ORDER BY total DESC LIMIT 5`,
    month,
  );
  const income = totals.find((t) => t.type === 'income')?.total ?? 0;
  const expense = totals.find((t) => t.type === 'expense')?.total ?? 0;
  return { income, expense, byCategory };
}
