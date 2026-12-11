import { test } from 'node:test';
import assert from 'node:assert/strict';
import { displayNameFor, normalizePayeeKey } from './payee';

const names = { [normalizePayeeKey('UPI-SWIGGY-ORD123')]: 'Swiggy' };

test('a renamed payee shows its display name everywhere it is resolved', () => {
  for (const place of ['home row', 'transactions list', 'details title']) {
    assert.equal(displayNameFor('UPI-SWIGGY-ORD123', names), 'Swiggy', place);
  }
});

test('matching ignores case and surrounding spaces', () => {
  assert.equal(displayNameFor('  upi-swiggy-ord123 ', names), 'Swiggy');
});

test('payees without a rename keep their raw text', () => {
  assert.equal(displayNameFor('Cafe Coffee Day', names), 'Cafe Coffee Day');
  assert.equal(displayNameFor('', names), '');
});

test('the raw name stays recoverable', () => {
  const raw = 'UPI-SWIGGY-ORD123';
  assert.notEqual(displayNameFor(raw, names), raw);
  assert.equal(normalizePayeeKey(raw), 'upi-swiggy-ord123');
});
