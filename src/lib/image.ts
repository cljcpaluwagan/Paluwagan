/** Shrinks a picked image so it is small enough to store (logo ~320px PNG keeps transparency, background ~960px JPEG). */
export function fileToDataUrl(file: File, maxSide: number, mime: 'image/png' | 'image/jpeg', quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const g = c.getContext('2d'); if (!g) { reject(new Error('Image not supported')); return; }
      if (mime === 'image/jpeg') { g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); }
      g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); resolve(c.toDataURL(mime, quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that image')); };
    img.src = url;
  });
}

export function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('Could not read the picture')); r.readAsDataURL(b); });
}
/** Resizes a picked photo/screenshot to a JPEG blob. ocrBoost = grey + contrast, which helps text recognition. */
export function shrinkImage(file: Blob, maxSide: number, quality = 0.8, ocrBoost = false, allowUpscale = false): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = allowUpscale ? maxSide / Math.max(img.width, img.height) : Math.min(1, maxSide / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const g = c.getContext('2d'); if (!g) { reject(new Error('Image not supported')); return; }
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      if (ocrBoost) (g as any).filter = 'grayscale(1) contrast(1.35)';
      g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => (b ? resolve(b) : reject(new Error('Could not process the picture'))), 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that picture')); };
    img.src = url;
  });
}

/** Cuts one part out of a picture (box = fractions of the picture) and returns it as a JPEG blob. Padding is added so the text is not touched by the edge. */
export function cropImage(file: Blob, box: { x: number; y: number; w: number; h: number }, targetWidth = 900, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const W = img.naturalWidth, H = img.naturalHeight;
      const padX = Math.max(box.h * H * 0.8, W * 0.03), padY = Math.max(box.h * H * 0.8, H * 0.01);   // breathing room around the text
      const sx = Math.max(0, box.x * W - padX), sy = Math.max(0, box.y * H - padY);
      const sw = Math.min(W - sx, box.w * W + padX * 2), sh = Math.min(H - sy, box.h * H + padY * 2);
      const k = Math.min(3, targetWidth / sw);
      const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
      const g = c.getContext('2d'); if (!g) { URL.revokeObjectURL(url); reject(new Error('Image not supported')); return; }
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => (b ? resolve(b) : reject(new Error('Could not crop the picture'))), 'image/jpeg', quality);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that picture')); };
    img.src = url;
  });
}
/** Width and height of a picture. */
export function imageSize(file: Blob): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve({ w: img.naturalWidth, h: img.naturalHeight }); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that picture')); };
    img.src = url;
  });
}
