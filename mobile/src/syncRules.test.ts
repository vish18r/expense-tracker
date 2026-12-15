import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_SKIP_ATTEMPTS,
  clockOffsetMs,
  keepUnsentIds,
  newestPerId,
  rowsToClear,
  serverEditTimeMs,
} from './syncRules';

test('a row the server skipped stays unsent until it has been skipped MAX times', () => {
  const kept = keepUnsentIds([1, 2], { 1: 1, 2: MAX_SKIP_ATTEMPTS });
  assert.ok(kept.has(1));
  assert.ok(!kept.has(2));
});

test('only confirmed rows are cleared as sent', () => {
  const rows = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const cleared = rowsToClear(rows, new Set([2]));
  assert.deepEqual(cleared.map((r) => r.id), [1, 3]);
});

test('an edit from a phone with a slow clock is not treated as older than the server copy', () => {
  const serverNow = 10_000;
  const phoneNow = 4_000;
  const offset = clockOffsetMs(new Date(serverNow).toISOString(), phoneNow);
  assert.equal(offset, 6_000);
  const serverEdit = serverEditTimeMs(4_500, offset ?? 0);
  assert.ok(serverEdit > serverNow, 'the edit must look newer than the server copy written at serverNow');
});

test('clock offset is unknown when the server gave no usable time', () => {
  assert.equal(clockOffsetMs(undefined, 1000), null);
  assert.equal(clockOffsetMs('not a date', 1000), null);
});

test('restoring pages keeps one row per id, the newest version', () => {
  const pages = [
    [{ id: 'a', updatedAt: 1 }, { id: 'b', updatedAt: 5 }],
    [{ id: 'a', updatedAt: 3 }, { id: 'c', updatedAt: 2 }],
  ];
  const merged = newestPerId(pages.flat());
  assert.equal(merged.length, 3);
  assert.equal(merged.find((r) => r.id === 'a')?.updatedAt, 3);
});
