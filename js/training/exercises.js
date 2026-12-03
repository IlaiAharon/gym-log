// Built-in exercise library: how to do each exercise, the muscles it works,
// the equipment it needs and what to swap it for. Photos live in
// img/exercises/{id}.webp (800×450) and img/exercises/thumb/{id}.webp (160×160)
// for the exercises in WITH_PHOTO below. They're real photos from Pexels, listed
// in tools/exercise_photos.json; tools/exercise_photos.py downloads them and
// tools/build_recipe_images.py makes the files.
//
// primary / secondary use the body-part ids from stats.js, so an exercise added
// from here is tagged for the profile radar straight away.

export const EQUIPMENT = [
  { id: 'barbell', name: 'Barbell' },
  { id: 'dumbbell', name: 'Dumbbells' },
  { id: 'kettlebell', name: 'Kettlebell' },
  { id: 'machine', name: 'Machine' },
  { id: 'cable', name: 'Cable' },
  { id: 'bodyweight', name: 'Bodyweight' },
];

export const LEVELS = [
  { id: 'beginner', name: 'Beginner' },
  { id: 'intermediate', name: 'Intermediate' },
  { id: 'advanced', name: 'Advanced' },
];

const ex = (id, name, primary, secondary, equipment, level, steps, tip, alts) => ({ id, name, primary, secondary, equipment, level, steps, tip, alts });

