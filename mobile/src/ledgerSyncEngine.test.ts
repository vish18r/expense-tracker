import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyFailure,
  runLedgerSync,
  toLedgerRequest,
  type LedgerEngineDeps,
  type LedgerRequest,
  type PendingCollectionRow,
  type PostOutcome,
} from './ledgerSyncEngine';
import { prepareManualEntry, singleFlight } from './collectionEntry';

type Row = PendingCollectionRow & { state: 'pending' | 'synced' | 'rejected'; attempts: number };

function makeRow(id: number, key: string, over: Partial<PendingCollectionRow> = {}): Row {
  return {
    id,
    idempotencyKey: key,
    source: 'paytm_business',
    eventType: 'UPI_SALE',
    payerName: 'ASHA',
    amount: 20,
    occurredAt: Date.UTC(2026, 11, 13, 8, 39, 0) + id,
    state: 'pending',
    attempts: 0,
    ...over,
  };
}

function fakeDeps(rows: Row[], post: (r: LedgerRequest) => Promise<PostOutcome>, canSend = true): { deps: LedgerEngineDeps; sent: LedgerRequest[] } {
  const sent: LedgerRequest[] = [];
  const deps: LedgerEngineDeps = {
    canSend: async () => canSend,
    readPending: async (limit) =>
      rows
        .filter((r) => r.state === 'pending')
        .sort((a, b) => a.occurredAt - b.occurredAt || a.id - b.id)
        .slice(0, limit),
    post: async (req) => {
      sent.push(req);
      return post(req);
    },
    markSynced: async (id) => {
      rows.find((r) => r.id === id)!.state = 'synced';
    },
    markRejected: async (id) => {
      rows.find((r) => r.id === id)!.state = 'rejected';
    },
    bumpAttempt: async (id) => {
      rows.find((r) => r.id === id)!.attempts++;
    },
  };
  return { deps, sent };
}

const OK: PostOutcome = { ok: true };

test('pending rows are pushed oldest first, each with its own idempotency key', async () => {
  const rows = [makeRow(2, 'k2', { occurredAt: 2000 }), makeRow(1, 'k1', { occurredAt: 1000 }), makeRow(3, 'k3', { occurredAt: 3000 })];
  const { deps, sent } = fakeDeps(rows, async () => OK);
  const result = await runLedgerSync(deps);
  assert.deepEqual(sent.map((r) => r.idempotencyKey), ['k1', 'k2', 'k3']);
  assert.equal(result.sent, 3);
  assert.equal(result.stoppedBy, null);
});

test('a successful post marks the row synced and it is not sent again', async () => {
  const rows = [makeRow(1, 'k1')];
  const { deps, sent } = fakeDeps(rows, async () => OK);
  await runLedgerSync(deps);
  await runLedgerSync(deps);
  assert.equal(rows[0].state, 'synced');
  assert.equal(sent.length, 1);
});

test('a network error keeps every row pending and stops the batch', async () => {
  const rows = [makeRow(1, 'k1'), makeRow(2, 'k2')];
  const { deps, sent } = fakeDeps(rows, async () => classifyFailure({ network: true, message: 'no connection' }));
  const result = await runLedgerSync(deps);
  assert.equal(result.stoppedBy, 'fatal');
  assert.deepEqual(rows.map((r) => r.state), ['pending', 'pending']);
  assert.equal(sent.length, 1, 'stops at the first failure instead of hammering the server');
  assert.equal(rows[0].attempts, 1);
});

test('a rejected login stops the batch and keeps rows pending', async () => {
  const rows = [makeRow(1, 'k1')];
  const { deps } = fakeDeps(rows, async () => classifyFailure({ auth: true, message: 'session expired' }));
  const result = await runLedgerSync(deps);
  assert.equal(result.stoppedBy, 'fatal');
  assert.equal(rows[0].state, 'pending');
});

test('a duplicate response for the same key counts as success', async () => {
  const rows = [makeRow(1, 'k1')];
  const { deps } = fakeDeps(rows, async () => classifyFailure({ status: 409, message: 'duplicate' }));
  const result = await runLedgerSync(deps);
  assert.equal(rows[0].state, 'synced');
  assert.equal(result.sent, 1);
});

