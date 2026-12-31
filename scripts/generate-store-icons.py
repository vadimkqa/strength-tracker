"""Export iOS and Android icons and splash art from branding/st-dumbbell-master.png.

Stores and launchers add their own rounded mask, so only the monogram is used, without the
glowing frame. Needs Pillow; the app and CI use the committed files.
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
IOS = ROOT / 'ios/App/App/Assets.xcassets'
RES = ROOT / 'android/app/src/main/res'
BLACK, GRAPHITE = (5, 2, 12), (16, 17, 20)

crop = Image.open(ROOT / 'branding/st-dumbbell-master.png').convert('RGB').crop((150, 340, 1104, 920))
# The brightest channel is the coverage of the purple mark on near-black.
r, g, b = crop.split()
light = ImageChops.lighter(ImageChops.lighter(r, g), b)
alpha = light.point(lambda v: 0 if v < 40 else min(255, int((v - 40) * 255 / 150)))
mark = crop.copy()
mark.putalpha(alpha)
mark = mark.crop(alpha.getbbox())


def art(size, share, background=None):
    """The mark at `share` of the width, centred, on `background` or transparent."""
    image = Image.new('RGBA', (size, size), (*background, 255) if background else (0, 0, 0, 0))
    width = round(size * share)
    scaled = mark.resize((width, round(width * mark.height / mark.width)), Image.LANCZOS)
    at = ((size - scaled.width) // 2, (size - scaled.height) // 2)
    if background:
        glow = Image.new('RGBA', image.size, (0, 0, 0, 0))
        glow.paste((139, 60, 255, 120), at, scaled.getchannel('A'))
        image.alpha_composite(glow.filter(ImageFilter.GaussianBlur(size * 0.03)))
    image.alpha_composite(scaled, at)
    return image


def save(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)


# App Store icons must be opaque.
save(art(1024, 0.8, BLACK).convert('RGB'), IOS / 'AppIcon.appiconset/AppIcon-512@2x.png')
splash = art(2732, 0.24, GRAPHITE).convert('RGB').quantize(128)
for name in ('splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png'):
    save(splash, IOS / 'Splash.imageset' / name)
save(art(1200, 0.4, GRAPHITE).convert('RGB').quantize(128), RES / 'drawable/splash.png')
for density, scale in {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}.items():
    folder = RES / f'mipmap-{density}'
    # Adaptive foreground: 108dp canvas whose middle 66dp is always visible.
    save(art(round(108 * scale), 0.56), folder / 'ic_launcher_foreground.png')
    for name in ('ic_launcher.png', 'ic_launcher_round.png'):
        save(art(round(48 * scale), 0.78, BLACK), folder / name)
save(art(512, 0.8, BLACK).convert('RGB'), ROOT / 'store/play-icon-512.png')
