// Copies the on-phone text-reading engine (Tesseract) into dist/ocr so the app can read receipts offline. Runs in CI after `vite build`.
import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
const out = (process.argv[2] || "dist") + "/ocr"; mkdirSync(out, { recursive: true });
const warn = m => console.warn('::warning::' + m + ' (the app still works; receipts must be typed by hand)');
const worker = 'node_modules/tesseract.js/dist/worker.min.js';
if (existsSync(worker)) cpSync(worker, join(out, 'worker.min.js')); else warn('tesseract worker not found');
const core = 'node_modules/tesseract.js-core'; let n = 0;
if (existsSync(core)) for (const f of readdirSync(core)) if (/^tesseract-core.*lstm.*\.wasm\.js$/.test(f)) { cpSync(join(core, f), join(out, f)); n++; }
if (!n) warn('tesseract core files not found');
const lang = join(out, 'eng.traineddata.gz');   // temporary download name
// 1) the English data that comes with npm (@tesseract.js-data/eng), no internet needed; 2) download from mirrors as a backup
for (const dir of ['4.0.0_fast', '4.0.0_best_int', '4.0.0']) { const f = join('node_modules/@tesseract.js-data/eng', dir, 'eng.traineddata.gz'); if (!existsSync(lang) && existsSync(f)) { cpSync(f, lang); console.log('English data from', f); } }
for (const url of ['https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_fast/eng.traineddata.gz', 'https://tessdata.projectnaptha.com/4.0.0_fast/eng.traineddata.gz']) {
  if (existsSync(lang)) break;
  try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status); writeFileSync(lang, Buffer.from(await r.arrayBuffer())); console.log('English data from', url); }
  catch (e) { console.warn('::warning::could not download ' + url + ': ' + e.message); }
}
// Ship it UNCOMPRESSED as eng.traineddata: Android packaging / the WebView server can drop or mangle .gz files, which made the app say the data was missing.
const plain = join(out, 'eng.traineddata');
if (existsSync(lang)) { try { writeFileSync(plain, gunzipSync(readFileSync(lang))); rmSync(lang); console.log('Unpacked English data ->', plain); } catch (e) { console.error('::error::could not unpack ' + lang + ': ' + e.message); } }
if (!existsSync(plain)) { console.error('::error::eng.traineddata is missing, so receipts cannot be read automatically (the app still works; receipts must be typed by hand)'); process.exitCode = 1; }
console.log('OCR files in dist/ocr:', readdirSync(out).join(', '));
