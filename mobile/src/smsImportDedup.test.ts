import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterNewSmsCandidates } from './smsImportDedup';
import type { ParsedSmsTransaction } from './smsParser';

function candidate(overrides: Partial<ParsedSmsTransaction>): ParsedSmsTransaction {
  return {
    smsId: '1',
    type: 'expense',
    amount: 150,
    merchant: 'Cafe Coffee Day',
    date: '2026-12-03',
    refId: null,
    sender: 'Sample',
    ...overrides,
  };
}

test('the same SMS scanned twice is treated as a duplicate (by its own row id)', () => {
  const sms = candidate({ smsId: 'sms-1', refId: null });
  const alreadyImported = new Set(['sms-1']);
  const result = filterNewSmsCandidates([sms], alreadyImported, new Set());
  assert.deepEqual(result, []);
});

test('the same underlying SMS with a changed row id is still treated as a duplicate, via its UPI reference number', () => {
  // Simulates a re-scan where Android assigned a different row id to the same message,
  // but the message's own UPI reference number (intrinsic to the transaction) is unchanged.
  const rescanned = candidate({ smsId: 'sms-2-different-id', refId: 'REF123' });
  const alreadyImported = new Set(['sms-1']); // original row id, not this one
  const importedRefIds = new Set(['REF123']); // recorded when first imported
  const result = filterNewSmsCandidates([rescanned], alreadyImported, importedRefIds);
  assert.deepEqual(result, []);
});

test('two genuinely separate transactions with the same date, amount, and merchant are both kept', () => {
  // Two real, distinct coffees bought the same day: same date/amount/merchant, but each
  // SMS has its own row id and its own (different) UPI reference number.
  const firstCoffee = candidate({ smsId: 'sms-10', refId: 'REFAAA' });
  const secondCoffee = candidate({ smsId: 'sms-11', refId: 'REFBBB' });
  const alreadyImported = new Set<string>();
  const importedRefIds = new Set<string>();
  const result = filterNewSmsCandidates([firstCoffee, secondCoffee], alreadyImported, importedRefIds);
  assert.deepEqual(result, [firstCoffee, secondCoffee]);
});

test('a candidate with no UPI reference number is only ever excluded by its own row id, never guessed at by content', () => {
  const noRefCandidate = candidate({ smsId: 'sms-20', refId: null });
  // Nothing recorded against this row id, and refId is null so it can never match anything
  // in importedRefIds, however populated that set is.
  const result = filterNewSmsCandidates([noRefCandidate], new Set(), new Set(['REF-UNRELATED']));
  assert.deepEqual(result, [noRefCandidate]);
});

test('the check never deletes or modifies anything -- it only reads its inputs and returns a filtered list', () => {
  const a = candidate({ smsId: 'sms-30', refId: 'REF1' });
  const b = candidate({ smsId: 'sms-31', refId: null });
  const parsed = [a, b];
  const alreadyImported = new Set(['sms-31']);
  const importedRefIds = new Set(['REF1']);

  const parsedSnapshot = [...parsed];
  const alreadyImportedSnapshot = new Set(alreadyImported);
  const importedRefIdsSnapshot = new Set(importedRefIds);

  const result = filterNewSmsCandidates(parsed, alreadyImported, importedRefIds);

  // Both candidates were excluded (a by ref id, b by row id) -- result is empty.
  assert.deepEqual(result, []);
  // None of the inputs were mutated by the check.
  assert.deepEqual(parsed, parsedSnapshot);
  assert.deepEqual(alreadyImported, alreadyImportedSnapshot);
  assert.deepEqual(importedRefIds, importedRefIdsSnapshot);
});
