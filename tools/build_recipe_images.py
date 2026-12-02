"""Turn the full-size photos in img/recipes-src/ (not committed) into the
files the app loads: img/recipes/{id}.webp at 800x450 and
img/recipes/thumb/{id}.webp at 160x160. Needs Pillow.
Pass "exercises" to do the same for img/exercises-src/ -> img/exercises/.
Usage, from the project folder: python tools/build_recipe_images.py [exercises]"""
import os, sys
from PIL import Image

KIND = sys.argv[1] if len(sys.argv) > 1 else 'recipes'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'img', KIND + '-src')
OUT = os.path.join(ROOT, 'img', KIND)
THUMB = os.path.join(OUT, 'thumb')
os.makedirs(THUMB, exist_ok=True)


def cover(im, w, h):
    """Scale and centre-crop to exactly w x h."""
    scale = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    left, top = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((left, top, left + w, top + h))


for name in sorted(os.listdir(SRC)):
    rid, ext = os.path.splitext(name)
    if ext.lower() not in ('.png', '.jpg', '.jpeg', '.webp'):
        continue
    im = Image.open(os.path.join(SRC, name)).convert('RGB')
    cover(im, 800, 450).save(os.path.join(OUT, rid + '.webp'), 'WEBP', quality=74, method=6)
    cover(im, 160, 160).save(os.path.join(THUMB, rid + '.webp'), 'WEBP', quality=72, method=6)
    print(rid)
