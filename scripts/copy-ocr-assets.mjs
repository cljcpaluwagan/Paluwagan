// Copies the on-phone text-reading engine (Tesseract) into dist/ocr so the app can read receipts offline. Runs in CI after `vite build`.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const out = 'dist/ocr'; mkdirSync(out, { recursive: true });
const warn = m => console.warn('::warning::' + m + ' (the app still works; receipts must be typed by hand)');
const worker = 'node_modules/tesseract.js/dist/worker.min.js';
if (existsSync(worker)) cpSync(worker, join(out, 'worker.min.js')); else warn('tesseract worker not found');
const core = 'node_modules/tesseract.js-core'; let n = 0;
if (existsSync(core)) for (const f of readdirSync(core)) if (/^tesseract-core.*lstm.*\.wasm\.js$/.test(f)) { cpSync(join(core, f), join(out, f)); n++; }
if (!n) warn('tesseract core files not found');
const lang = join(out, 'eng.traineddata.gz');
if (!existsSync(lang)) {
  try { const r = await fetch('https://tessdata.projectnaptha.com/4.0.0_fast/eng.traineddata.gz'); if (!r.ok) throw new Error('HTTP ' + r.status); writeFileSync(lang, Buffer.from(await r.arrayBuffer())); }
  catch (e) { warn('could not download the English language data: ' + e.message); }
}
console.log('OCR files in dist/ocr:', readdirSync(out).join(', '));
