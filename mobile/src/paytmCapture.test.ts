import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  collectionFingerprint,
  isPaytmBusinessCandidate,
  paytmFailureReason,
  parsePaytmBusinessFromFields,
} from './paytmBusiness';
import { CaptureCounters, PACKAGE_HISTORY_LIMIT } from './captureCounters';

const sha256 = async (s: string) => createHash('sha256').update(s).digest('hex');

// Same shape as the phone notification: "15 Dec 2026, 05:07:05 PM" is 11:37:05 UTC.
const WORDING_TITLE = '₹1.00 Received from MEERA';
const WORDING_BODY = 'Received on 15 Dec 2026, 05:07:05 PM';
const SHOP_PKG = 'com.example.shopcollect';

test('the exact wording with comma and seconds parses to ₹1.00 at 17:07:05 IST', () => {
  const p = parsePaytmBusinessFromFields({ title: WORDING_TITLE, text: WORDING_BODY });
  assert.ok(p);
  assert.equal(p.amount, 1);
  assert.equal(p.payerName, 'MEERA');
  assert.equal(p.eventType, 'UPI_SALE');
  assert.equal(new Date(p.occurredAt).toISOString(), '2026-12-15T11:37:05.000Z');
});

test('the older wording (no comma, no seconds) still parses', () => {
  const p = parsePaytmBusinessFromFields({ title: '₹20.00 Received from ASHA', text: 'Received on 13 Dec 2026 02:09 PM' });
  assert.ok(p);
  assert.equal(new Date(p.occurredAt).toISOString(), '2026-12-13T08:39:00.000Z');
});

test('the date may be a 1-digit hour, lowercase am/pm, or come from another field', () => {
  const p = parsePaytmBusinessFromFields({
    title: '₹5 Received from RAVI',
    text: 'Some other line',
    subText: 'Received on 3 Jan 2027, 9:05:00 am',
  });
  assert.ok(p);
  assert.equal(new Date(p.occurredAt).toISOString(), '2027-01-03T03:35:00.000Z');
});

test('a missing date falls back to the posted time and the payment is not dropped', () => {
  const posted = Date.UTC(2026, 11, 15, 12, 0, 0);
  const p = parsePaytmBusinessFromFields({ title: WORDING_TITLE }, posted);
  assert.ok(p);
  assert.equal(p.occurredAt, posted);
});

test('the amount can be in text while the title has the payer (all fields are read)', () => {
  const p = parsePaytmBusinessFromFields({ title: 'Paytm for Business', text: '₹75 Received from MEERA', bigText: WORDING_BODY });
  assert.ok(p);
  assert.equal(p.amount, 75);
  assert.equal(p.payerName, 'MEERA');
});

test('a package that is not in the list but has the "Received from" title is a candidate', () => {
  const raw = { app: 'com.unknown.vendor', title: WORDING_TITLE, text: WORDING_BODY };
  assert.equal(isPaytmBusinessCandidate(raw), true);
});

test('a personal payment app is never a candidate, even with the same wording', () => {
  const raw = { app: 'com.phonepe.app', title: WORDING_TITLE, text: WORDING_BODY };
  assert.equal(isPaytmBusinessCandidate(raw), false);
});

test('a debit SMS is not captured', () => {
  const raw = {
    app: 'com.google.android.apps.messaging',
    title: 'JK-SBIUPI-S',
    text: 'Dear UPI user A/C X1234 debited by 1.00 on date 15Dec26 trf to MEERA Refno 391106566117',
  };
  assert.equal(isPaytmBusinessCandidate(raw), false);
  assert.equal(parsePaytmBusinessFromFields({ title: raw.title, text: raw.text }), null);
});

test('a parse failure reports a reason code, never the text', () => {
  assert.equal(paytmFailureReason({ title: 'Settlement of ₹500 processed', text: 'Ref 99' }), 'no_received_line');
  assert.equal(paytmFailureReason({ title: '₹0 Received from MEERA' }), 'bad_amount_or_payer');
});

test('the same notification twice gives the same fingerprint; two ₹1 payments a minute apart differ', async () => {
  const at = Date.UTC(2026, 11, 15, 11, 37, 5);
  const first = await collectionFingerprint(sha256, SHOP_PKG, 1, 'MEERA', at);
  const again = await collectionFingerprint(sha256, SHOP_PKG, 1, 'MEERA', at);
  const later = await collectionFingerprint(sha256, SHOP_PKG, 1, 'MEERA', at + 60_000);
  assert.equal(first, again);
  assert.notEqual(first, later);
});

test('counters keep only the last 50 package names', () => {
  const c = new CaptureCounters();
  const now = Date.now();
  for (let i = 0; i < PACKAGE_HISTORY_LIMIT + 10; i++) c.recordPackage(`pkg.${i}`, now);
  const total = c.packages(now).reduce((n, p) => n + p.count, 0);
  assert.equal(total, PACKAGE_HISTORY_LIMIT);
});

test('counters report parse failures by reason code and drop events older than 24 hours', () => {
  const c = new CaptureCounters();
  const now = Date.now();
  c.record('parseFailed', now, 'no_received_line');
  c.record('parseFailed', now, 'no_received_line');
  c.record('parseFailed', now, 'bad_amount_or_payer');
  c.record('parseFailed', now - 25 * 60 * 60 * 1000, 'no_received_line');
  const s = c.summary(now);
  assert.equal(s.parseFailed, 3);
  assert.deepEqual(s.failReasons, { no_received_line: 2, bad_amount_or_payer: 1 });
});
