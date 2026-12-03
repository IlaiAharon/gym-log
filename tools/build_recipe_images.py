"""Turn the full-size photos in img/recipes-src/ (not committed) into the
files the app loads: img/recipes/{id}.webp at 800x450 and
img/recipes/thumb/{id}.webp at 160x160. Needs Pillow.
Pass "exercises" to do the same for img/exercises-src/ -> img/exercises/; the
crops then centre on each photo's focus from tools/exercise_photos.json.
Usage, from the project folder: python tools/build_recipe_images.py [exercises] [id ...]"""
import json, os, sys
from PIL import Image

KIND = sys.argv[1] if len(sys.argv) > 1 else 'recipes'
ONLY = set(sys.argv[2:])
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'img', KIND + '-src')
OUT = os.path.join(ROOT, 'img', KIND)
THUMB = os.path.join(OUT, 'thumb')
os.makedirs(THUMB, exist_ok=True)

FOCUS = {}
if KIND == 'exercises':
    with open(os.path.join(ROOT, 'tools', 'exercise_photos.json'), encoding='utf-8') as f:
        FOCUS = {k: v['focus'] for k, v in json.load(f).items() if isinstance(v, dict) and 'focus' in v}


def cover(im, w, h, focus=(0.5, 0.5)):
    """Scale and crop to exactly w x h, centred on focus (fractions across and
    down) as far as the edges allow."""
    scale = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    left = min(max(round(im.width * focus[0] - w / 2), 0), im.width - w)
    top = min(max(round(im.height * focus[1] - h / 2), 0), im.height - h)
    return im.crop((left, top, left + w, top + h))


for name in sorted(os.listdir(SRC)):
    rid, ext = os.path.splitext(name)
    if ext.lower() not in ('.png', '.jpg', '.jpeg', '.webp') or (ONLY and rid not in ONLY):
        continue
    im = Image.open(os.path.join(SRC, name)).convert('RGB')
    focus = FOCUS.get(rid, (0.5, 0.5))
    cover(im, 800, 450, focus).save(os.path.join(OUT, rid + '.webp'), 'WEBP', quality=74, method=6)
    cover(im, 160, 160, focus).save(os.path.join(THUMB, rid + '.webp'), 'WEBP', quality=72, method=6)
    print(rid)
