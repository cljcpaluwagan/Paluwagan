export const APP_ROLE = __APP_ROLE__;
export const IS_ADMIN = APP_ROLE === 'admin';
export const APP_NAME = IS_ADMIN ? 'EatMate Admin' : 'EatMate Bollima';
export const APP_VERSION = __APP_VERSION__;   // from package.json at build time
/** Hard ceiling for photos picked from the phone camera/gallery BEFORE compression. */
export const RAW_PICK_LIMIT_MB = 25;
export const FALLBACK_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB) || 3;
