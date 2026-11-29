// Reads text from a picture ON THE PHONE (nothing is sent to any outside service, nothing is saved). The engine files are bundled in /ocr by scripts/copy-ocr-assets.mjs.
import { shrinkImage } from './image';
import { mergeReceipts, parseReceipt, receiptComplete, type ParsedReceipt } from './receipt';

const BASE = '/ocr';
// [long side, grey+contrast, tesseract page-segmentation mode]. Phone screenshots have small print, so the picture is ENLARGED first.
const PASSES: [number, boolean, string][] = [[2400, true, '6'], [2000, false, '11'], [3000, true, '4']];

/** Scans a receipt picture and returns the bank, amount, reference and date it found. Tries up to 3 ways and stops as soon as bank, amount and reference are all found. */
export async function scanReceipt(picked: Blob, onProgress?: (p: number) => void): Promise<ParsedReceipt> {
  const run = async () => {
    const { createWorker } = await import('tesseract.js');
    let pass = 0;
    const worker = await createWorker('eng', 1, {
      workerPath: `${BASE}/worker.min.js`, corePath: BASE, langPath: BASE, gzip: true, workerBlobURL: false, cacheMethod: 'none',
      logger: (m: any) => { if (m.status === 'recognizing text' && onProgress) onProgress((pass + m.progress) / PASSES.length); },
    } as any);
    let found: ParsedReceipt = {};
    try {
      for (; pass < PASSES.length; pass++) {
        const [side, boost, psm] = PASSES[pass];
        try {
          await worker.setParameters({ tessedit_pageseg_mode: psm } as any);
          const { data } = await worker.recognize(await shrinkImage(picked, side, 0.92, boost, true));
          found = mergeReceipts(found, parseReceipt(data.text || ''));
        } catch { /* try the next way */ }
        if (receiptComplete(found)) break;
      }
      onProgress?.(1);
    } finally { await worker.terminate(); }
    return found;
  };
  return Promise.race([run(), new Promise<ParsedReceipt>((_, rej) => setTimeout(() => rej(new Error('Reading the picture took too long')), 120000))]);
}
