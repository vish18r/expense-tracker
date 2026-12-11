import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  backoffDelayMs,
  getSyncSnapshot,
  markSyncFailure,
  markSyncSuccess,
  markSyncing,
  resetSyncStatusForTests,
  setPendingCount,
  subscribeSyncStatus,
} from './syncStatus';

test('retry backoff is 30 s, then 2 min, then 10 min and stays there', () => {
  assert.deepEqual([1, 2, 3, 4, 9].map(backoffDelayMs), [30_000, 120_000, 600_000, 600_000, 600_000]);
});

test('consecutive failures walk the backoff schedule and success resets it', () => {
  resetSyncStatusForTests();
  const delays = [markSyncFailure('offline', 1000, 2), markSyncFailure('offline', 2000, 2), markSyncFailure('error', 3000, 2), markSyncFailure('error', 4000, 2)];
  assert.deepEqual(delays, [30_000, 120_000, 600_000, 600_000]);
  assert.equal(getSyncSnapshot().state, 'error');
  assert.equal(getSyncSnapshot().nextRetryAt, 4000 + 600_000);

  markSyncSuccess(5000, 0);
  const s = getSyncSnapshot();
  assert.equal(s.state, 'synced');
  assert.equal(s.failures, 0);
  assert.equal(s.nextRetryAt, null);
  assert.equal(markSyncFailure('offline', 6000, 1), 30_000, 'schedule restarts after a success');
});

test('subscribers are notified and the pending count is tracked', () => {
  resetSyncStatusForTests();
  let calls = 0;
  const unsub = subscribeSyncStatus(() => calls++);
  markSyncing();
  setPendingCount(3);
  setPendingCount(3); // unchanged, no notification
  unsub();
  setPendingCount(4);
  assert.equal(calls, 2);
  assert.equal(getSyncSnapshot().pendingCount, 4);
});
