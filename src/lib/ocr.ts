// Reads text from a picture ON THE PHONE (nothing is sent to any outside service, nothing is saved). The engine files are bundled in /ocr by scripts/copy-ocr-assets.mjs.
import { imageSize, shrinkImage } from './image';
import { findFocusBox, mergeReceipts, parseReceipt, receiptComplete, type Box, type ParsedReceipt } from './receipt';

export interface ScanResult extends ParsedReceipt { focus?: Box }   // focus = where the Reference number and the date are, as fractions of the picture

const BASE = '/ocr';
// [long side, grey+contrast, tesseract page-segmentation mode]. Phone screenshots have small print, so the picture is ENLARGED first.
const PASSES: [number, boolean, string][] = [[2400, true, '6'], [2000, false, '11'], [3000, true, '4']];

/** Scans a receipt picture and returns the bank, amount, reference and date it found. Tries up to 3 ways and stops as soon as bank, amount and reference are all found. */
export async function scanReceipt(picked: Blob, onProgress?: (p: number) => void): Promise<ScanResult> {
  const run = async () => {
    const { createWorker } = await import('tesseract.js');
    let pass = 0;
    const worker = await createWorker('eng', 1, {
      workerPath: `${BASE}/worker.min.js`, corePath: BASE, langPath: BASE, gzip: true, workerBlobURL: false, cacheMethod: 'none',
      logger: (m: any) => { if (m.status === 'recognizing text' && onProgress) onProgress((pass + m.progress) / PASSES.length); },
    } as any);
    let found: ParsedReceipt = {}; let focus: Box | undefined;
    try {
      for (; pass < PASSES.length; pass++) {
        const [side, boost, psm] = PASSES[pass];
        try {
          await worker.setParameters({ tessedit_pageseg_mode: psm } as any);
          const shrunk = await shrinkImage(picked, side, 0.92, boost, true);
          const { data } = await worker.recognize(shrunk);
          const got = parseReceipt(data.text || '');
          found = mergeReceipts(found, got);
          if (!focus) {   // remember where the reference and date sit, so the preview can zoom there
            const b = findFocusBox(((data as any).lines ?? []) as any, got);
            if (b) { const { w, h } = await imageSize(shrunk); focus = { x: b.x0 / w, y: b.y0 / h, w: (b.x1 - b.x0) / w, h: (b.y1 - b.y0) / h }; }
          }
        } catch { /* try the next way */ }
        if (receiptComplete(found)) break;
      }
      onProgress?.(1);
    } finally { await worker.terminate(); }
    return { ...found, focus };
  };
  return Promise.race([run(), new Promise<ScanResult>((_, rej) => setTimeout(() => rej(new Error('Reading the picture took too long')), 120000))]);
}
