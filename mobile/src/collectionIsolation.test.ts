import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Daily collection money must never reach personal totals. It lives in its own table, and no
// personal query may read it (balance, income/expense totals, dashboard, insights, budgets, AI).
const dbSource = readFileSync(join(process.cwd(), 'src', 'db.ts'), 'utf8');

function functionBlocks(src: string): { name: string; body: string }[] {
  const out: { name: string; body: string }[] = [];
  const re = /export async function (\w+)\s*\(/g;
  let m: RegExpExecArray | null;
  const starts: { name: string; index: number }[] = [];
  while ((m = re.exec(src))) starts.push({ name: m[1], index: m.index });
  starts.forEach((s, i) => out.push({ name: s.name, body: src.slice(s.index, starts[i + 1]?.index ?? src.length) }));
  return out;
}

const blocks = functionBlocks(dbSource);

test('no function that reads personal transactions also reads collection_entries', () => {
  const offenders = blocks
    .filter((b) => /FROM\s+transactions|UPDATE\s+transactions|INTO\s+transactions/i.test(b.body) && /collection_entries/.test(b.body))
    .map((b) => b.name);
  assert.deepEqual(offenders, []);
});

test('collection_entries is only touched by the collection helpers', () => {
  const users = blocks.filter((b) => /collection_entries/.test(b.body)).map((b) => b.name).sort();
  // wipeAllLocalData only deletes rows (account deletion); it never reads the collection.
  assert.deepEqual(users, [
    'addSyncedCollectionEntry',
    'applyDailyFromServer',
    'bumpCollectionAttempt',
    'countCloudPending',
    'countCollectionOutbox',
    'countDailyPending',
    'editIncome',
    'getCollectionEntry',
    'insertCollectionEntry',
    'listCollectionBetween',
    'listDailyOutbox',
    'listPendingCollection',
    'localCollectionTotals',
    'markCollectionRejected',
    'markCollectionReversed',
    'markCollectionSynced',
    'markDailyUploaded',
    'searchShop',
    'updatePendingCollectionEntry',
    'wipeAllLocalData',
  ]);
});

test('the personal balance and total helpers exist and do not mention the collection', () => {
  for (const name of ['allTimeTotals', 'monthSummary', 'monthlyTrend']) {
    const b = blocks.find((x) => x.name === name);
    assert.ok(b, `${name} should exist`);
    assert.doesNotMatch(b.body, /collection/i);
  }
});

test('duplicate protection is enforced by the database: unique fingerprint and INSERT OR IGNORE', () => {
  assert.match(dbSource, /fingerprint TEXT NOT NULL UNIQUE/);
  assert.match(dbSource, /INSERT OR IGNORE INTO collection_entries/);
});

test('the migration only creates and indexes (never drops)', () => {
  const start = dbSource.indexOf('if (version < 5)');
  const block = dbSource.slice(start, dbSource.indexOf('async function initDb'));
  assert.match(block, /CREATE TABLE IF NOT EXISTS collection_entries/);
  assert.doesNotMatch(block, /DROP\s/i);
});

for (const path of ['app/(tabs)/home.tsx','app/(tabs)/dashboard.tsx','api/insights.ts',
  'app/transactions.tsx','app/budget-planner.tsx','api/budgets.ts','api/ai.ts']) {
  test(path+' has no shop data dependency',()=>{
    const source=readFileSync(join(process.cwd(),'src',path),'utf8');
    assert.doesNotMatch(source,/collection_entries|daily-collection|listCollection|collectionStats|CollectionCard|shopSources|incomeStore|daily_income|daily-income|incomeRows/i);
  });
}
