import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CaptureCounters, COUNTER_WINDOW_MS } from './captureCounters';

const HOUR = 60 * 60 * 1000;

test('counts each kind inside the 24-hour window', () => {
  const c = new CaptureCounters();
  const now = 1_000_000_000_000;
  c.record('seen', now - HOUR);
  c.record('seen', now - 2 * HOUR);
  c.record('seenPaytm', now - HOUR);
  c.record('parsedOk', now - HOUR);
  c.record('saved', now - HOUR);
  const s = c.summary(now);
  assert.equal(s.seen, 2);
  assert.equal(s.seenPaytm, 1);
  assert.equal(s.parsedOk, 1);
  assert.equal(s.saved, 1);
  assert.equal(s.duplicate, 0);
  assert.equal(s.parseFailed, 0);
});

test('events older than 24 hours are no longer counted', () => {
  const c = new CaptureCounters();
  const now = 1_000_000_000_000;
  c.record('seen', now - COUNTER_WINDOW_MS - 1);
  c.record('seen', now - COUNTER_WINDOW_MS + 1000);
  assert.equal(c.summary(now).seen, 1);
});

test('last seen and last saved times are the latest events', () => {
  const c = new CaptureCounters();
  c.record('seen', 100);
  c.record('seen', 300);
  c.record('saved', 200);
  c.record('saved', 150);
  const s = c.summary(400);
  assert.equal(s.lastSeenAt, 300);
  assert.equal(s.lastSavedAt, 200);
});

test('last background run is kept even after the window passes', () => {
  const c = new CaptureCounters();
  c.markHeadless(42);
  assert.equal(c.summary(42 + COUNTER_WINDOW_MS * 3).lastHeadlessAt, 42);
});

test('package names are counted with no other data, busiest first, and fall out after 24 hours', () => {
  const c = new CaptureCounters();
  const now = 1_000_000_000_000;
  c.recordPackage('com.paytm.business', now - HOUR);
  c.recordPackage('com.paytm.business', now - 2 * HOUR);
  c.recordPackage('com.whatsapp', now - HOUR);
  c.recordPackage('com.old.app', now - COUNTER_WINDOW_MS - 5);
  assert.deepEqual(c.packages(now), [
    { pkg: 'com.paytm.business', count: 2 },
    { pkg: 'com.whatsapp', count: 1 },
  ]);
});

test('saved state survives a round trip and drops stale events on load', () => {
  const c = new CaptureCounters();
  const now = 1_000_000_000_000;
  c.record('saved', now - HOUR);
  c.record('seen', now - COUNTER_WINDOW_MS - 10);
  c.markHeadless(now - HOUR);
  const restored = CaptureCounters.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), now);
  const s = restored.summary(now);
  assert.equal(s.saved, 1);
  assert.equal(s.seen, 0);
  assert.equal(s.lastHeadlessAt, now - HOUR);
});

test('corrupt stored data loads as empty counters instead of failing', () => {
  const c = CaptureCounters.fromJSON({ events: [{ kind: 'bogus', at: 1 }, 'junk', null] }, 10);
  const s = c.summary(10);
  assert.equal(s.seen, 0);
  assert.equal(s.saved, 0);
});
