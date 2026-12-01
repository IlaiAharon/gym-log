"""Build the app icons from tools/logo-source.png (violet glyph on black).

Run from the repo root:  python tools/build_icons.py
Writes:
  icons/glyph-192.png, glyph-512.png  "any" icons: the glyph on a TRANSPARENT background,
                                      filling the canvas. Android's splash screen uses these,
                                      so the glyph sits straight on the black splash with no
                                      square or frame around it. Also used for notifications.
  icons/logo-maskable-512.png         NOT in the manifest on purpose: Chrome draws a maskable icon
                                      inside a white box on the Android splash. Add it back as
                                      purpose "maskable" for a cleaner home-screen icon.
  icons/logo-apple-180.png            home-screen icon on iPhone (black, opaque)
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


def render(size, fit, transparent=False):
    """fit(gw, gh, size) -> scale factor for the glyph."""
    s = fit(gw, gh, size)
    w, h = max(1, round(gw * s)), max(1, round(gh * s))
    a = glyph_alpha.resize((w, h), Image.LANCZOS)
    pos = ((size - w) // 2, (size - h) // 2)
    if transparent:
        # Solid violet everywhere, shape carried only by alpha, so edges don't darken.
        mask = Image.new("L", (size, size), 0)
        mask.paste(a, pos)
        canvas = Image.new("RGBA", (size, size), VIOLET + (0,))
        canvas.putalpha(mask)
        return canvas
    canvas = Image.new("RGB", (size, size), BG)
    canvas.paste(Image.new("RGB", (w, h), VIOLET), pos, a)
    return canvas


# Splash / "any": the glyph fills almost the whole canvas height.
splash_fit = lambda w, h, size: size * 0.96 / h
# Opaque icons: glyph is ~74% of the canvas height.
opaque_fit = lambda w, h, size: size * 0.74 / h
# Maskable: keep the whole glyph inside the 80% safe circle (launchers crop to a circle/squircle).
mask_fit = lambda w, h, size: size * 0.72 / math.hypot(w, h)

render(512, splash_fit, transparent=True).save("icons/glyph-512.png", optimize=True)
render(192, splash_fit, transparent=True).save("icons/glyph-192.png", optimize=True)
render(512, mask_fit).save("icons/logo-maskable-512.png", optimize=True)
render(180, opaque_fit).save("icons/logo-apple-180.png", optimize=True)
print("glyph bbox", bbox)
