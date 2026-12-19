import test from 'node:test';
import assert from 'node:assert/strict';
import { formatUpdatedAgo, pullToRefresh } from './pullRefresh';
import { MOTION, motionDuration } from './motion';

test('pull-to-refresh calls sync exactly once, then reloads locally', async () => {
  const calls: string[] = [];
  const result = await pullToRefresh({
    sync: async () => { calls.push('sync'); },
    reload: async () => { calls.push('reload'); },
    readStatus: () => ({ state: 'synced', reason: null }),
  });
  assert.deepEqual(calls, ['sync', 'reload']);
  assert.deepEqual(result, { ok: true });
});

test('a failed sync reports the real reason', async () => {
  const result = await pullToRefresh({
    sync: async () => {},
    reload: async () => {},
    readStatus: () => ({ state: 'error', reason: '2 changes rejected by the server' }),
  });
  assert.deepEqual(result, { ok: false, reason: '2 changes rejected by the server' });
});

test('offline and expired session give clear reasons', async () => {
  const offline = await pullToRefresh({ sync: async () => {}, reload: async () => {}, readStatus: () => ({ state: 'offline', reason: 'no connection' }) });
  const auth = await pullToRefresh({ sync: async () => {}, reload: async () => {}, readStatus: () => ({ state: 'auth', reason: null }) });
  assert.deepEqual(offline, { ok: false, reason: 'no connection' });
  assert.deepEqual(auth, { ok: false, reason: 'session expired, please log in again' });
});

test('"Updated" label', () => {
  const now = 10_000_000;
  assert.equal(formatUpdatedAgo(null, now), '');
  assert.equal(formatUpdatedAgo(now - 5_000, now), 'Updated just now');
  assert.equal(formatUpdatedAgo(now - 5 * 60_000, now), 'Updated 5 min ago');
});

test('motion durations stay within 150–350 ms and reduce motion turns them off', () => {
  assert.equal(motionDuration(50, false), MOTION.fast);
  assert.equal(motionDuration(900, false), MOTION.slow);
  assert.equal(motionDuration(250, true), 0);
});
