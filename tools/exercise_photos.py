"""Download the exercise photos listed in tools/exercise_photos.json from Pexels
into img/exercises-src/ (not committed). Skips photos already there; pass
--force to download them again. Then run
python tools/build_recipe_images.py exercises to make the files the app loads.
Usage, from the project folder: python tools/exercise_photos.py [--force] [id ...]"""
import json, os, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'img', 'exercises-src')
# Earlier photos for an exercise are moved here rather than deleted.
OLD = os.path.join(SRC, 'old')
URL = 'https://images.pexels.com/photos/{0}/pexels-photo-{0}.jpeg?auto=compress&cs=tinysrgb&w=1600'

args = sys.argv[1:]
force = '--force' in args
only = {a for a in args if not a.startswith('--')}
with open(os.path.join(ROOT, 'tools', 'exercise_photos.json'), encoding='utf-8') as f:
    photos = {k: v for k, v in json.load(f).items() if not k.startswith('_')}
unknown = only - photos.keys()
if unknown:
    sys.exit('not in tools/exercise_photos.json: ' + ', '.join(sorted(unknown)))
os.makedirs(SRC, exist_ok=True)


def retire(eid, keep):
    """Move any other source file for this exercise out of the way."""
    for ext in ('.png', '.jpg', '.jpeg', '.webp'):
        path = os.path.join(SRC, eid + ext)
        if path != keep and os.path.exists(path):
            os.makedirs(OLD, exist_ok=True)
            os.replace(path, os.path.join(OLD, eid + ext))


todo = [k for k in photos if not only or k in only]
for i, eid in enumerate(todo, 1):
    out = os.path.join(SRC, eid + '.jpg')
    retire(eid, out)
    if os.path.exists(out) and not force:
        continue
    req = urllib.request.Request(URL.format(photos[eid]['pexels']), headers={'User-Agent': 'exercise-photos/2.0'})
    with urllib.request.urlopen(req, timeout=60) as r:
        data = r.read()
    if len(data) < 20000:
        sys.exit(f'{eid}: only {len(data)} bytes, not a photo')
    with open(out, 'wb') as f:
        f.write(data)
    print(f'[{i}/{len(todo)}] {eid} {len(data) // 1024} KB', flush=True)
print('done')