test('a row the server rejects does not block the others', async () => {
  const rows = [makeRow(1, 'bad'), makeRow(2, 'good1'), makeRow(3, 'good2')];
  const { deps } = fakeDeps(rows, async (req) =>
    req.idempotencyKey === 'bad' ? classifyFailure({ status: 400, message: 'invalid' }) : OK,
  );
  const result = await runLedgerSync(deps);
  assert.deepEqual(rows.map((r) => r.state), ['rejected', 'synced', 'synced']);
  assert.equal(result.rejected, 1);
  assert.equal(result.sent, 2);
});

test('a missing endpoint (old server) or a server error keeps rows pending, never rejected', async () => {
  for (const status of [404, 405, 501, 500, 503]) {
    const rows = [makeRow(1, 'k1')];
    const { deps } = fakeDeps(rows, async () => classifyFailure({ status, message: 'x' }));
    const result = await runLedgerSync(deps);
    assert.equal(rows[0].state, 'pending', `status ${status}`);
    assert.equal(result.stoppedBy, 'retry');
  }
});

test('a normal member (USER role) never sends anything', async () => {
  const rows = [makeRow(1, 'k1')];
  const { deps, sent } = fakeDeps(rows, async () => OK, false);
  const result = await runLedgerSync(deps);
  assert.equal(result.skipped, 'role');
  assert.equal(sent.length, 0);
  assert.equal(rows[0].state, 'pending');
});

test('an entry created offline is pushed after the connection returns', async () => {
  const rows = [makeRow(1, 'offline-key', { source: 'manual', eventType: 'CASH_SALE', payerName: 'Cash sale' })];
  let online = false;
  const { deps, sent } = fakeDeps(rows, async () => (online ? OK : classifyFailure({ network: true, message: 'no connection' })));
  await runLedgerSync(deps);
  assert.equal(rows[0].state, 'pending');
  online = true;
  const result = await runLedgerSync(deps);
  assert.equal(rows[0].state, 'synced');
  assert.equal(result.sent, 1);
  assert.equal(sent[sent.length - 1].idempotencyKey, 'offline-key', 'same key as the first attempt');
});

test('requests carry the exact backend field names and enum values', () => {
  const req = toLedgerRequest(makeRow(1, 'k1', { source: 'manual', eventType: 'CASH_SALE', payerName: 'Cash sale', amount: 150 }));
  assert.equal(req.source, 'MANUAL');
  assert.equal(req.eventType, 'CASH_SALE');
  assert.equal(req.direction, 'CREDIT');
  assert.equal(req.amount, 150);
  assert.equal(req.payerName, 'Cash sale');
  assert.match(req.occurredAt, /^\d{4}-\d{2}-\d{2}T.*Z$/);
  assert.equal(toLedgerRequest(makeRow(2, 'k2')).source, 'PAYTM_BUSINESS');
});

test('failure classification', () => {
  assert.equal(classifyFailure({ network: true }).kind, 'fatal');
  assert.equal(classifyFailure({ auth: true }).kind, 'fatal');
  assert.equal(classifyFailure({ status: 409 }).kind, 'duplicate');
  assert.equal(classifyFailure({ status: 400 }).kind, 'rejected');
  assert.equal(classifyFailure({ status: 422 }).kind, 'rejected');
  assert.equal(classifyFailure({ status: 404 }).kind, 'retry');
  assert.equal(classifyFailure({ status: 500 }).kind, 'retry');
  assert.equal(classifyFailure({}).kind, 'retry');
});

test('the same key never creates two local rows: the key is made once, before saving', async () => {
  let n = 0;
  const draft = prepareManualEntry(() => `uuid-${++n}`);
  const store = new Map<string, number>(); // mimics unique manual ID + INSERT OR IGNORE
  const insert = async () => {
    await Promise.resolve();
    if (!store.has(draft.clientId)) store.set(draft.clientId, 1);
  };
  const save = singleFlight(insert);
  await Promise.all([save(), save(), save()]);
  await save();
  assert.equal(store.size, 1);
  assert.equal(n, 1, 'one key generated for the whole form');
  assert.equal('manual:' + draft.clientId, draft.idempotencyKey);
});

test('singleFlight runs the action once for rapid repeated calls and allows a later one', async () => {
  let runs = 0;
  const f = singleFlight(async () => {
    runs++;
    await Promise.resolve();
  });
  await Promise.all([f(), f(), f()]);
  assert.equal(runs, 1);
  await f();
  assert.equal(runs, 2);
});
