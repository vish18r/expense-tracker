import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { collectionFingerprint, fingerprintInput, parseBodyDate, parsePaytmBusiness } from './paytmBusiness';
import { parseNotification } from './notificationParser';

const sha256 = async (s: string) => createHash('sha256').update(s).digest('hex');
const BODY = 'Received on 13 Dec 2026 02:09 PM';

test('parses a real-style wording and reads the time as Asia/Kolkata', () => {
  const p = parsePaytmBusiness('₹20.00 Received from ASHA', BODY);
  assert.ok(p);
  assert.equal(p.amount, 20);
  assert.equal(p.payerName, 'ASHA');
  assert.equal(p.eventType, 'UPI_SALE');
  assert.equal(new Date(p.occurredAt).toISOString(), '2026-12-13T08:39:00.000Z');
});

test('handles commas, decimals and keeps the payer name in its original case', () => {
  const p = parsePaytmBusiness('₹1,250.50 Received from RAVI', BODY);
  assert.equal(p?.amount, 1250.5);
  assert.equal(p?.payerName, 'RAVI');
  assert.equal(parsePaytmBusiness('₹75 Received from Asha Devi', BODY)?.payerName, 'Asha Devi');
});

test('accepts Rs, Rs. and a missing currency sign', () => {
  assert.equal(parsePaytmBusiness('Rs 20 Received from ASHA', BODY)?.amount, 20);
  assert.equal(parsePaytmBusiness('Rs. 300.5 Received from RAVI', BODY)?.amount, 300.5);
  assert.equal(parsePaytmBusiness('45.00 Received from RAVI', BODY)?.amount, 45);
});

test('drops wording that does not match (settlements, transfers, offers) and never guesses', () => {
  assert.equal(parsePaytmBusiness('Settlement of ₹5,000 processed to your bank', 'Settled on 13 Dec 2026 02:09 PM'), null);
  assert.equal(parsePaytmBusiness('₹20.00 paid to ASHA', BODY), null);
  assert.equal(parsePaytmBusiness('Get 5% cashback on your next order', ''), null);
  assert.equal(parsePaytmBusiness('₹0.00 Received from ASHA', BODY), null);
  assert.equal(parsePaytmBusiness(undefined, BODY), null);
});

test('falls back to the notification post time when the body date cannot be read', () => {
  const posted = Date.UTC(2026, 11, 13, 9, 0, 0);
  assert.equal(parsePaytmBusiness('₹20.00 Received from ASHA', 'Received today', posted)?.occurredAt, posted);
  assert.equal(parsePaytmBusiness('₹20.00 Received from ASHA', '', posted)?.occurredAt, posted);
});

test('12-hour clock edges: 12:05 AM is just after midnight, 12:30 PM is noon', () => {
  assert.equal(new Date(parseBodyDate('Received on 14 Dec 2026 12:05 AM')!).toISOString(), '2026-12-13T18:35:00.000Z');
  assert.equal(new Date(parseBodyDate('Received on 14 Dec 2026 12:30 PM')!).toISOString(), '2026-12-14T07:00:00.000Z');
});

test('rejects impossible dates instead of rolling them over', () => {
  assert.equal(parseBodyDate('Received on 31 Feb 2026 02:09 PM'), null);
  assert.equal(parseBodyDate('Received on 13 Foo 2026 02:09 PM'), null);
  assert.equal(parseBodyDate('Received on 13 Dec 2026 13:09 PM'), null);
});

test('fingerprint is stable for a repeated delivery and differs by amount, payer or second', async () => {
  const pkg = 'com.paytm.business';
  const t = Date.UTC(2026, 11, 13, 8, 39, 0);
  const a = await collectionFingerprint(sha256, pkg, 20, 'ASHA', t);
  assert.equal(a, await collectionFingerprint(sha256, pkg, 20, 'ASHA', t + 400)); // same second
  assert.notEqual(a, await collectionFingerprint(sha256, pkg, 20, 'ASHA', t + 60_000)); // a minute apart
  assert.notEqual(a, await collectionFingerprint(sha256, pkg, 21, 'ASHA', t));
  assert.notEqual(a, await collectionFingerprint(sha256, pkg, 20, 'RAVI', t));
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(fingerprintInput(pkg, 20, 'ASHA', t), 'com.paytm.business|20.00|ASHA|' + t / 1000);
});

test('two same-amount payments a minute apart are two different entries', async () => {
  const t = Date.UTC(2026, 11, 13, 8, 39, 0);
  const seen = new Set<string>();
  for (const at of [t, t + 60_000, t]) {
    seen.add(await collectionFingerprint(sha256, 'com.paytm.business', 1, 'ASHA', at));
  }
  assert.equal(seen.size, 2); // the repeated delivery of the first one is ignored
});

test('a Paytm for Business notification is never parsed as personal money', () => {
  const personal = parseNotification({
    time: String(Date.now()),
    app: 'com.paytm.business',
    title: '₹20.00 Received from ASHA',
    text: BODY,
  });
  assert.equal(personal, null);
});
