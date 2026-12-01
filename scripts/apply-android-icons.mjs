// Copies the PRE-BUILT EatMate launcher icons into the generated Android project. Pure Node, no Python/Pillow needed.
// Runs automatically via Capacitor hooks (package.json: capacitor:sync:after / capacitor:add:after), so the icon is applied
// even if the GitHub workflow file is old. Safe to run repeatedly.
//   Regenerate the PNGs after a logo change:  for a in client admin; do RES_DIR=resources/android-icons/$a python3 scripts/make-android-icons.py $a; done
import { cpSync, existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = process.env.CAPACITOR_ROOT_DIR || process.cwd();
const cfgPath = join(root, 'capacitor.config.ts');
const role = existsSync(cfgPath) && readFileSync(cfgPath, 'utf8').includes('com.eatmatebollima.admin') ? 'admin' : 'client';
const res = process.env.RES_DIR || join(root, 'android', 'app', 'src', 'main', 'res');
const src = join(root, 'resources', 'android-icons', role);

if (!existsSync(res)) { console.log(`[icons] ${res} not found yet - skipping`); process.exit(0); }
if (!existsSync(src)) { console.error(`[icons] missing ${src}`); process.exit(1); }
for (const d of readdirSync(src)) cpSync(join(src, d), join(res, d), { recursive: true, force: true });
// remove the Capacitor template's vector icon layers (the blue X) so nothing can fall back to them
for (const stale of [['drawable', 'ic_launcher_background.xml'], ['drawable-v24', 'ic_launcher_foreground.xml']]) {
  const p = join(res, ...stale); if (existsSync(p)) rmSync(p);
}
console.log(`[icons] applied ${role} launcher icon to ${res}`);