export const EXERCISES = [
  // ---------- Chest ----------
  ex('bench-press', 'Bench press', 'chest', ['arms', 'shoulders'], 'barbell', 'beginner', [
    'Lie on the bench with your eyes under the bar and your feet flat on the floor.',
    'Grip the bar a little wider than your shoulders. Squeeze your shoulder blades together.',
    'Lower the bar slowly to the middle of your chest, elbows about 45° from your body.',
    'Press the bar back up until your arms are straight.',
  ], 'Keep your bum on the bench and your feet planted the whole time. Use a spotter or safety bars when you go heavy.', ['db-bench-press', 'machine-chest-press', 'push-up']),
  ex('incline-bench-press', 'Incline bench press', 'chest', ['shoulders', 'arms'], 'barbell', 'intermediate', [
    'Set the bench to about 30°. Lie back with your eyes under the bar.',
    'Grip a little wider than your shoulders and unrack the bar over your upper chest.',
    'Lower it to just below your collarbones.',
    'Press it back up over your shoulders.',
  ], 'A steeper bench turns it into a shoulder press. 30° keeps the work on your upper chest.', ['incline-db-press', 'machine-chest-press']),
  ex('db-bench-press', 'Dumbbell bench press', 'chest', ['arms', 'shoulders'], 'dumbbell', 'beginner', [
    'Sit on the bench with a dumbbell on each knee, then lie back and bring them over your chest.',
    'Lower the dumbbells to the sides of your chest, elbows about 45° from your body.',
    'Press them back up until your arms are straight, bringing them slightly together.',
  ], 'Dumbbells let each arm work on its own, so a weaker side can’t hide.', ['bench-press', 'push-up', 'machine-chest-press']),
  ex('incline-db-press', 'Incline dumbbell press', 'chest', ['shoulders', 'arms'], 'dumbbell', 'beginner', [
    'Set the bench to about 30° and sit back with a dumbbell in each hand at your shoulders.',
    'Press the dumbbells up over your upper chest.',
    'Lower them slowly until you feel a stretch across your chest.',
  ], 'Stop each rep just before the dumbbells touch at the top to keep the tension on.', ['incline-bench-press', 'db-bench-press']),
  ex('chest-fly', 'Dumbbell fly', 'chest', ['shoulders'], 'dumbbell', 'beginner', [
    'Lie on a flat bench with the dumbbells over your chest, palms facing each other.',
    'With a slight bend in your elbows, open your arms out wide in an arc.',
    'Stop when you feel a stretch, then bring them back together like hugging a tree.',
  ], 'Keep the elbow bend the same all the way. Go light: this is a stretch, not a press.', ['cable-crossover', 'pec-deck']),
  ex('cable-crossover', 'Cable crossover', 'chest', ['shoulders'], 'cable', 'intermediate', [
    'Set both pulleys high. Take a handle in each hand and step forward into a split stance.',
    'Lean forward slightly with a small bend in your elbows.',
    'Bring your hands down and together in front of your hips.',
    'Let them back out slowly until you feel a stretch.',
  ], 'Set the pulleys low and bring your hands up to chest height to hit your upper chest instead.', ['chest-fly', 'pec-deck']),
  ex('pec-deck', 'Pec deck', 'chest', ['shoulders'], 'machine', 'beginner', [
    'Set the seat so the handles are at chest height. Sit with your back flat on the pad.',
    'Bring the handles together in front of your chest.',
    'Open them back slowly until your arms are in line with your body.',
  ], 'Pause for a second with the handles together and squeeze your chest.', ['chest-fly', 'cable-crossover']),
  ex('machine-chest-press', 'Machine chest press', 'chest', ['arms', 'shoulders'], 'machine', 'beginner', [
    'Set the seat so the handles line up with the middle of your chest.',
    'Press the handles forward until your arms are almost straight.',
    'Bring them back slowly until you feel a stretch in your chest.',
  ], 'A good way to push hard safely at the end of a workout, with no spotter needed.', ['bench-press', 'db-bench-press']),
  ex('push-up', 'Push-ups', 'chest', ['arms', 'shoulders'], 'bodyweight', 'beginner', [
    'Put your hands on the floor a little wider than your shoulders. Straighten your legs behind you.',
    'Keep your body in one straight line from head to heels.',
    'Lower your chest to just above the floor, then push back up.',
  ], 'Too hard? Put your hands on a bench. Too easy? Put your feet on the bench.', ['db-bench-press', 'bench-press']),
  ex('chest-dips', 'Chest dips', 'chest', ['arms', 'shoulders'], 'bodyweight', 'intermediate', [
    'Hold the dip bars with straight arms and lean your body forward.',
    'Bend your elbows and lower yourself until your shoulders are just below your elbows.',
    'Push back up, keeping the forward lean.',
  ], 'Leaning forward puts the work on your chest. Staying upright moves it to your triceps.', ['db-bench-press', 'push-up']),

  // ---------- Back ----------
  ex('deadlift', 'Deadlift', 'back', ['legs'], 'barbell', 'intermediate', [
    'Stand with your feet hip-width apart and the bar over the middle of your feet.',
    'Bend down and grip the bar just outside your legs. Flatten your back and lift your chest.',
    'Push the floor away and stand up tall, keeping the bar close to your legs.',
    'Lower it the same way: hips back first, then bend your knees once it passes them.',
  ], 'Take a big breath and brace your stomach before each rep. If your back rounds, the weight is too heavy.', ['rdl', 'back-extension', 'sumo-deadlift']),
  ex('pull-up', 'Pull-ups', 'back', ['arms'], 'bodyweight', 'intermediate', [
    'Hang from the bar with your hands a little wider than your shoulders, palms facing away.',
    'Pull your shoulders down, then pull yourself up until your chin is over the bar.',
    'Lower yourself all the way down with control.',
  ], 'Can’t do one yet? Use a resistance band or the assisted pull-up machine, or do lat pulldowns.', ['lat-pulldown', 'chin-up']),
  ex('chin-up', 'Chin-ups', 'back', ['arms'], 'bodyweight', 'intermediate', [
    'Hang from the bar with your hands shoulder-width apart, palms facing you.',
    'Pull yourself up until your chin is over the bar.',
    'Lower yourself all the way down with control.',
  ], 'Palms facing you brings your biceps in more, so most people find these easier than pull-ups.', ['pull-up', 'lat-pulldown']),
  ex('lat-pulldown', 'Lat pulldown', 'back', ['arms'], 'cable', 'beginner', [
    'Sit with your knees under the pad and grip the bar a little wider than your shoulders.',
    'Lean back slightly and pull the bar down to your upper chest.',
    'Let it rise slowly until your arms are straight.',
  ], 'Think about pulling your elbows down to your back pockets, not pulling with your hands.', ['pull-up', 'chin-up']),
  ex('barbell-row', 'Barbell row', 'back', ['arms'], 'barbell', 'intermediate', [
    'Hold the bar with your hands just outside your legs. Bend at the hips until your body is at about 45°.',
    'Keep your back flat and pull the bar to your lower ribs.',
    'Lower it slowly until your arms are straight.',
  ], 'If you have to swing your body to move the bar, take some weight off.', ['db-row', 'seated-cable-row', 't-bar-row']),
  ex('db-row', 'One-arm dumbbell row', 'back', ['arms'], 'dumbbell', 'beginner', [
    'Put one knee and the same hand on a bench. Hold a dumbbell in the other hand.',
    'Keep your back flat and pull the dumbbell up to your hip.',
    'Lower it slowly until your arm is straight.',
  ], 'Pull towards your hip, not your shoulder, to work your lats more.', ['barbell-row', 'seated-cable-row']),
  ex('seated-cable-row', 'Seated cable row', 'back', ['arms'], 'cable', 'beginner', [
    'Sit with your feet on the plates and a slight bend in your knees. Hold the handle with straight arms.',
    'Sit tall and pull the handle to your stomach, squeezing your shoulder blades together.',
    'Let it go forward slowly until your arms are straight.',
  ], 'Keep your chest up and don’t rock back and forth to move the weight.', ['db-row', 'barbell-row', 'chest-supported-row']),
  ex('t-bar-row', 'T-bar row', 'back', ['arms'], 'barbell', 'intermediate', [
    'Stand over the bar with your feet either side and grip the handle.',
    'Bend at the hips with your back flat, chest up.',
    'Pull the handle to your chest, then lower it slowly.',
  ], 'A close grip works the middle of your back; a wide grip works your upper back.', ['barbell-row', 'chest-supported-row']),
  ex('chest-supported-row', 'Chest supported row', 'back', ['arms'], 'dumbbell', 'beginner', [
    'Set a bench to about 30° and lie face down on it with a dumbbell in each hand.',
    'Pull the dumbbells up beside your ribs, squeezing your shoulder blades.',
    'Lower them slowly until your arms are straight.',
  ], 'The bench holds your body still, so your back does all the work and your lower back rests.', ['db-row', 'seated-cable-row']),
  ex('back-extension', 'Back extension', 'back', ['legs'], 'bodyweight', 'beginner', [
    'Set the pad just below your hips and hook your feet under the rollers.',
    'Cross your arms on your chest and bend forward at the hips.',
    'Lift your body until it’s in a straight line with your legs. Don’t lean back past that.',
  ], 'Hold a weight plate against your chest when it gets easy.', ['rdl', 'deadlift']),
  ex('shrug', 'Dumbbell shrug', 'back', [], 'dumbbell', 'beginner', [
    'Stand tall with a heavy dumbbell in each hand at your sides.',
    'Lift your shoulders straight up towards your ears.',
    'Hold for a second, then lower them slowly.',
  ], 'Straight up and down. Rolling your shoulders adds nothing.', ['upright-row']),

  // ---------- Shoulders ----------
  ex('overhead-press', 'Overhead press', 'shoulders', ['arms'], 'barbell', 'intermediate', [
    'Hold the bar at your collarbones, hands just wider than your shoulders.',
    'Squeeze your bum and stomach, then press the bar straight up over your head.',
    'Move your head back slightly to let the bar past, then through once it’s gone by.',
    'Lower it back to your collarbones.',
  ], 'Don’t lean back to finish the rep. If you need to, the weight is too heavy.', ['db-shoulder-press', 'arnold-press']),
  ex('db-shoulder-press', 'Dumbbell shoulder press', 'shoulders', ['arms'], 'dumbbell', 'beginner', [
    'Sit on a bench set upright, with a dumbbell in each hand at shoulder height.',
    'Press the dumbbells up until your arms are straight.',
    'Lower them back to your shoulders.',
  ], 'Keep your back against the pad and don’t arch.', ['overhead-press', 'arnold-press', 'machine-shoulder-press']),
  ex('machine-shoulder-press', 'Machine shoulder press', 'shoulders', ['arms'], 'machine', 'beginner', [
    'Set the seat so the handles are level with your shoulders. Sit with your back flat on the pad.',
    'Press the handles up until your arms are almost straight.',
    'Lower them slowly back to shoulder height.',
  ], 'A safe way to push your shoulders hard without having to balance dumbbells.', ['db-shoulder-press', 'overhead-press']),
  ex('arnold-press', 'Arnold press', 'shoulders', ['arms'], 'dumbbell', 'intermediate', [
    'Sit upright with the dumbbells in front of your shoulders, palms facing you.',
    'As you press up, turn your palms to face forward.',
    'Reverse the turn as you lower them back down.',
  ], 'The turn works the front and side of your shoulders together. Go a little lighter than a normal press.', ['db-shoulder-press', 'overhead-press']),
  ex('lateral-raise', 'Lateral raise', 'shoulders', [], 'dumbbell', 'beginner', [
    'Stand with a light dumbbell in each hand at your sides.',
    'With a slight bend in your elbows, raise your arms out to the side up to shoulder height.',
    'Lower them slowly.',
  ], 'Lead with your elbows and imagine pouring water out of a jug at the top.', ['cable-lateral-raise', 'upright-row']),
  ex('cable-lateral-raise', 'Cable lateral raise', 'shoulders', [], 'cable', 'intermediate', [
    'Set the pulley low. Stand side-on and hold the handle in your far hand.',
    'Raise your arm out to the side up to shoulder height.',
    'Lower it slowly. Do all your reps, then switch sides.',
  ], 'The cable keeps the pull on your shoulder even at the bottom, where dumbbells go slack.', ['lateral-raise']),
  ex('rear-delt-fly', 'Rear delt fly', 'shoulders', ['back'], 'dumbbell', 'beginner', [
    'Bend forward at the hips with your back flat, a light dumbbell in each hand.',
    'With a slight bend in your elbows, raise your arms out to the sides.',
    'Squeeze at the top, then lower slowly.',
  ], 'Use light weights. The back of the shoulder is small and other muscles take over if you go heavy.', ['face-pull']),
  ex('face-pull', 'Face pull', 'shoulders', ['back'], 'cable', 'beginner', [
    'Set a rope on the pulley at head height. Hold the ends with your thumbs pointing back.',
    'Pull the rope towards your face, pulling the ends apart.',
    'Finish with your hands beside your ears, then let it go back slowly.',
  ], 'Great for healthy shoulders. Add it to any day you bench or press.', ['rear-delt-fly']),
  ex('front-raise', 'Front raise', 'shoulders', [], 'dumbbell', 'beginner', [
    'Stand with a dumbbell in each hand in front of your thighs.',
    'Raise one or both arms straight in front of you up to shoulder height.',
    'Lower slowly.',
  ], 'Pressing already works the front of your shoulders a lot, so you may not need many sets of these.', ['db-shoulder-press']),
  ex('upright-row', 'Upright row', 'shoulders', ['back'], 'barbell', 'intermediate', [
    'Hold the bar in front of your thighs, hands about shoulder-width apart.',
    'Pull it straight up along your body, leading with your elbows, to chest height.',
    'Lower it slowly.',
  ], 'Stop at chest height. Pulling higher can pinch your shoulders.', ['lateral-raise', 'shrug']),

  // ---------- Arms ----------
  ex('barbell-curl', 'Barbell curl', 'arms', [], 'barbell', 'beginner', [
    'Stand tall holding the bar in front of your thighs, palms facing forward.',
    'Keep your elbows at your sides and curl the bar up to your shoulders.',
    'Lower it slowly until your arms are straight.',
  ], 'If your body swings, the weight is too heavy.', ['db-curl', 'cable-curl']),
  ex('db-curl', 'Dumbbell curl', 'arms', [], 'dumbbell', 'beginner', [
    'Stand with a dumbbell in each hand, palms facing forward.',
    'Curl them up to your shoulders, keeping your elbows still.',
    'Lower slowly until your arms are straight.',
  ], 'Squeeze at the top and take two to three seconds on the way down.', ['barbell-curl', 'hammer-curl']),
  ex('hammer-curl', 'Hammer curl', 'arms', [], 'dumbbell', 'beginner', [
    'Stand with a dumbbell in each hand, palms facing your body.',
    'Curl them up, keeping your palms facing in the whole time.',
    'Lower slowly.',
  ], 'This grip works your forearms and the outer part of your biceps more.', ['db-curl', 'concentration-curl']),
  ex('concentration-curl', 'Concentration curl', 'arms', [], 'dumbbell', 'beginner', [
    'Sit on the end of a bench with your feet wide and a dumbbell in one hand.',
    'Rest the back of that arm against the inside of your thigh, arm straight.',
    'Curl the dumbbell up towards your shoulder, then lower it slowly. Do all your reps, then switch arms.',
  ], 'Your thigh holds your arm still, so your biceps can’t get help from anything else.', ['db-curl', 'preacher-curl', 'hammer-curl']),
  ex('preacher-curl', 'Preacher curl', 'arms', [], 'machine', 'beginner', [
    'Sit at the preacher bench with the backs of your arms flat on the pad.',
    'Curl the bar or handles up towards your shoulders.',
    'Lower slowly until your arms are almost straight.',
  ], 'The pad stops you swinging, so even a light weight works hard.', ['barbell-curl', 'incline-db-curl']),
  ex('incline-db-curl', 'Incline dumbbell curl', 'arms', [], 'dumbbell', 'intermediate', [
    'Set a bench to about 45° and sit back with a dumbbell in each hand, arms hanging down.',
    'Curl the dumbbells up without moving your upper arms.',
    'Lower slowly all the way down.',
  ], 'Your arms start behind your body, which stretches your biceps more than a standing curl.', ['db-curl', 'preacher-curl']),
  ex('cable-curl', 'Cable curl', 'arms', [], 'cable', 'beginner', [
    'Set the pulley low with a straight bar. Stand facing it, palms up.',
    'Curl the bar up to your shoulders, elbows at your sides.',
    'Lower it slowly.',
  ], 'Cables keep the tension on the whole way, top and bottom.', ['barbell-curl', 'db-curl']),
  ex('triceps-pushdown', 'Triceps pushdown', 'arms', [], 'cable', 'beginner', [
    'Set the pulley high with a rope or bar. Stand tall with your elbows at your sides.',
    'Push the handle down until your arms are straight.',
    'Let it come back up to about chest height, keeping your elbows still.',
  ], 'Only your forearms move. If your elbows drift forward, go lighter.', ['skull-crusher', 'overhead-triceps-extension']),
  ex('skull-crusher', 'Skull crushers', 'arms', [], 'barbell', 'intermediate', [
    'Lie on a bench holding an EZ bar or dumbbells over your chest with straight arms.',
    'Bend only your elbows to lower the weight towards your forehead.',
    'Straighten your arms to lift it back up.',
  ], 'Let the bar travel slightly behind your head for a bigger stretch and happier elbows.', ['triceps-pushdown', 'overhead-triceps-extension']),
  ex('overhead-triceps-extension', 'Overhead triceps extension', 'arms', [], 'dumbbell', 'beginner', [
    'Sit or stand holding one dumbbell with both hands over your head.',
    'Bend your elbows to lower it behind your head.',
    'Straighten your arms to lift it back up.',
  ], 'Keep your elbows pointing forward, not out to the sides.', ['skull-crusher', 'triceps-pushdown']),
  ex('close-grip-bench', 'Close grip bench press', 'arms', ['chest'], 'barbell', 'intermediate', [
    'Lie on the bench and grip the bar with your hands about shoulder-width apart.',
    'Lower it to your lower chest, keeping your elbows close to your body.',
    'Press it back up.',
  ], 'Shoulder width is close enough. A narrower grip is hard on your wrists.', ['dips', 'skull-crusher']),
  ex('dips', 'Dips', 'arms', ['chest', 'shoulders'], 'bodyweight', 'intermediate', [
    'Hold the dip bars with straight arms and your body upright.',
    'Bend your elbows to lower yourself until your upper arms are level with the floor.',
    'Push back up until your arms are straight.',
  ], 'Use the assisted dip machine or a band until you can do 8 clean reps.', ['close-grip-bench', 'triceps-pushdown', 'bench-dip']),
  ex('bench-dip', 'Bench dips', 'arms', ['chest', 'shoulders'], 'bodyweight', 'beginner', [
    'Sit on the edge of a bench with your hands beside your hips, fingers pointing forward.',
    'Slide your bum off the bench and walk your feet out in front of you.',
    'Bend your elbows to lower yourself until your upper arms are level with the floor.',
    'Push back up until your arms are straight.',
  ], 'Keep your back close to the bench. Bend your knees to make it easier, straighten your legs to make it harder.', ['dips', 'triceps-pushdown', 'close-grip-bench']),

  // ---------- Legs ----------
  ex('squat', 'Squat', 'legs', ['core'], 'barbell', 'intermediate', [
    'Rest the bar on your upper back, not your neck. Stand with your feet shoulder-width apart, toes turned out a little.',
    'Brace your stomach, then sit down between your heels, knees going out over your toes.',
    'Go down until your hips are at least level with your knees.',
    'Drive back up through your whole foot.',
  ], 'Set the safety bars just below your lowest point, so you can drop the bar safely if you get stuck.', ['goblet-squat', 'leg-press', 'hack-squat']),
  ex('front-squat', 'Front squat', 'legs', ['core'], 'barbell', 'advanced', [
    'Rest the bar on the front of your shoulders with your elbows pointing forward.',
    'Keep your chest up and squat down between your heels.',
    'Drive back up, keeping your elbows high.',
  ], 'If your wrists hurt, cross your arms over the bar instead of holding it.', ['squat', 'goblet-squat']),
  ex('goblet-squat', 'Goblet squat', 'legs', ['core'], 'dumbbell', 'beginner', [
    'Hold one dumbbell upright against your chest with both hands.',
    'With your feet shoulder-width apart, squat down until your elbows touch the inside of your knees.',
    'Stand back up.',
  ], 'The best way to learn the squat. The weight in front keeps your chest up for you.', ['squat', 'leg-press', 'bodyweight-squat']),
  ex('bodyweight-squat', 'Bodyweight squat', 'legs', ['core'], 'bodyweight', 'beginner', [
    'Stand with your feet shoulder-width apart, toes turned out a little.',
    'Push your hips back and bend your knees, reaching your arms forward for balance.',
    'Go down until your hips are level with your knees, then stand back up.',
  ], 'Keep your heels down and your chest up. When 20 reps feels easy, hold a dumbbell and do goblet squats.', ['goblet-squat', 'squat']),
  ex('smith-squat', 'Smith machine squat', 'legs', [], 'machine', 'beginner', [
    'Set the bar at shoulder height and step under it so it rests on your upper back.',
    'Stand with your feet shoulder-width apart, a little in front of the bar, and twist the bar to unhook it.',
    'Squat down until your hips are level with your knees, then drive back up.',
    'Twist the bar back onto the hooks when you’re done.',
  ], 'Set the safety stops just below your lowest point. The machine guides the bar, so you can think only about your legs.', ['squat', 'hack-squat', 'leg-press']),
  ex('leg-press', 'Leg press', 'legs', [], 'machine', 'beginner', [
    'Sit with your back flat on the pad and your feet shoulder-width apart on the platform.',
    'Release the safety and lower the platform until your knees are bent to about 90°.',
    'Press it back up without locking your knees.',
  ], 'Feet higher on the platform works your glutes and hamstrings; lower works your quads.', ['squat', 'hack-squat']),
  ex('hack-squat', 'Hack squat', 'legs', [], 'machine', 'intermediate', [
    'Stand on the platform with your back and shoulders against the pads.',
    'Release the safety and squat down as deep as you comfortably can.',
    'Drive back up through your whole foot.',
  ], 'A machine that lets you squat heavy without balancing a bar.', ['squat', 'leg-press']),
  ex('rdl', 'Romanian deadlift', 'legs', ['back'], 'barbell', 'intermediate', [
    'Stand tall holding the bar in front of your thighs.',
    'With a slight bend in your knees, push your hips back and slide the bar down your legs.',
    'Stop when you feel a strong stretch in your hamstrings, around mid-shin.',
    'Push your hips forward to stand back up.',
  ], 'Keep the bar touching your legs and your back flat the whole way.', ['deadlift', 'leg-curl', 'back-extension']),
  ex('sumo-deadlift', 'Sumo deadlift', 'legs', ['back'], 'barbell', 'intermediate', [
    'Stand with your feet wide and your toes turned out, the bar over the middle of your feet.',
    'Bend down and grip the bar with your hands inside your knees, arms straight.',
    'Push your knees out, lift your chest and stand up tall, pushing the floor away.',
    'Lower the bar the same way, keeping it close to your body.',
  ], 'The wide stance keeps your back more upright and works your glutes and inner thighs more than a normal deadlift.', ['deadlift', 'rdl', 'goblet-squat']),
  ex('kettlebell-swing', 'Kettlebell swing', 'legs', ['back', 'core'], 'kettlebell', 'intermediate', [
    'Stand with your feet a little wider than your shoulders and a kettlebell on the floor in front of you.',
    'Hinge at your hips, grab the handle with both hands and hike it back between your legs.',
    'Drive your hips forward hard to swing the kettlebell up to chest height.',
    'Let it swing back between your legs and go straight into the next rep.',
  ], 'The power comes from your hips, not your arms. Your arms just hold on.', ['rdl', 'hip-thrust', 'deadlift']),
  ex('walking-lunge', 'Walking lunges', 'legs', [], 'dumbbell', 'beginner', [
    'Stand tall with a dumbbell in each hand.',
    'Take a long step forward and lower your back knee towards the floor.',
    'Push through your front foot and step through into the next lunge.',
  ], 'Longer steps work your glutes more, shorter steps work your quads more.', ['bulgarian-split-squat', 'step-up', 'reverse-lunge']),
  ex('reverse-lunge', 'Reverse lunge', 'legs', [], 'bodyweight', 'beginner', [
    'Stand tall with your hands on your hips, or a dumbbell in each hand.',
    'Take a big step backwards and lower your back knee towards the floor.',
    'Push through your front foot to step back up to standing. Switch legs each rep.',
  ], 'Stepping back is easier on your knees than stepping forward, so it’s a good lunge to start with.', ['walking-lunge', 'bulgarian-split-squat', 'step-up']),
  ex('bulgarian-split-squat', 'Bulgarian split squat', 'legs', [], 'dumbbell', 'intermediate', [
    'Stand a big step in front of a bench and put the top of your back foot on it.',
    'Holding dumbbells, lower your back knee straight down towards the floor.',
    'Push through your front foot to stand back up. Do all your reps, then switch legs.',
  ], 'Tough but worth it. Start with just your body weight until your balance feels steady.', ['walking-lunge', 'step-up']),
  ex('step-up', 'Step-ups', 'legs', [], 'dumbbell', 'beginner', [
    'Stand in front of a bench or box, a dumbbell in each hand.',
    'Put one foot on the box and push through it to stand up on top.',
    'Step back down slowly with the other foot.',
  ], 'Push through the foot on the box. Don’t bounce off the back foot.', ['walking-lunge', 'bulgarian-split-squat']),
  ex('box-jump', 'Box jump', 'legs', [], 'bodyweight', 'intermediate', [
    'Stand about a foot in front of a sturdy box, feet hip-width apart.',
    'Swing your arms back, bend your knees, then jump up onto the box.',
    'Land softly on your whole foot with your knees bent, then stand up tall.',
    'Step back down, one foot at a time.',
  ], 'Step down, don’t jump down. Start with a low box: one you can land on quietly.', ['step-up', 'goblet-squat']),
  ex('leg-extension', 'Leg extension', 'legs', [], 'machine', 'beginner', [
    'Sit with the pad on the front of your ankles and your knees lined up with the machine’s pivot.',
    'Straighten your legs to lift the pad.',
    'Lower it slowly.',
  ], 'Pause for a second at the top and squeeze your thighs.', ['leg-press', 'goblet-squat']),
  ex('leg-curl', 'Leg curl', 'legs', [], 'machine', 'beginner', [
    'Lie face down or sit in the machine with the pad on the back of your ankles.',
    'Curl your heels towards your bum.',
    'Lower slowly until your legs are almost straight.',
  ], 'Don’t let your hips lift off the pad. Slow on the way down.', ['rdl']),
  ex('hip-thrust', 'Hip thrust', 'legs', [], 'barbell', 'intermediate', [
    'Sit on the floor with your upper back against a bench and a padded bar over your hips.',
    'Plant your feet flat, about hip-width apart.',
    'Drive your hips up until your body is flat from shoulders to knees.',
    'Squeeze your glutes at the top, then lower.',
  ], 'Tuck your chin and look forward, not at the ceiling, to keep your ribs down.', ['glute-bridge', 'cable-kickback']),
  ex('glute-bridge', 'Glute bridge', 'legs', ['core'], 'bodyweight', 'beginner', [
    'Lie on your back with your knees bent and your feet flat on the floor.',
    'Push through your heels and lift your hips until your body is straight from shoulders to knees.',
    'Squeeze your glutes, then lower slowly.',
  ], 'Rest a dumbbell on your hips to make it harder.', ['hip-thrust']),
  ex('cable-kickback', 'Cable glute kickback', 'legs', [], 'cable', 'beginner', [
    'Attach an ankle strap to a low pulley. Face the machine and hold it for balance.',
    'Keep your leg nearly straight and push it back behind you.',
    'Squeeze your glute at the top, then return slowly. Switch legs.',
  ], 'Move only your leg. Don’t arch your lower back to get it higher.', ['hip-thrust', 'glute-bridge']),
  ex('hip-abduction', 'Hip abduction machine', 'legs', [], 'machine', 'beginner', [
    'Sit in the machine with the pads against the outside of your knees.',
    'Push your knees out as wide as you can.',
    'Hold for a second, then let them come back together slowly.',
  ], 'Works the side of your glutes. Lean forward slightly to feel it more.', ['cable-kickback', 'glute-bridge']),
  ex('hip-adduction', 'Hip adduction machine', 'legs', [], 'machine', 'beginner', [
    'Sit in the machine with your legs apart and the pads against the inside of your knees.',
    'Squeeze your legs together until the pads meet.',
    'Let them open back out slowly.',
  ], 'Only open as wide as feels comfortable. Strong inner thighs help keep your knees steady when you squat.', ['sumo-deadlift', 'goblet-squat']),
  ex('calf-raise', 'Standing calf raise', 'legs', [], 'machine', 'beginner', [
    'Stand with the balls of your feet on the edge of a step or the machine’s platform.',
    'Lower your heels as far as you can.',
    'Push up onto your toes as high as you can and hold for a second.',
  ], 'Use the full stretch at the bottom. Short bouncy reps don’t do much.', ['seated-calf-raise']),
  ex('seated-calf-raise', 'Seated calf raise', 'legs', [], 'machine', 'beginner', [
    'Sit with the pad on your thighs and the balls of your feet on the platform.',
    'Lower your heels as far as you can.',
    'Push up onto your toes and squeeze.',
  ], 'Bent knees work the lower calf muscle that standing raises miss.', ['calf-raise']),

  // ---------- Core ----------
  ex('plank', 'Plank', 'core', ['shoulders'], 'bodyweight', 'beginner', [
    'Rest on your forearms and toes, elbows under your shoulders.',
    'Make a straight line from head to heels. Squeeze your bum and stomach.',
    'Hold. Log the seconds as reps.',
  ], 'Stop when your hips start to sag. Good form for 30 seconds beats bad form for two minutes.', ['dead-bug', 'ab-wheel']),
  ex('side-plank', 'Side plank', 'core', [], 'bodyweight', 'beginner', [
    'Lie on your side and prop yourself up on one forearm, elbow under your shoulder.',
    'Lift your hips so your body is straight from head to feet.',
    'Hold, then switch sides. Log the seconds as reps.',
  ], 'Works the sides of your waist that crunches miss.', ['plank', 'russian-twist']),
  ex('hanging-leg-raise', 'Hanging leg raise', 'core', [], 'bodyweight', 'intermediate', [
    'Hang from a pull-up bar with straight arms.',
    'Lift your legs up in front of you until they’re level with your hips or higher.',
    'Lower them slowly without swinging.',
  ], 'Too hard? Bend your knees and lift them to your chest instead.', ['cable-crunch', 'dead-bug']),
  ex('cable-crunch', 'Cable crunch', 'core', [], 'cable', 'beginner', [
    'Kneel facing a high pulley with a rope, holding the ends beside your head.',
    'Curl your chest down towards your knees, rounding your back.',
    'Come back up slowly.',
  ], 'Your hips stay still. The movement comes from curling your spine.', ['crunch', 'hanging-leg-raise']),
  ex('ab-wheel', 'Ab wheel rollout', 'core', ['shoulders'], 'bodyweight', 'advanced', [
    'Kneel on a mat holding the ab wheel under your shoulders.',
    'Roll it forward slowly, keeping your back flat and your stomach tight.',
    'Go as far as you can without your back sagging, then pull back in.',
  ], 'Start with short rolls and go further as you get stronger.', ['plank', 'dead-bug']),
  ex('dead-bug', 'Dead bug', 'core', [], 'bodyweight', 'beginner', [
    'Lie on your back with your arms pointing at the ceiling and your knees bent at 90° in the air.',
    'Press your lower back into the floor.',
    'Slowly lower the opposite arm and leg towards the floor, then switch sides.',
  ], 'Your lower back stays flat on the floor the whole time. That’s the whole exercise.', ['plank', 'hanging-leg-raise']),
  ex('russian-twist', 'Russian twist', 'core', [], 'bodyweight', 'beginner', [
    'Sit with your knees bent and lean back a little, feet on the floor or just off it.',
    'Hold a weight at your chest and turn your shoulders to one side.',
    'Turn to the other side. Each side counts as one rep.',
  ], 'Turn your shoulders, not just your arms.', ['side-plank', 'cable-crunch']),
  ex('crunch', 'Crunches', 'core', [], 'bodyweight', 'beginner', [
    'Lie on your back with your knees bent and your hands lightly behind your head.',
    'Curl your shoulders up off the floor towards your knees.',
    'Lower slowly.',
  ], 'Don’t pull on your neck. Your hands are only there to support your head.', ['cable-crunch', 'dead-bug', 'bicycle-crunch']),
  ex('bicycle-crunch', 'Bicycle crunch', 'core', [], 'bodyweight', 'beginner', [
    'Lie on your back with your hands behind your head and your knees lifted to 90°.',
    'Bring one elbow towards the opposite knee while you straighten the other leg.',
    'Switch sides in a slow pedalling motion. Each side counts as one rep.',
  ], 'Turn your shoulders, not just your elbows, and keep your lower back on the floor.', ['crunch', 'russian-twist']),
  ex('sit-up', 'Sit-ups', 'core', [], 'bodyweight', 'beginner', [
    'Lie on your back with your knees bent, feet flat and your hands lightly behind your head.',
    'Curl your body all the way up until your chest is close to your knees.',
    'Lower yourself back down slowly.',
  ], 'Hook your feet under something if they lift off the floor. Don’t pull on your neck.', ['crunch', 'cable-crunch']),
  ex('mountain-climber', 'Mountain climbers', 'core', ['shoulders', 'legs'], 'bodyweight', 'beginner', [
    'Start at the top of a push-up, hands under your shoulders and your body in a straight line.',
    'Drive one knee towards your chest, then put that foot back.',
    'Switch legs quickly, as if running in place. Each leg counts as one rep.',
  ], 'Keep your hips level with your shoulders. Go slow for more core work, fast for cardio.', ['plank', 'dead-bug']),
];

