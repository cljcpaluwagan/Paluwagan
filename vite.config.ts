import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const version: string = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8')).version;

// The build MODE decides which app is compiled. `__APP_ROLE__` is a compile-time
// constant, so the other app's code is tree-shaken out: the Admin APK contains no
// customer screens and the Client APK contains no admin/costing code.
/** The receipt-reading engine (OCR) is copied into the Client bundle by the build itself, so every Client APK has it. */
const ocrAssets = (outDir: string) => ({
  name: 'copy-ocr-assets', apply: 'build' as const,
  closeBundle() { try { execFileSync(process.execPath, ['scripts/copy-ocr-assets.mjs', outDir], { stdio: 'inherit' }); } catch (e) { console.warn('OCR files were not added (the app still works, receipts are typed by hand):', (e as Error).message); } },
});

export default defineConfig(({ mode }) => {
  const role = mode === 'admin' ? 'admin' : 'client';
  return {
    base: './',
    plugins: [react(), ...(role === 'client' ? [ocrAssets(`dist-${role}`)] : [])],
    define: { __APP_ROLE__: JSON.stringify(role), __APP_VERSION__: JSON.stringify(version) },
    build: { outDir: `dist-${role}`, chunkSizeWarningLimit: 900 },
  };
});
