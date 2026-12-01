"""Generate recipe photos with the free FLUX.1-schnell demo on Hugging Face.
Skips recipes that already have a photo in OUT. Usage, from the project folder: python tools/recipe_photos.py img/recipes-src [id ...]"""
import json, os, re, sys, time, urllib.parse, urllib.request, urllib.error

OUT = sys.argv[1]
ONLY = set(sys.argv[2:])
ANGLE = 'Shot at a 45-degree angle on a dark charcoal stone surface, soft natural window light from the left, shallow depth of field.'
TOP = 'Shot from directly above on a dark charcoal stone surface, soft natural window light from the left.'
TAIL = 'Realistic home cooking, appetising professional food photography. No text, no hands, no logos, no watermark.'

P = {
  # breakfast
  'breakfast-burritos': ('two turkey breakfast burritos on a plate, one cut in half showing scrambled eggs, browned turkey mince, peppers and melted cheese inside a toasted tortilla, a small bowl of salsa beside them', ANGLE),
  'banana-protein-pancakes': ('a stack of small golden banana pancakes on a plate, topped with banana slices, blueberries and a drizzle of maple syrup', ANGLE),
  'avocado-egg-toast': ('two slices of toasted sourdough with smashed avocado, each topped with a poached egg with a runny yolk, chilli flakes and black pepper, on a plate', ANGLE),
  'shakshuka': ('shakshuka in a black cast-iron pan, eggs poached in a rich red tomato and pepper sauce, sprinkled with parsley and crumbled feta, crusty bread beside the pan', TOP),
  'smoked-salmon-bagel': ('an open toasted bagel with cream cheese, slices of smoked salmon, thin red onion, capers and dill, a lemon wedge beside it, on a plate', ANGLE),
  'chocolate-baked-oats': ('chocolate baked oats in a small round white ceramic baking dish, cake-like brown top with a melted swirl of peanut butter and a few chocolate chips, a spoon beside it', ANGLE),
  'tofu-scramble': ('golden yellow tofu scramble with spinach and cherry tomatoes piled on two slices of dark rye bread, on a plate', ANGLE),
  'egg-muffins': ('baked egg muffins, golden and puffed, with visible pieces of red pepper, spinach and ham, two on a small plate and more on a wire rack behind', ANGLE),
  'protein-french-toast': ('two slices of golden French toast on a plate, dusted with cinnamon, topped with a spoon of Greek yogurt, strawberries and blueberries', ANGLE),
  # lunch
  'chicken-burrito-bowl': ('a chicken burrito bowl: sliced grilled chicken, rice, black beans, sweetcorn, pico de gallo, sliced avocado and a lime wedge arranged in sections in a wide bowl', TOP),
  'tuna-pasta-salad': ('creamy tuna pasta salad with fusilli, flaked tuna, sweetcorn, diced red pepper and spring onion in a light yogurt dressing, in a bowl', ANGLE),
  'chicken-caesar-wrap': ('a chicken Caesar wrap cut in half on a board, showing grilled chicken, crisp romaine lettuce, parmesan shavings and creamy dressing inside a tortilla', ANGLE),
  'mediterranean-quinoa-salad': ('a Mediterranean quinoa salad in a bowl with chickpeas, cucumber, cherry tomatoes, red onion, kalamata olives, crumbled feta and parsley', TOP),
  'turkey-hummus-pitta': ('two wholemeal pitta pockets stuffed with sliced turkey, hummus, lettuce, cucumber and tomato, on a plate', ANGLE),
  'red-lentil-soup': ('a bowl of smooth orange red lentil soup with a swirl of yogurt, a pinch of cumin and parsley on top, a slice of crusty bread beside it', ANGLE),
  'salmon-poke-bowl': ('a salmon poke bowl with cubes of raw salmon, sushi rice, edamame, sliced avocado, cucumber, shredded carrot, sesame seeds and spring onion', TOP),
  'egg-salad-sandwich': ('an egg salad sandwich on wholemeal bread cut into two triangles, thick creamy chopped egg filling with chives and lettuce, on a plate', ANGLE),
  'chicken-mango-avocado-salad': ('a salad of sliced grilled chicken, mango cubes, avocado, mixed leaves, red onion and coriander with a lime dressing, in a wide bowl', TOP),
  'sweet-potato-quesadillas': ('sweet potato and black bean quesadillas cut into wedges, golden crispy tortilla with melted cheese, orange sweet potato and black beans visible, small bowls of salsa and yogurt', ANGLE),
  'tuna-white-bean-salad': ('tuna and white bean salad in a bowl: cannellini beans, chunks of tuna, red onion, cherry tomatoes, rocket and parsley with olive oil and lemon', ANGLE),
  'halloumi-couscous': ('couscous with roasted red pepper, courgette and red onion, topped with golden grilled halloumi slices, mint and a lemon wedge, in a bowl', ANGLE),
  # dinner
  'lean-beef-bolognese': ('a plate of spaghetti bolognese with a rich beef and tomato sauce, grated parmesan and fresh basil on top', ANGLE),
  'honey-garlic-salmon': ('a glazed honey garlic salmon fillet with sticky caramelised top and sesame seeds, served with white rice and steamed green beans, on a plate', ANGLE),
  'chicken-noodle-stir-fry': ('chicken noodle stir-fry with egg noodles, strips of chicken, red pepper, broccoli, carrot and spring onion in a glossy soy sauce, in a bowl with chopsticks', ANGLE),
  'turkey-chilli': ('a bowl of turkey chilli con carne with kidney beans in a rich red tomato sauce, a spoon of yogurt and coriander on top, rice on the side', ANGLE),
  'sheet-pan-fajitas': ('chicken fajitas on a dark baking tray: strips of seasoned chicken with sliced red, yellow and green peppers and onion, warm tortillas and lime wedges beside it', TOP),
  'lemon-chicken-traybake': ('a roasting tray of golden lemon herb chicken thighs with roasted baby potatoes, lemon slices, rosemary and garlic cloves', TOP),
  'beef-and-broccoli': ('beef and broccoli stir-fry, thin strips of beef and bright green broccoli florets in a glossy brown sauce with sesame seeds, served over white rice in a bowl', ANGLE),
  'garlic-prawn-pasta': ('garlic prawn linguine on a plate, pink prawns, chilli flakes, parsley and lemon zest tossed through the pasta', ANGLE),
  'chickpea-spinach-curry': ('a bowl of chickpea and spinach curry in a golden tomato and coconut sauce with basmati rice and coriander, a piece of naan beside it', ANGLE),
  'smash-burgers': ('a lean smash burger in a toasted bun with a crispy-edged thin beef patty, melted cheese, lettuce, tomato, pickles and red onion, on a board', ANGLE),
  'teriyaki-tofu-bowl': ('a teriyaki tofu rice bowl with golden glazed tofu cubes, rice, steamed broccoli, edamame, shredded carrot, sesame seeds and spring onion', TOP),
  'baked-cod-tomatoes': ('a baked cod fillet in an oven dish with roasted cherry tomatoes, black olives, capers, garlic and basil', ANGLE),
  # shakes
  'chocolate-peanut-butter-shake': ('a tall glass of thick chocolate peanut butter protein shake, a smear of peanut butter on the rim, a banana and a jar of peanut butter beside it', ANGLE),
  'mass-gainer-shake': ('a large glass of thick beige banana oat protein shake, a banana, a bowl of oats and a jar of peanut butter beside it', ANGLE),
  'berry-recovery-smoothie': ('a tall glass of deep purple berry smoothie, mixed berries and a few spinach leaves beside it', ANGLE),
  'coffee-protein-shake': ('a tall glass of iced coffee protein shake with ice cubes, creamy light brown, coffee beans scattered beside it', ANGLE),
  'tropical-mango-shake': ('a tall glass of bright orange mango and pineapple shake, mango cubes and a pineapple wedge beside it', ANGLE),
  'strawberry-cheesecake-shake': ('a tall glass of pink strawberry shake with crushed biscuit crumbs on top, fresh strawberries beside it', ANGLE),
  'green-vegan-smoothie': ('a tall glass of bright green smoothie made with spinach, banana and kiwi, a halved kiwi and spinach leaves beside it', ANGLE),
  'pre-workout-smoothie': ('a glass of creamy banana oat smoothie, sprinkled with a few oats on top, a banana and a bowl of oats beside it', ANGLE),
  'casein-night-shake': ('a glass of thick dark chocolate protein shake with cocoa dusted on top, a small bowl of cocoa powder beside it, cosy evening light', ANGLE),
  'apple-pie-shake': ('a glass of creamy apple pie protein shake dusted with cinnamon, apple slices and a cinnamon stick beside it', ANGLE),
  'date-tahini-shake': ('a glass of caramel coloured date and tahini shake with a drizzle of tahini, a few Medjool dates and a small bowl of tahini beside it', ANGLE),
  'cookies-cream-shake': ('a glass of cookies and cream protein shake, white and creamy with crushed dark chocolate sandwich cookie pieces, cookies beside it', ANGLE),
  # snacks
  'protein-energy-balls': ('peanut butter oat protein balls rolled in a little cocoa, piled in a small bowl, a few beside it', ANGLE),
  'cottage-cheese-rice-cakes': ('two rice cakes topped with cottage cheese, sliced cherry tomatoes, cucumber, black pepper and chives, on a plate', ANGLE),
  'tzatziki-veg-sticks': ('a bowl of thick tzatziki with grated cucumber, dill and olive oil, surrounded by carrot, cucumber and red pepper sticks', TOP),
  'roasted-chickpeas': ('a small bowl of crunchy roasted chickpeas with paprika, golden and crispy, some scattered beside it', ANGLE),
  'turkey-roll-ups': ('turkey and cheese roll-ups: slices of turkey rolled around cheese, cucumber and lettuce, held with toothpicks, arranged on a board', ANGLE),
  'apple-nachos': ('apple nachos: thin apple slices fanned on a plate, drizzled with peanut butter and dark chocolate, sprinkled with granola, a small bowl of yogurt dip', TOP),
  'chilli-edamame': ('a bowl of steamed edamame pods tossed with chilli flakes, flaky salt and lime zest, a lime wedge beside it', ANGLE),
  'banana-protein-muffins': ('banana bread muffins, golden brown and domed, one cut open showing a moist crumb, a banana beside them', ANGLE),
  'spicy-tuna-rice-cakes': ('two rice cakes topped with spicy sriracha tuna mayo, sliced spring onion, sesame seeds and cucumber, on a plate', ANGLE),
  'trail-mix': ('a small bowl of trail mix with almonds, cashews, pumpkin seeds, raisins and dark chocolate chunks', ANGLE),
  'boiled-eggs': ('three jammy soft-boiled eggs cut in half showing deep orange set yolks, sprinkled with flaky salt and chilli, on a small plate', ANGLE),
  'homemade-hummus': ('a bowl of silky homemade hummus with a swirl of olive oil, paprika and whole chickpeas on top, warm pitta wedges beside it', TOP),
  # sweets
  'frozen-yogurt-bark': ('frozen Greek yogurt bark broken into pieces on parchment, studded with strawberries, blueberries and dark chocolate drizzle', TOP),
  'chocolate-mug-cake': ('a chocolate protein mug cake in a white mug, risen and fluffy, a spoon digging in showing a moist chocolate inside', ANGLE),
  'chocolate-chia-pudding': ('chocolate chia pudding in a glass, topped with sliced banana and raspberries', ANGLE),
  'baked-cinnamon-apples': ('two halved baked apples with cinnamon, soft and caramelised, topped with oats and a spoon of Greek yogurt, in a small baking dish', ANGLE),
  'protein-brownies': ('fudgy chocolate brownies cut into squares with a crackly top, stacked on parchment', ANGLE),
  'strawberry-nice-cream': ('scoops of pink strawberry banana nice cream in a bowl, fresh strawberries beside it', ANGLE),
  'cheesecake-pots': ('small glass pots of no-bake lemon cheesecake with a biscuit crumb base, creamy layer and lemon zest on top, a lemon beside them', ANGLE),
  'chocolate-strawberries': ('fresh strawberries half dipped in dark chocolate, on parchment', ANGLE),
  'peanut-butter-cookies': ('peanut butter cookies with criss-cross fork marks on a wire rack, one broken in half', ANGLE),
  'berry-crumble-pots': ('a warm mixed berry crumble in a small ramekin, bubbling purple berries under a golden oat crumble topping, a spoon of yogurt on top', ANGLE),
  'chocolate-protein-mousse': ('a glass of light chocolate mousse topped with grated dark chocolate and a raspberry', ANGLE),
  'tahini-date-bites': ('tahini date bites: small round balls rolled in sesame seeds on a plate, a few Medjool dates beside them', ANGLE),
}

