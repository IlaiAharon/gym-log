"""Generate exercise photos with the free FLUX.1-schnell demo on Hugging Face,
the same way tools/recipe_photos.py makes the recipe photos.
Skips exercises that already have a photo in OUT. Then run
python tools/build_recipe_images.py exercises to make the files the app loads.
Usage, from the project folder: python tools/exercise_photos.py img/exercises-src [id ...]"""
import json, os, re, sys, time, urllib.request, urllib.error

OUT = sys.argv[1]
ONLY = set(sys.argv[2:])
os.makedirs(OUT, exist_ok=True)
SCENE = ('Three-quarter view, the whole body and the equipment in frame, in a modern gym with dark charcoal walls and a black rubber floor, '
         'moody soft lighting with a gentle rim light, shallow depth of field.')
TAIL = 'Realistic professional sports photography, correct anatomy, natural proportions, good form. No text, no logos, no watermark, no mirrors.'
M = 'a fit man in a plain dark t-shirt and shorts'
W = 'a fit woman in a plain dark tank top and leggings'

P = {
  # chest
  'bench-press': f'{M} lying on his back on a flat bench under a bench press rack, both arms pointing straight up holding a loaded barbell above his chest, the bar running side to side across the bench, feet flat on the floor',
  'incline-bench-press': f'{W} on an incline bench at 30 degrees pressing a loaded barbell above her upper chest in a rack',
  'db-bench-press': f'{M} lying on a flat bench pressing two dumbbells up over his chest, arms nearly straight',
  'incline-db-press': f'{W} on an incline bench pressing two dumbbells above her upper chest',
  'chest-fly': f'{M} lying on a flat bench doing a dumbbell fly, arms open wide with a slight bend at the elbows, dumbbells level with his chest',
  'cable-crossover': f'{W} standing between two cable towers in a split stance, bringing two cable handles together in front of her hips',
  'pec-deck': f'{M} sitting on a pec deck machine with his back on the pad, bringing the arm pads together in front of his chest',
  'machine-chest-press': f'{W} sitting on a chest press machine pushing the handles forward, arms nearly straight',
  'push-up': f'{M} doing a push-up on the gym floor, body in a straight line, chest just above the floor',
  'chest-dips': f'{M} on parallel dip bars leaning his body forward, elbows bent, lowering into a dip',
  # back
  'deadlift': f'{M} doing a barbell deadlift, standing halfway up with a flat back, the loaded bar at knee height close to his legs',
  'pull-up': f'{M} doing a pull-up on a bar, hands wider than shoulders, chin above the bar',
  'chin-up': f'{W} doing a chin-up on a bar with palms facing her, chin above the bar',
  'lat-pulldown': f'{W} sitting at a lat pulldown machine pulling the wide bar down to her upper chest, leaning back slightly',
  'barbell-row': f'{M} bent over at the hips about 45 degrees with a flat back, rowing a loaded barbell to his lower ribs',
  'db-row': f'{M} with one knee and one hand on a flat bench, rowing a dumbbell up to his hip with the other hand',
  'seated-cable-row': f'{W} sitting at a seated cable row machine, feet on the platform, pulling a V handle to her stomach with her chest up',
  't-bar-row': f'{M} standing over a landmine T-bar row, bent at the hips with a flat back, pulling the handle to his chest',
  'chest-supported-row': f'{W} lying face down on an incline bench rowing two dumbbells up beside her ribs',
  'back-extension': f'{M} on a 45 degree back extension bench, arms crossed on his chest, body straight in line with his legs',
  'shrug': f'{M} standing tall holding heavy dumbbells at his sides, shoulders shrugged up towards his ears',
  # shoulders
  'overhead-press': f'{M} standing pressing a loaded barbell straight overhead, arms fully extended, in a squat rack',
  'db-shoulder-press': f'{W} sitting on an upright bench pressing two dumbbells overhead',
  'arnold-press': f'{M} sitting on an upright bench mid-way through an Arnold press, dumbbells at face height, palms turning outward',
  'lateral-raise': f'{W} standing doing a dumbbell lateral raise, arms out to the sides at shoulder height, front view',
  'cable-lateral-raise': f'{M} standing side-on to a cable tower raising a low cable handle out to the side to shoulder height with one arm',
  'rear-delt-fly': f'{W} bent forward at the hips with a flat back, raising two light dumbbells out to the sides',
  'face-pull': f'{M} standing at a cable tower pulling a rope attachment towards his face, elbows high, hands beside his ears',
  'front-raise': f'{W} standing raising two dumbbells straight in front of her to shoulder height',
  'upright-row': f'{M} standing pulling a barbell up along his body to chest height, elbows leading',
  # arms
  'barbell-curl': f'{M} standing curling a barbell up to his shoulders, elbows at his sides',
  'db-curl': f'{W} standing curling two dumbbells, palms facing up, elbows at her sides',
  'hammer-curl': f'{M} standing doing a hammer curl, a dumbbell in each hand with palms facing in, one dumbbell curled up',
  'preacher-curl': f'{W} sitting at a preacher curl bench, the backs of her arms on the pad, curling an EZ bar',
  'incline-db-curl': f'{M} sitting back on an incline bench at 45 degrees, arms hanging, curling two dumbbells',
  'cable-curl': f'{W} standing facing a low cable pulley curling a straight bar attachment up to her shoulders',
  'triceps-pushdown': f'{M} standing at a high cable pulley pushing a rope attachment down until his arms are straight, elbows at his sides',
  'skull-crusher': f'{M} lying on a flat bench lowering an EZ bar towards his forehead with bent elbows, upper arms vertical',
  'overhead-triceps-extension': f'{W} sitting on an upright bench holding one dumbbell with both hands behind her head, elbows pointing up',
  'close-grip-bench': f'{M} lying on a flat bench pressing a barbell with a shoulder-width grip, elbows close to his body',
  'dips': f'{W} on parallel dip bars with an upright body, elbows bent at 90 degrees',
  # legs
  'squat': f'{M} doing a barbell back squat in a squat rack, hips just below knee level, bar on his upper back, chest up',
  'front-squat': f'{W} doing a barbell front squat, bar resting on the front of her shoulders, elbows high, deep squat',
  'goblet-squat': f'{W} doing a goblet squat holding one dumbbell upright at her chest, deep squat, elbows inside her knees',
  'leg-press': f'{M} sitting in a 45 degree leg press machine, feet on the platform, knees bent at 90 degrees',
  'hack-squat': f'{W} on a hack squat machine, back against the pad, squatting down deep',
  'rdl': f'{W} doing a Romanian deadlift with a barbell, hips pushed back, flat back, bar at mid-shin, knees slightly bent',
  'walking-lunge': f'{M} doing a walking lunge holding dumbbells at his sides, back knee near the floor',
  'bulgarian-split-squat': f'{W} doing a Bulgarian split squat, back foot on a bench, holding dumbbells, front thigh level with the floor',
  'step-up': f'{M} stepping up onto a plyo box holding dumbbells at his sides, one foot on the box',
  'leg-extension': f'{W} sitting on a leg extension machine with her legs straight, lifting the pad',
  'leg-curl': f'{M} lying face down on a lying leg curl machine, curling the pad towards his bum',
  'hip-thrust': f'{W} doing a barbell hip thrust, upper back on a bench, padded bar across her hips, body flat from shoulders to knees',
  'glute-bridge': f'{W} lying on a mat doing a glute bridge, hips lifted, body straight from shoulders to knees',
  'cable-kickback': f'{W} facing a cable tower with an ankle strap on a low pulley, kicking one straight leg back behind her',
  'calf-raise': f'{M} on a standing calf raise machine, up on his toes, shoulders under the pads',
  'seated-calf-raise': f'{M} sitting on a seated calf raise machine, pad on his thighs, up on the balls of his feet',
  # core
  'plank': f'{W} holding a forearm plank on a mat, body straight from head to heels',
  'side-plank': f'{M} holding a side plank on one forearm on a mat, hips lifted, body straight',
  'hanging-leg-raise': f'{M} hanging from a pull-up bar with straight legs raised level with his hips',
  'cable-crunch': f'{W} kneeling facing a high cable pulley holding a rope beside her head, crunching her chest towards her knees',
  'ab-wheel': f'{M} kneeling on a mat rolling an ab wheel forward, arms extended, back flat',
  'dead-bug': f'{W} lying on her back on a mat doing a dead bug, one arm and the opposite leg extended low, the other arm and leg up',
  'russian-twist': f'{M} sitting on a mat leaning back with feet off the floor, holding a weight plate and turning to one side',
  'crunch': f'{W} lying on a mat doing a crunch, knees bent, shoulders curled off the floor, hands lightly behind her head',
}

