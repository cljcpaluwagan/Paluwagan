"""Gives each APK its own launcher icon + splash (black/gold logo). Usage: python3 scripts/make-android-icons.py client|admin
Why this is more than "replace the PNGs": Capacitor's template uses an ADAPTIVE icon whose layers are vector drawables
(the blue X). Android 8+ ignores the PNGs and draws those vectors, so we OWN the icon resources instead:
  * create every density of ic_launcher / ic_launcher_round / eatmate_fg (PNG)
  * rewrite mipmap-anydpi-v26/ic_launcher(.round).xml to point at our own layers
Admin icons carry a gold ADMIN ribbon so the two apps are easy to tell apart. Package id / manifest are NOT touched."""
import os, sys
from PIL import Image, ImageDraw, ImageFont

APP = sys.argv[1] if len(sys.argv) > 1 else 'client'
RES = os.environ.get('RES_DIR', 'android/app/src/main/res')
LOGO = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'logo.png')).convert('RGBA')
BLACK, GOLD = (242, 107, 29, 255), (43, 20, 8, 255)   # names are historical: BLACK = icon/splash background (brand orange), GOLD = ADMIN ribbon (dark chocolate)
ADMIN = APP == 'admin'

def logo_at(px): return LOGO.resize((px, px), Image.LANCZOS)
def font(px):
    try: return ImageFont.load_default(size=px)
    except TypeError: return ImageFont.load_default()

def ribbon(c, x0, x1, y, h):
    d = ImageDraw.Draw(c); d.rounded_rectangle((x0, y, x1, y + h), radius=h // 2, fill=GOLD)
    d.text(((x0 + x1) // 2, y + h // 2), 'ADMIN', fill=(255, 255, 255, 255), font=font(int(h * .66)), anchor='mm')

def foreground(size):   # adaptive layer: artwork must stay inside the centre 66% (the rest can be cropped by the launcher mask)
    c = Image.new('RGBA', (size, size), (0, 0, 0, 0)); d = int(size * (0.50 if ADMIN else 0.64))
    c.alpha_composite(logo_at(d), ((size - d) // 2, (size - d) // 2 - (int(size * .055) if ADMIN else 0)))
    if ADMIN: ribbon(c, int(size * .31), int(size * .69), int(size * .685), int(size * .10))
    return c

def legacy(size, round_):  # pre-Android-8 icon (and fallback)
    c = Image.new('RGBA', (size, size), BLACK); d = int(size * ((0.74 if round_ else 0.84) * (0.8 if ADMIN else 1)))
    c.alpha_composite(logo_at(d), ((size - d) // 2, (size - d) // 2 - (int(size * .06) if ADMIN else 0)))
    if ADMIN: ribbon(c, int(size * .22), int(size * .78), int(size * .72), int(size * .15))
    if round_:
        m = Image.new('L', (size * 4, size * 4), 0); ImageDraw.Draw(m).ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255); c.putalpha(m.resize((size, size), Image.LANCZOS))
    return c

def splash(w, h):
    c = Image.new('RGB', (w, h), BLACK[:3]); d = int(min(w, h) * 0.42)
    c.paste(logo_at(d), ((w - d) // 2, (h - d) // 2), logo_at(d)); return c

LEGACY = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
ADAPT = {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}
n = 0
for dens in LEGACY:
    d = os.path.join(RES, f'mipmap-{dens}'); os.makedirs(d, exist_ok=True)
    legacy(LEGACY[dens], False).save(os.path.join(d, 'ic_launcher.png')); legacy(LEGACY[dens], True).save(os.path.join(d, 'ic_launcher_round.png'))
    foreground(ADAPT[dens]).save(os.path.join(d, 'eatmate_fg.png')); n += 3

ADAPTIVE = '<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@color/eatmate_icon_bg"/>\n    <foreground android:drawable="@mipmap/eatmate_fg"/>\n</adaptive-icon>\n'
for folder in ('mipmap-anydpi-v26', 'mipmap-anydpi-v33'):   # v33 can also exist (themed icon); both must point at OUR layers
    d = os.path.join(RES, folder); os.makedirs(d, exist_ok=True)
    for name in ('ic_launcher.xml', 'ic_launcher_round.xml'): open(os.path.join(d, name), 'w').write(ADAPTIVE)
os.makedirs(os.path.join(RES, 'values'), exist_ok=True)
open(os.path.join(RES, 'values', 'eatmate_icon_colors.xml'), 'w').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="eatmate_icon_bg">#F26B1D</color>\n</resources>\n')

for root, _, files in os.walk(RES):     # splash images created by the Capacitor template
    for f in files:
        if f == 'splash.png':
            p = os.path.join(root, f); w, h = Image.open(p).size; splash(w, h).save(p); n += 1
print(f'[{APP}] launcher icons written ({n} image files)')

# Also apply the native Android tweaks (autofill off). Done here because the CI workflow always runs this script right after `cap add android`.
import subprocess, shutil
_root = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
_node = shutil.which('node'); _patch = os.path.join(_root, 'scripts', 'patch-android-native.mjs')
if _node and os.path.exists(_patch):
    subprocess.run([_node, _patch], cwd=_root, check=False, env={**os.environ, 'CAPACITOR_ROOT_DIR': _root})
