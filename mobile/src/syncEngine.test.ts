import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUSH_BATCH_SIZE, PartialPushError, runSync, type PendingRow, type PullPage, type SyncEngineDeps } from './syncEngine';

type Row = PendingRow & { dirty: boolean; deleted: boolean; note: string };

function makeWorld(rows: Row[]) {
  const world = {
    rows,
    online: true,
    lastSynced: null as string | null,
    pushedBatches: [] as Row[][],
    pages: [] as PullPage<string, string>[],
    pullCalls: [] as { since: string; cursor: string | null }[],
    applied: [] as PullPage<string, string>[],
    onPush: null as null | ((batch: Row[]) => void),
    failPullAtPage: -1,
  };
  const deps: SyncEngineDeps<Row, Row, string, string> = {
    readDirtyCategories: async () => [],
    readDirtyTransactions: async () => world.rows.filter((r) => r.dirty).map((r) => ({ ...r })),
    pushCategories: async () => {},
    pushTransactions: async (batch) => {
      if (!world.online) throw new Error('Could not reach the server');
      world.onPush?.(batch);
      world.pushedBatches.push(batch);
    },
    clearCategoriesIfUnchanged: async () => {},
    clearTransactionsIfUnchanged: async (snap) => {
      for (const s of snap) {
        const row = world.rows.find((r) => r.id === s.id);
        if (row && row.updated_at === s.updated_at) row.dirty = false;
      }
    },
    pullPage: async (since, cursor) => {
      world.pullCalls.push({ since, cursor });
      const idx = world.pullCalls.length - 1;
      if (!world.online || idx === world.failPullAtPage) throw new Error('Could not reach the server');
      return world.pages[idx] ?? { categories: [], transactions: [], serverTime: 'T0', nextCursor: null };
    },
    applyPage: async (p) => {
      world.applied.push(p);
    },
    getLastSyncedAt: async () => world.lastSynced,
    setLastSyncedAt: async (iso) => {
      world.lastSynced = iso;
    },
  };
  return { world, deps };
}

const visible = (rows: Row[]) => rows.filter((r) => !r.deleted);

test('an edit made offline is pushed after reconnecting', async () => {
  const { world, deps } = makeWorld([{ id: 1, updated_at: 100, dirty: true, deleted: false, note: 'edited offline' }]);
  world.online = false;
  await assert.rejects(runSync(deps));
  assert.equal(world.rows[0].dirty, true, 'still waiting while offline');

  world.online = true;
  const result = await runSync(deps);
  assert.equal(result.pushed, 1);
  assert.equal(world.pushedBatches[0][0].note, 'edited offline');
  assert.equal(world.rows[0].dirty, false);
});

test('a delete made offline is pushed and the row stays hidden', async () => {
  const { world, deps } = makeWorld([{ id: 7, updated_at: 200, dirty: true, deleted: true, note: 'gone' }]);
  assert.equal(visible(world.rows).length, 0, 'hidden immediately, before any sync');

  world.online = false;
  await assert.rejects(runSync(deps));
  assert.equal(visible(world.rows).length, 0, 'still hidden while offline');

  world.online = true;
  await runSync(deps);
  assert.equal(world.pushedBatches[0][0].deleted, true, 'delete reached the server');
  assert.equal(world.rows[0].dirty, false);
  assert.equal(world.rows[0].deleted, true, 'row is kept (soft delete), never removed');
});

test('a failed sync keeps its outbox entries and never advances last-synced', async () => {
  const { world, deps } = makeWorld([
    { id: 1, updated_at: 1, dirty: true, deleted: false, note: 'a' },
    { id: 2, updated_at: 2, dirty: true, deleted: false, note: 'b' },
  ]);
  world.online = false;
  await assert.rejects(runSync(deps));
  assert.deepEqual(world.rows.map((r) => r.dirty), [true, true]);
  assert.equal(world.lastSynced, null);
});

test('a row edited while its push is in flight stays dirty', async () => {
  const { world, deps } = makeWorld([{ id: 1, updated_at: 100, dirty: true, deleted: false, note: 'v1' }]);
  world.onPush = () => {
    world.rows[0].note = 'v2';
    world.rows[0].updated_at = 150; // user edits again mid-push
    world.rows[0].dirty = true;
  };
  await runSync(deps);
  assert.equal(world.rows[0].dirty, true, 'the newer edit still needs pushing');
});

