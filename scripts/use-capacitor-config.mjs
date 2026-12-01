// Capacitor 7 reads only capacitor.config.ts (the CLI has no --config option).
// Usage: node scripts/use-capacitor-config.mjs client|admin
import { copyFileSync, existsSync } from 'node:fs';
const app = process.argv[2];
const src = `capacitor.${app}.config.ts`;
if (!['client', 'admin'].includes(app) || !existsSync(src)) {
  console.error(`Usage: node scripts/use-capacitor-config.mjs client|admin (needs ${src})`);
  process.exit(1);
}
copyFileSync(src, 'capacitor.config.ts');
console.log(`capacitor.config.ts now uses ${src}`);
