import test from 'node:test';
import assert from 'node:assert/strict';
import { checkQrPayload, checkAccount, crc16, normalizeNumber } from '../src/lib/qrph.ts';

const f = (tag: string, v: string) => tag + String(v.length).padStart(2, '0') + v;
const make = (init = '11') => { const body = f('00', '01') + f('01', init) + f('26', f('00', 'ph.ppmi.p2m') + f('01', 'DEMO000000001')) + f('52', '6016') + f('53', '608') + f('58', 'PH') + f('59', 'JUAN D C.') + f('60', 'MANILA') + '6304'; return body + crc16(body); };
test('a valid reusable QR passes and gives the account name', () => { const r = checkQrPayload(make()); assert.equal(r.ok, true); if (r.ok) assert.equal(r.name, 'JUAN D C.'); });
test('an edited QR fails its checksum', () => { const r = checkQrPayload(make().replace('DEMO', 'EVIL')); assert.equal(r.ok, false); });
test('a single-use (dynamic) QR is refused', () => { assert.equal(checkQrPayload(make('12')).ok, false); });
test('random text is refused', () => { assert.equal(checkQrPayload('https://evil.example/pay').ok, false); assert.equal(checkQrPayload('').ok, false); });
test('numbers are normalised and checked', () => {
  assert.equal(normalizeNumber('+63 917 123 4567'), '09171234567');
  assert.equal(checkAccount({ method: 'GCash', name: 'Juan Dela Cruz', number: '0917 123 4567' }), null);
  assert.notEqual(checkAccount({ method: 'GCash', name: 'Juan', number: '12345' }), null);
  assert.equal(checkAccount({ method: 'BPI', name: 'Paluwagan', number: '1234567890' }), null);
});