// Exercises with a photo in img/exercises/. The rest show a plain tile.
const WITH_PHOTO = new Set([
  'bench-press', 'incline-bench-press', 'db-bench-press', 'incline-db-press', 'chest-fly', 'cable-crossover', 'pec-deck',
  'machine-chest-press', 'push-up', 'chest-dips',
  'deadlift', 'pull-up', 'chin-up', 'lat-pulldown', 'db-row', 'back-extension', 'shrug',
  'overhead-press', 'db-shoulder-press', 'machine-shoulder-press', 'arnold-press', 'lateral-raise', 'cable-lateral-raise',
  'rear-delt-fly', 'front-raise', 'upright-row',
  'barbell-curl', 'db-curl', 'hammer-curl', 'concentration-curl', 'preacher-curl', 'triceps-pushdown',
  'overhead-triceps-extension', 'dips', 'bench-dip',
  'squat', 'front-squat', 'goblet-squat', 'bodyweight-squat', 'smith-squat', 'leg-press', 'rdl', 'sumo-deadlift',
  'kettlebell-swing', 'walking-lunge', 'reverse-lunge', 'bulgarian-split-squat', 'step-up', 'box-jump', 'leg-extension',
  'leg-curl', 'hip-abduction', 'hip-adduction', 'glute-bridge',
  'plank', 'side-plank', 'ab-wheel', 'russian-twist', 'crunch', 'bicycle-crunch', 'sit-up', 'mountain-climber',
]);