API = 'https://black-forest-labs-flux-1-schnell.hf.space/gradio_api'

def hf_token():
    # Saved by the user in the standard Hugging Face location (or HF_TOKEN).
    if os.environ.get('HF_TOKEN'):
        return os.environ['HF_TOKEN'].strip()
    path = os.path.join(os.path.expanduser('~'), '.cache', 'huggingface', 'token')
    if os.path.exists(path):
        with open(path, encoding='utf-8-sig') as f:
            return f.read().strip()
    return ''

TOKEN = hf_token()
AUTH = {'Authorization': 'Bearer ' + TOKEN} if TOKEN else {}
print('signed in to Hugging Face' if TOKEN else 'no Hugging Face token: anonymous quota', flush=True)

def fetch(rid, subject, angle, seed):
    prompt = f'Food photograph for a recipe app: {subject}. {angle} {TAIL}'
    body = json.dumps({'data': [prompt, seed, False, 1280, 720, 4]}).encode()
    req = urllib.request.Request(API + '/call/infer', data=body, headers={'Content-Type': 'application/json', 'User-Agent': 'recipe-photos/1.0', **AUTH})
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
    with open(os.path.join(OUT, rid + '.webp'), 'wb') as f:
        f.write(data)
    return len(data)

def have(rid):
    return any(os.path.exists(os.path.join(OUT, rid + e)) for e in ('.png', '.jpg', '.webp'))

todo = [k for k in P if (not ONLY or k in ONLY) and not have(k)]
print(f'{len(todo)} to make', flush=True)
for i, rid in enumerate(todo):
    for attempt in range(6):
        try:
            n = fetch(rid, *P[rid], seed=11 + attempt)
            print(f'[{i + 1}/{len(todo)}] {rid} ok {n // 1024} KB', flush=True)
            break
        except urllib.error.HTTPError as e:
            wait = int(e.headers.get('Retry-After') or 50) + 5
            print(f'  {rid}: HTTP {e.code}, waiting {wait}s', flush=True)
            time.sleep(wait)
        except Exception as e:
            print(f'  {rid}: {e}, waiting 50s', flush=True)
            time.sleep(50)
    else:
        print(f'[{i + 1}/{len(todo)}] {rid} FAILED', flush=True)
    time.sleep(3)
print('done', flush=True)
