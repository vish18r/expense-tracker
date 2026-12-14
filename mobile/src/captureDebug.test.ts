import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEBUG_TTL_MS, getCaptureDebug, isCaptureDebugOn, pushCaptureDebug, setCaptureDebug } from './captureDebug';

const item = (n: number) => ({ at: n, app: 'com.paytm.business', title: `t${n}`, text: `x${n}` });

test('is off by default and ignores pushes while off', () => {
  setCaptureDebug(false);
  assert.equal(isCaptureDebugOn(), false);
  pushCaptureDebug(item(1));
  assert.equal(getCaptureDebug().length, 0);
});

test('keeps only the last 20 items, newest first', () => {
  setCaptureDebug(true, 1000);
  for (let i = 1; i <= 25; i++) pushCaptureDebug(item(i), 1000);
  const items = getCaptureDebug();
  assert.equal(items.length, 20);
  assert.equal(items[0].title, 't25');
  assert.equal(items[19].title, 't6');
});

test('turns itself off and forgets everything after 24 hours', () => {
  setCaptureDebug(true, 5000);
  pushCaptureDebug(item(1), 5000);
  assert.equal(isCaptureDebugOn(5000 + DEBUG_TTL_MS - 1), true);
  assert.equal(isCaptureDebugOn(5000 + DEBUG_TTL_MS), false);
  assert.equal(getCaptureDebug().length, 0);
});

test('switching it off clears what was shown', () => {
  setCaptureDebug(true, 1000);
  pushCaptureDebug(item(1), 1000);
  setCaptureDebug(false);
  assert.equal(getCaptureDebug().length, 0);
});