API = 'https://black-forest-labs-flux-1-schnell.hf.space/gradio_api'

def hf_token():
    if os.environ.get('HF_TOKEN'):
        return os.environ['HF_TOKEN'].strip()
    path = os.path.join(os.path.expanduser('~'), '.cache', 'huggingface', 'token')
    if os.path.exists(path):
        with open(path, encoding='utf-8-sig') as f:
            return f.read().strip()
    return ''

STEPS = int(os.environ.get('STEPS', '8'))
TOKEN = hf_token()
AUTH = {'Authorization': 'Bearer ' + TOKEN} if TOKEN else {}
print('signed in to Hugging Face' if TOKEN else 'no Hugging Face token: anonymous quota', flush=True)

def fetch(eid, subject, seed):
    prompt = f'Fitness photograph for a workout app: {subject}. {SCENE} {TAIL}'
    body = json.dumps({'data': [prompt, seed, False, 1280, 720, STEPS]}).encode()
    req = urllib.request.Request(API + '/call/infer', data=body, headers={'Content-Type': 'application/json', 'User-Agent': 'exercise-photos/1.0', **AUTH})
    with urllib.request.urlopen(req, timeout=60) as r:
        event = json.load(r)['event_id']
    with urllib.request.urlopen(urllib.request.Request(API + '/call/infer/' + event, headers=AUTH), timeout=300) as r:
        stream = r.read().decode('utf-8', 'replace')
    m = re.search(r'event: complete\s*data: (.*)', stream)
    if not m:
        raise RuntimeError('no image: ' + ' '.join(stream[-300:].split()))
    url = json.loads(m.group(1))[0]['url']
    with urllib.request.urlopen(urllib.request.Request(url, headers=AUTH), timeout=60) as r:
        data = r.read()
    if len(data) < 20000:
        raise RuntimeError(f'too small: {len(data)} bytes')
    with open(os.path.join(OUT, eid + '.webp'), 'wb') as f:
        f.write(data)
    return len(data)

def have(eid):
    return any(os.path.exists(os.path.join(OUT, eid + e)) for e in ('.png', '.jpg', '.webp'))

todo = [k for k in P if (not ONLY or k in ONLY) and not have(k)]
print(f'{len(todo)} to make', flush=True)
# The anonymous quota runs out after a few photos and comes back later, so keep
# waiting (up to an hour per photo) rather than giving up.
for i, eid in enumerate(todo):
    for attempt in range(14):
        try:
            n = fetch(eid, P[eid], seed=7 + attempt)
            print(f'[{i + 1}/{len(todo)}] {eid} ok {n // 1024} KB', flush=True)
            break
        except urllib.error.HTTPError as e:
            wait = int(e.headers.get('Retry-After') or 60) + 5
            print(f'  {eid}: HTTP {e.code}, waiting {wait}s', flush=True)
            time.sleep(wait)
        except Exception as e:
            wait = min(300, 60 * (attempt + 1))
            print(f'  {eid}: {e}, waiting {wait}s', flush=True)
            time.sleep(wait)
    else:
        print(f'[{i + 1}/{len(todo)}] {eid} FAILED', flush=True)
    time.sleep(3)
print('done', flush=True)