test('pushes in batches of 50 and confirms each batch', async () => {
  const rows: Row[] = Array.from({ length: 120 }, (_, i) => ({ id: i + 1, updated_at: 1, dirty: true, deleted: false, note: '' }));
  const { world, deps } = makeWorld(rows);
  await runSync(deps);
  assert.deepEqual(world.pushedBatches.map((b) => b.length), [PUSH_BATCH_SIZE, PUSH_BATCH_SIZE, 20]);
  assert.equal(world.rows.every((r) => !r.dirty), true);
});

test('one rejected row does not block the others: they are pushed, the bad row stays pending, and the pull still runs', async () => {
  const rows: Row[] = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, updated_at: 1, dirty: true, deleted: false, note: '' }));
  const { world, deps } = makeWorld(rows);
  const original = deps.pushTransactions;
  deps.pushTransactions = async (b) => {
    if (b.some((r) => r.id === 55)) throw new Error('server rejected row 55');
    await original(b);
  };
  await assert.rejects(runSync(deps), (e) => e instanceof PartialPushError && e.failedRows === 1);
  assert.deepEqual(world.rows.filter((r) => r.dirty).map((r) => r.id), [55]);
  assert.equal(world.pullCalls.length, 1, 'other devices\' changes are still pulled');
});

test('a fatal error (offline or login rejected) stops at once instead of splitting batches', async () => {
  const rows: Row[] = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, updated_at: 1, dirty: true, deleted: false, note: '' }));
  const { world, deps } = makeWorld(rows);
  let calls = 0;
  deps.pushTransactions = async () => {
    calls++;
    throw new Error('session expired');
  };
  deps.isFatal = () => true;
  await assert.rejects(runSync(deps), /session expired/);
  assert.equal(calls, 1);
  assert.equal(world.rows.every((r) => r.dirty), true);
  assert.equal(world.pullCalls.length, 0);
});

test('a server that rejects everything stops after a few isolated failures instead of hammering it', async () => {
  const rows: Row[] = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, updated_at: 1, dirty: true, deleted: false, note: '' }));
  const { world, deps } = makeWorld(rows);
  let calls = 0;
  deps.pushTransactions = async () => {
    calls++;
    throw new Error('HTTP 500');
  };
  await assert.rejects(runSync(deps), /HTTP 500/);
  assert.ok(calls < 30, `made ${calls} requests`);
  assert.equal(world.rows.every((r) => r.dirty), true);
});

test('pull follows nextCursor and stores the first page serverTime only at the end', async () => {
  const { world, deps } = makeWorld([]);
  world.lastSynced = '2026-01-01T00:00:00.000Z';
  world.pages = [
    { categories: [], transactions: ['t1'], serverTime: 'S1', nextCursor: 'c1' },
    { categories: [], transactions: ['t2'], serverTime: 'S2', nextCursor: 'c2' },
    { categories: [], transactions: ['t3'], serverTime: 'S3', nextCursor: null },
  ];
  const { pages } = await runSync(deps);
  assert.equal(pages, 3);
  assert.deepEqual(world.pullCalls.map((c) => c.cursor), [null, 'c1', 'c2']);
  assert.equal(world.pullCalls.every((c) => c.since === '2026-01-01T00:00:00.000Z'), true);
  assert.equal(world.applied.length, 3);
  assert.equal(world.lastSynced, 'S1');
});

test('a pull that fails halfway does not move last-synced', async () => {
  const { world, deps } = makeWorld([]);
  world.pages = [{ categories: [], transactions: ['t1'], serverTime: 'S1', nextCursor: 'c1' }];
  world.failPullAtPage = 1;
  await assert.rejects(runSync(deps));
  assert.equal(world.lastSynced, null);
});

test('an old server without nextCursor is read as a single page', async () => {
  const { world, deps } = makeWorld([]);
  world.pages = [{ categories: [], transactions: ['t1'], serverTime: 'S1' }];
  const { pages } = await runSync(deps);
  assert.equal(pages, 1);
  assert.equal(world.lastSynced, 'S1');
});
