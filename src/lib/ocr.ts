// Reads text from a picture ON THE PHONE (nothing is sent to any outside service). The engine files are bundled in /ocr by scripts/copy-ocr-assets.mjs.
const BASE = '/ocr';
export async function readReceiptText(img: Blob, onProgress?: (p: number) => void): Promise<string> {
  const run = async () => {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      workerPath: `${BASE}/worker.min.js`, corePath: BASE, langPath: BASE, gzip: true, workerBlobURL: false, cacheMethod: 'none',
      logger: (m: any) => { if (m.status === 'recognizing text' && onProgress) onProgress(m.progress); },
    } as any);
    try { const { data } = await worker.recognize(img); return data.text || ''; } finally { await worker.terminate(); }
  };
  return Promise.race([run(), new Promise<string>((_, rej) => setTimeout(() => rej(new Error('Reading the picture took too long')), 90000))]);
}
