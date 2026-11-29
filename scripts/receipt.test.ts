import test from 'node:test';
import assert from 'node:assert/strict';
import { parseReceipt, mergeReceipts, receiptComplete, findFocusBox } from '../src/lib/receipt.ts';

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
test('GCash receipt cropped without its logo (only the bottom part is visible)', () => {
  const r = parseReceipt('Total Amount Sent   P103.00\nRef No. 9047 765 371453\nNov 28, 2026 8:57 AM\n279g (gCO2e)\nBy going digital, you reduce your carbon footprint');
  assert.deepEqual(r, { method: 'GCash', amount: 103, reference: '9047765371453', paidAt: '2026-11-28' });
});
test('other date styles', () => {
  assert.equal(parseReceipt('28 Nov 2026 08:57').paidAt, '2026-11-28');
  assert.equal(parseReceipt('11/28/2026').paidAt, '2026-11-28');
  assert.equal(parseReceipt('2026/11/28').paidAt, '2026-11-28');
});
test('merging passes keeps the first value found', () => {
  const m = mergeReceipts({ amount: 100 }, { amount: 200, reference: 'ABCD1234' });
  assert.deepEqual(m, { method: undefined, amount: 100, reference: 'ABCD1234', paidAt: undefined }); assert.equal(receiptComplete(m), false);
});
test('focus box wraps the reference and the date lines only', () => {
  const L = (text: string, y0: number) => ({ text, bbox: { x0: 100, y0, x1: 300, y1: y0 + 20 } });
  const lines = [L('Total Amount Sent P910.00', 50), L('Ref No. 9047 724 510121', 100), L('Nov 27, 2026 8:29 AM', 125), L('By going digital', 400)];
  const r = parseReceipt(lines.map(l => l.text).join('\n'));
  assert.deepEqual(findFocusBox(lines, r), { x0: 100, y0: 100, x1: 300, y1: 145 });
  assert.equal(findFocusBox([L('hello', 1)], {}), undefined);
});
