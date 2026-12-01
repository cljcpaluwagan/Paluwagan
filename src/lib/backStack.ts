// Phone BACK button support (works in the Android WebView and in browsers) with no native plugin.
// Every popup / sub-screen registers a "layer". Opening a layer pushes one browser-history entry; pressing BACK pops it and closes
// the TOPMOST layer only, so back always returns to the previous selection/screen. With no layer open, BACK exits the app as usual.
import { useEffect, useRef } from 'react';

interface Layer { id: number; close: () => void }
const stack: Layer[] = [];
let seq = 0; let skip = 0; let bound = false;
// Inside the Android app the native BACK button calls window.__eatmateBack() (see scripts/patch-android-native.mjs); the browser history is not used there.
const isNative = () => { try { return !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(); } catch { return false; } };
if (typeof window !== 'undefined') (window as unknown as { __eatmateBack?: () => boolean }).__eatmateBack = () => { const top = stack.pop(); if (!top) return false; top.close(); return true; };

function onPop() {
  if (skip > 0) { skip--; return; }          // this pop was caused by us closing a layer from the UI
  const top = stack.pop();
  top?.close();
}

/** While `open` is true, the phone's BACK button calls `close` (once per layer, topmost first). */
export function useBackClose(open: boolean, close: () => void) {
  const ref = useRef(close); ref.current = close;
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const native = isNative();
    if (!native && !bound) { window.addEventListener('popstate', onPop); bound = true; }
    const layer: Layer = { id: ++seq, close: () => ref.current() };
    stack.push(layer); if (!native) window.history.pushState({ eatmateLayer: layer.id }, '');
    return () => {
      const i = stack.indexOf(layer);
      if (i >= 0) { stack.splice(i, 1); if (!native) { skip++; window.history.back(); } }   // closed from the UI: drop its layer (and its history entry in a browser)
    };
  }, [open]);
}
