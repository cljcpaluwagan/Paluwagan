"""Replaces the default Capacitor icon and splash on iOS with the Paluwagan logo.
Runs in CI after `npx cap add ios`. The App Store icon must be 1024x1024 with NO transparency, so the logo is placed on a solid background."""
import os, glob
from PIL import Image

ASSETS = os.environ.get('IOS_ASSETS', 'ios/App/App/Assets.xcassets')
LOGO = Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'assets', 'logo.png')).convert('RGBA')

def logo_at(px): return LOGO.resize((px, px), Image.LANCZOS)

icon = Image.new('RGB', (1024, 1024), (255, 255, 255)); d = 860
icon.paste(logo_at(d), ((1024 - d) // 2, (1024 - d) // 2), logo_at(d))
out = os.path.join(ASSETS, 'AppIcon.appiconset'); os.makedirs(out, exist_ok=True)
for f in glob.glob(os.path.join(out, '*.png')): os.remove(f)
icon.save(os.path.join(out, 'AppIcon-512@2x.png'))
open(os.path.join(out, 'Contents.json'), 'w').write('{"images":[{"filename":"AppIcon-512@2x.png","idiom":"universal","platform":"ios","size":"1024x1024"}],"info":{"author":"xcode","version":1}}')

splash = Image.new('RGB', (2732, 2732), (2, 10, 31)); s = 1000
splash.paste(logo_at(s), ((2732 - s) // 2, (2732 - s) // 2), logo_at(s))
sp = os.path.join(ASSETS, 'Splash.imageset'); os.makedirs(sp, exist_ok=True)
for f in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'): splash.save(os.path.join(sp, f))
print('iOS icon and splash written to', ASSETS)
