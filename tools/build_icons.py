"""Build the app icons from tools/logo-source.png (violet glyph on black).

Run from the repo root:  python tools/build_icons.py
Writes icons/logo-192.png, logo-512.png, logo-maskable-512.png, logo-apple-180.png.
When the logo changes, also rename these files (and update manifest, index.html, sw.js,
js/reminders.js) so phones fetch the new icon instead of a cached copy.
"""
import math
from PIL import Image

BG = (0, 0, 0)
VIOLET = (114, 65, 253)  # sampled from the source logo

src = Image.open("tools/logo-source.png").convert("RGB")
# Alpha from brightness, so the glyph keeps clean anti-aliased edges on any background.
alpha = src.split()[2].point(lambda v: min(255, int(v * 255 / VIOLET[2])))  # blue channel is the glyph's brightest
bbox = alpha.point(lambda v: 255 if v > 40 else 0).getbbox()
glyph_alpha = alpha.crop(bbox)
gw, gh = glyph_alpha.size


def render(size, fit):
    """fit(gw, gh, size) -> scale factor for the glyph."""
    s = fit(gw, gh, size)
    w, h = max(1, round(gw * s)), max(1, round(gh * s))
    a = glyph_alpha.resize((w, h), Image.LANCZOS)
    canvas = Image.new("RGB", (size, size), BG)
    canvas.paste(Image.new("RGB", (w, h), VIOLET), ((size - w) // 2, (size - h) // 2), a)
    return canvas


# "any" icons: glyph is ~74% of the canvas height.
any_fit = lambda w, h, size: size * 0.74 / h
# maskable: keep the whole glyph inside the 80% safe circle (launchers crop to a circle/squircle).
mask_fit = lambda w, h, size: size * 0.72 / math.hypot(w, h)

render(512, any_fit).save("icons/logo-512.png", optimize=True)
render(192, any_fit).save("icons/logo-192.png", optimize=True)
render(512, mask_fit).save("icons/logo-maskable-512.png", optimize=True)
render(180, any_fit).save("icons/logo-apple-180.png", optimize=True)
print("glyph bbox", bbox)