const byId = new Map(EXERCISES.map((e) => [e.id, e]));
const byName = new Map(EXERCISES.map((e) => [e.name.toLowerCase(), e]));

export function getExercise(id) {
  return byId.get(id) ?? null;
}

// The library entry with this name (any case), or null.
export function exerciseByName(name) {
  return byName.get(String(name ?? '').trim().toLowerCase()) ?? null;
}

export const equipmentName = (id) => EQUIPMENT.find((e) => e.id === id)?.name ?? '';
export const levelName = (id) => LEVELS.find((l) => l.id === id)?.name ?? '';

export const hasPhoto = (exercise) => WITH_PHOTO.has(exercise?.id);

// Resolved from this file so it works from any page. null when there's no photo.
export function exercisePhotoUrl(exercise, { thumb = false } = {}) {
  if (!hasPhoto(exercise)) return null;
  return new URL(`../../img/exercises/${thumb ? 'thumb/' : ''}${exercise.id}.webp`, import.meta.url).href;
}

// Search by name, body part and equipment. text matches the name or a muscle.
export function findExercises({ text = '', part = null, equipment = null } = {}) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return EXERCISES.filter((e) => {
    if (part && e.primary !== part) return false;
    if (equipment && e.equipment !== equipment) return false;
    const hay = `${e.name} ${e.primary} ${e.secondary.join(' ')} ${e.equipment}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
