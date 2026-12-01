import { Capacitor } from '@capacitor/core';
import jsQR from 'jsqr';
import QRCode from 'qrcode';

/** Draws a clean, large QR (with the quiet border that GCash / Maya need when the picture is uploaded). Done on the phone; nothing is sent anywhere. */
export const qrDataUrl = (payload: string) => QRCode.toDataURL(payload, { errorCorrectionLevel: 'M', margin: 4, width: 800, color: { dark: '#000000', light: '#ffffff' } });

/** Reads the text inside a QR screenshot. The picture is only used here and is not kept. */
export async function decodeQrImage(file: Blob): Promise<string | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('Could not read that picture')); i.src = url; });
    for (const side of [1200, 800, 1800]) {
      const k = side / Math.max(img.width, img.height), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d', { willReadFrequently: true }); if (!g) continue;
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      const r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
      if (r?.data) return r.data;
    }
    return null;
  } finally { URL.revokeObjectURL(url); }
}

/** Gives the customer the QR picture. In the app it opens the phone's share sheet (Save to Gallery / Files / open in GCash); in a browser it downloads. */
export async function saveQr(dataUrl: string, name: string): Promise<void> {
  const file = `${name.replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 40) || 'payment-qr'}.png`;
  if (Capacitor.isNativePlatform()) {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const w = await Filesystem.writeFile({ path: file, data: dataUrl.split(',')[1], directory: Directory.Cache });
    await Share.share({ title: 'Payment QR', files: [w.uri], dialogTitle: 'Save or open the QR' });
    return;
  }
  const a = document.createElement('a'); a.href = dataUrl; a.download = file; document.body.appendChild(a); a.click(); a.remove();
}
