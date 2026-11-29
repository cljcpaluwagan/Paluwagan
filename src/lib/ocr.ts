// Reads text from a picture ON THE PHONE (nothing is sent to any outside service, nothing is saved). The engine files are bundled in /ocr by scripts/copy-ocr-assets.mjs.
import { imageSize, shrinkImage } from './image';
import { findFocusBox, mergeReceipts, parseReceipt, receiptComplete, type Box, type ParsedReceipt } from './receipt';

export interface ScanResult extends ParsedReceipt { focus?: Box }   // focus = where the Reference number and the date are, as fractions of the picture

const BASE = '/ocr';
// [long side, grey+contrast, tesseract page-segmentation mode]. Phone screenshots have small print, so the picture is ENLARGED first. Two passes only, to keep it quick.
const PASSES: [number, boolean, string][] = [[1600, true, '6'], [2200, false, '11']];
const START_MS = 25000, PASS_MS = 35000, TOTAL_MS = 80000;   // give up sooner instead of leaving the person waiting for minutes
// share of the progress bar: 0-30% = starting the engine, 30-100% = reading
const START_SHARE = 0.3;

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  return new Promise<T>((ok, bad) => { const t = setTimeout(() => bad(new Error(what + ' took too long')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); bad(e); }); });
}
/** Fails fast (and says why) when the reading engine files are not inside this build of the app. Uses GET and drops the body, because some WebViews answer HEAD with 404. */
async function exists(f: string): Promise<boolean> {
  const ctl = new AbortController();
  try { const r = await fetch(`${BASE}/${f}`, { signal: ctl.signal, cache: 'no-store' }); const ct = r.headers.get('content-type') || ''; return r.ok && !/text\/html/.test(ct); }   // an SPA fallback page (html) also means "not there"
  catch { return true; /* cannot check: let the engine try */ }
  finally { ctl.abort(); }
}
async function checkFiles() {
  for (const f of ['worker.min.js', 'eng.traineddata']) if (!(await exists(f))) throw new Error(`The reading engine is not in this version of the app (${f} is missing)`);
}

/** Scans a receipt picture and returns the bank, amount, reference and date it found. Stops as soon as bank, amount and reference are all found.
 *  Throws an Error with a plain reason if the engine cannot start or takes too long. */
export async function scanReceipt(picked: Blob, onProgress?: (p: number) => void): Promise<ScanResult> {
  const report = (p: number) => onProgress?.(Math.max(0, Math.min(1, p)));
  const run = async () => {
    report(0.02); await checkFiles(); report(0.05);
    const { createWorker } = await import('tesseract.js');
    let pass = -1;
    const worker = await withTimeout(createWorker('eng', 1, {
      workerPath: `${BASE}/worker.min.js`, corePath: BASE, langPath: BASE, gzip: false, workerBlobURL: false, cacheMethod: 'none',
      logger: (m: any) => {
        if (pass < 0) {   // starting up: core -> language data -> ready
          const s = String(m.status || ''), q = typeof m.progress === 'number' ? m.progress : 0;
          if (/core/.test(s)) report(0.05 + 0.07 * q); else if (/language|traineddata/.test(s)) report(0.12 + 0.13 * q); else if (/initializ/.test(s)) report(0.25 + 0.05 * q);
        } else if (m.status === 'recognizing text') report(START_SHARE + (1 - START_SHARE) * (pass + m.progress) / PASSES.length);
      },
    } as any), START_MS, 'Starting the reading engine');
    report(START_SHARE);
    let found: ParsedReceipt = {}; let focus: Box | undefined;
    try {
      for (pass = 0; pass < PASSES.length; pass++) {
        const [side, boost, psm] = PASSES[pass];
        report(START_SHARE + (1 - START_SHARE) * pass / PASSES.length);
        await worker.setParameters({ tessedit_pageseg_mode: psm } as any);
        const shrunk = await shrinkImage(picked, side, 0.92, boost, true);
        const { data } = await withTimeout(worker.recognize(shrunk), PASS_MS, 'Reading the picture');
        const got = parseReceipt(data.text || '');
        found = mergeReceipts(found, got);
        if (!focus) {   // remember where the reference and date sit, so the preview can zoom there
          const b = findFocusBox(((data as any).lines ?? []) as any, got);
          if (b) { const { w, h } = await imageSize(shrunk); focus = { x: b.x0 / w, y: b.y0 / h, w: (b.x1 - b.x0) / w, h: (b.y1 - b.y0) / h }; }
        }
        if (receiptComplete(found)) break;
      }
      report(1);
    } finally { try { await worker.terminate(); } catch { /* ignore */ } }
    return { ...found, focus };
  };
  return withTimeout(run(), TOTAL_MS, 'Reading the receipt');
}
