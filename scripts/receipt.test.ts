import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt } from '../src/lib/receipt.ts';

test('GCash receipt', () => {
  const r = parseReceipt('Express Send\nSent via GCash\nAmount Sent   ₱1,000.00\nTotal Amount Sent   1,000.00\nRef No. 1234 567 890123\nNov 26, 2026 10:15 AM');
  assert.deepEqual(r, { method: 'GCash', amount: 1000, reference: '1234567890123', paidAt: '2026-11-26' });
});
test('Maya receipt', () => {
  const r = parseReceipt('Maya\nYou sent PHP 500.00\nReference ID: 7F2A 9C1D 3B8E\nNov 27, 2026');
  assert.equal(r.method, 'Maya'); assert.equal(r.amount, 500); assert.equal(r.reference, '7F2A9C1D3B8E'); assert.equal(r.paidAt, '2026-11-27');
});
test('bank receipt ignores the fee and balance lines', () => {
  const r = parseReceipt('BPI\nFund Transfer Successful\nService fee PHP 0.00\nAmount PHP 1,500.00\nAvailable balance PHP 9,999.99\nReference Number: 20261127-ABC123456\n2026-11-27');
  assert.equal(r.method, 'BPI'); assert.equal(r.amount, 1500); assert.equal(r.reference, '20261127ABC123456'); assert.equal(r.paidAt, '2026-11-27');
});
test('reference on the line after its label', () => {
  assert.equal(parseReceipt('Reference No.\n9876 5432 1098\nAmount 250.00').reference, '987654321098');
});
test('the app named first is the sender (bank sending to GCash)', () => {
  assert.equal(parseReceipt('UnionBank\nTransfer to GCash\nAmount 100.00').method, 'UnionBank');
});
test('unreadable text gives empty fields, not wrong ones', () => {
  assert.deepEqual(parseReceipt('xyz qwerty'), { method: undefined, amount: undefined, reference: undefined, paidAt: undefined });
});
