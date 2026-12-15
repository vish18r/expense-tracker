import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePaytmBusinessFromFields } from './paytmBusiness';

const BODY = 'Received on 13 Dec 2026 02:09 PM';
const KOLKATA_2_09_PM = Date.UTC(2026, 11, 13, 14, 9) - 330 * 60 * 1000;

test('reads the amount from the title and the date from the text', () => {
  const p = parsePaytmBusinessFromFields({ title: '₹20.00 Received from ASHA', text: BODY });
  assert.ok(p);
  assert.equal(p.amount, 20);
  assert.equal(p.payerName, 'ASHA');
  assert.equal(p.occurredAt, KOLKATA_2_09_PM);
});

test('reads the wording from the big text when the title is generic', () => {
  const p = parsePaytmBusinessFromFields({ title: 'Paytm for Business', text: 'You have a new update', bigText: `₹1,250.50 Received from RAVI\n${BODY}` });
  assert.ok(p);
  assert.equal(p.amount, 1250.5);
  assert.equal(p.payerName, 'RAVI');
  assert.equal(p.occurredAt, KOLKATA_2_09_PM);
});

test('reads the wording from the sub text', () => {
  const p = parsePaytmBusinessFromFields({ title: 'Payment update', text: 'Tap to view', subText: 'Rs 500 Received from ASHA', bigText: BODY });
  assert.ok(p);
  assert.equal(p.amount, 500);
  assert.equal(p.payerName, 'ASHA');
});

test('reads the amount from the title big field', () => {
  const p = parsePaytmBusinessFromFields({ title: 'Paytm', titleBig: '₹20.00 Received from RAVI', text: BODY });
  assert.ok(p);
  assert.equal(p.payerName, 'RAVI');
});

test('tolerates extra spaces and a line break inside the wording', () => {
  const p = parsePaytmBusinessFromFields({ title: '  ₹20.00   Received   from  ASHA ', text: BODY });
  assert.ok(p);
  assert.equal(p.payerName, 'ASHA');
});

test('falls back to the posted time when no date line can be read', () => {
  const posted = 1_765_000_000_000;
  const p = parsePaytmBusinessFromFields({ title: '₹20.00 Received from ASHA', text: 'no date here' }, posted);
  assert.ok(p);
  assert.equal(p.occurredAt, posted);
});

test('drops a settlement or any wording without the strict pattern', () => {
  assert.equal(parsePaytmBusinessFromFields({ title: 'Settlement of ₹5,000 processed', text: BODY, bigText: 'Sent to bank' }), null);
  assert.equal(parsePaytmBusinessFromFields({ title: 'Received ₹20 from ASHA', text: BODY }), null);
});

test('drops a zero amount or a missing payer', () => {
  assert.equal(parsePaytmBusinessFromFields({ title: '₹0 Received from ASHA', text: BODY }), null);
  assert.equal(parsePaytmBusinessFromFields({ title: '₹20 Received from ', text: BODY }), null);
});
