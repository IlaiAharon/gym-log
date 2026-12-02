// Ready-made splits. "Use this split" copies the days into the user's own
// split, where every day and exercise can then be changed like any other.
// Exercises refer to the library in exercises.js by id.
import { getExercise } from './exercises.js';

// [exercise id, sets, reps]
const day = (name, focus, list) => ({ name, focus, exercises: list.map(([ex, sets, reps]) => ({ ex, sets, reps })) });

export const GOALS = [
  { id: 'muscle', name: 'Build muscle' },
  { id: 'strength', name: 'Get stronger' },
  { id: 'general', name: 'Get fit' },
];

export const PROGRAMS = [
  {
    id: 'full-body',
    name: 'Full body',
    perWeek: '3 days a week',
    level: 'beginner',
    goal: 'general',
    summary: 'Your whole body in every session, alternating two workouts. The best place to start: simple, and every muscle gets trained three times a week.',
    schedule: 'Mon A · Wed B · Fri A, then B · A · B the next week. Rest at least a day between sessions.',
    days: [
      day('Full body A', 'Legs, chest, back', [
        ['squat', 3, 8], ['bench-press', 3, 8], ['seated-cable-row', 3, 10], ['db-shoulder-press', 2, 10], ['hammer-curl', 2, 12], ['dead-bug', 2, 10],
      ]),
      day('Full body B', 'Hips, shoulders, back', [
        ['rdl', 3, 8], ['incline-db-press', 3, 10], ['lat-pulldown', 3, 10], ['walking-lunge', 2, 10], ['triceps-pushdown', 2, 12], ['hanging-leg-raise', 2, 10],
      ]),
    ],
  },
  {
    id: 'strength-5x5',
    name: '5×5 strength',
    perWeek: '3 days a week',
    level: 'beginner',
    goal: 'strength',
    summary: 'A handful of big barbell lifts, five sets of five, adding a little weight every session. Short workouts that build real strength fast.',
    schedule: 'Mon A · Wed B · Fri A, then B · A · B. Add 2.5 kg to each lift whenever you finish all 5×5.',
    days: [
      day('Workout A', 'Squat, bench, row', [['squat', 5, 5], ['bench-press', 5, 5], ['barbell-row', 5, 5]]),
      day('Workout B', 'Squat, press, deadlift', [['squat', 5, 5], ['overhead-press', 5, 5], ['deadlift', 1, 5]]),
    ],
  },
  {
    id: 'upper-lower',
    name: 'Upper / Lower',
    perWeek: '4 days a week',
    level: 'intermediate',
    goal: 'muscle',
    summary: 'Upper body one day, legs the next. Each muscle is trained twice a week with a heavier day and a lighter, higher-rep day.',
    schedule: 'Mon Upper A · Tue Lower A · Thu Upper B · Fri Lower B.',
    days: [
      day('Upper A', 'Heavy chest and back', [
        ['bench-press', 4, 6], ['barbell-row', 4, 6], ['db-shoulder-press', 3, 10], ['lat-pulldown', 3, 10], ['barbell-curl', 2, 10], ['skull-crusher', 2, 10],
      ]),
      day('Lower A', 'Heavy squat', [['squat', 4, 6], ['rdl', 3, 8], ['leg-press', 3, 10], ['leg-curl', 3, 12], ['calf-raise', 4, 12]]),
      day('Upper B', 'Lighter, more reps', [
        ['incline-db-press', 3, 10], ['seated-cable-row', 3, 12], ['lateral-raise', 3, 15], ['cable-crossover', 3, 12], ['face-pull', 3, 15], ['hammer-curl', 2, 12], ['triceps-pushdown', 2, 12],
      ]),
      day('Lower B', 'Heavy hinge', [['deadlift', 3, 5], ['bulgarian-split-squat', 3, 10], ['leg-extension', 3, 12], ['hip-thrust', 3, 10], ['hanging-leg-raise', 3, 12]]),
    ],
  },
  {
    id: 'push-pull-legs',
    name: 'Push Pull Legs',
    perWeek: '3 or 6 days a week',
    level: 'intermediate',
    goal: 'muscle',
    summary: 'Pushing muscles, pulling muscles, then legs. Run it once a week, or twice through for six days when you want more.',
    schedule: 'Push · Pull · Legs · rest, and repeat. Six days: Push · Pull · Legs · Push · Pull · Legs · rest.',
    days: [
      day('Push', 'Chest, shoulders, triceps', [
        ['bench-press', 4, 6], ['incline-db-press', 3, 10], ['db-shoulder-press', 3, 10], ['lateral-raise', 3, 15], ['triceps-pushdown', 3, 12], ['overhead-triceps-extension', 2, 12],
      ]),
      day('Pull', 'Back, biceps', [
        ['deadlift', 3, 5], ['pull-up', 3, 8], ['seated-cable-row', 3, 10], ['face-pull', 3, 15], ['barbell-curl', 3, 10], ['hammer-curl', 2, 12],
      ]),
      day('Legs', 'Quads, hamstrings, calves', [['squat', 4, 6], ['rdl', 3, 8], ['leg-press', 3, 12], ['leg-curl', 3, 12], ['calf-raise', 4, 12], ['cable-crunch', 3, 15]]),
    ],
  },
  {
    id: 'body-part',
    name: 'Body part split',
    perWeek: '5 days a week',
    level: 'intermediate',
    goal: 'muscle',
    summary: 'One muscle group a day, with lots of sets for each. Each muscle gets a big workout once a week and a full week to recover.',
    schedule: 'Mon Chest · Tue Back · Wed Legs · Thu Shoulders · Fri Arms. Weekend off.',
    days: [
      day('Chest', 'Chest', [['bench-press', 4, 8], ['incline-db-press', 3, 10], ['machine-chest-press', 3, 10], ['cable-crossover', 3, 12], ['chest-dips', 2, 10]]),
      day('Back', 'Back', [['deadlift', 3, 5], ['lat-pulldown', 4, 10], ['barbell-row', 3, 8], ['db-row', 3, 10], ['shrug', 3, 12]]),
      day('Legs', 'Legs', [['squat', 4, 8], ['leg-press', 3, 12], ['rdl', 3, 10], ['leg-extension', 3, 12], ['leg-curl', 3, 12], ['calf-raise', 4, 15]]),
      day('Shoulders', 'Shoulders, core', [['overhead-press', 4, 8], ['lateral-raise', 4, 15], ['rear-delt-fly', 3, 15], ['upright-row', 3, 10], ['hanging-leg-raise', 3, 12]]),
      day('Arms', 'Biceps, triceps', [
        ['close-grip-bench', 3, 8], ['barbell-curl', 3, 10], ['skull-crusher', 3, 10], ['incline-db-curl', 3, 12], ['triceps-pushdown', 3, 12], ['hammer-curl', 3, 12],
      ]),
    ],
  },
  {
    id: 'pairs',
    name: 'Chest & back, arms & shoulders, legs',
    perWeek: '3 or 6 days a week',
    level: 'advanced',
    goal: 'muscle',
    summary: 'Opposite muscles trained together, so one rests while the other works. High volume, built for people who already train regularly.',
    schedule: 'Three days in a row, then rest, or twice through for six days.',
    days: [
      day('Chest & back', 'Chest, back', [
        ['bench-press', 4, 8], ['pull-up', 4, 8], ['incline-db-press', 3, 10], ['barbell-row', 3, 10], ['chest-fly', 3, 12], ['seated-cable-row', 3, 12],
      ]),
      day('Shoulders & arms', 'Shoulders, biceps, triceps', [
        ['arnold-press', 4, 10], ['lateral-raise', 4, 15], ['barbell-curl', 3, 10], ['skull-crusher', 3, 10], ['preacher-curl', 3, 12], ['dips', 3, 10],
      ]),
      day('Legs', 'Legs, core', [['squat', 4, 8], ['rdl', 3, 10], ['walking-lunge', 3, 12], ['leg-curl', 3, 12], ['calf-raise', 4, 15], ['ab-wheel', 3, 10]]),
    ],
  },
  {
    id: 'glutes-legs',
    name: 'Glutes & legs focus',
    perWeek: '4 days a week',
    level: 'beginner',
    goal: 'muscle',
    summary: 'Two lower-body days that put your glutes first, and two upper-body days to stay balanced.',
    schedule: 'Mon Glutes & hamstrings · Tue Upper A · Thu Glutes & quads · Fri Upper B.',
    days: [
      day('Glutes & hamstrings', 'Glutes, hamstrings', [['hip-thrust', 4, 10], ['rdl', 3, 10], ['bulgarian-split-squat', 3, 10], ['leg-curl', 3, 12], ['cable-kickback', 3, 15]]),
      day('Upper A', 'Back, shoulders', [['lat-pulldown', 3, 10], ['db-shoulder-press', 3, 10], ['seated-cable-row', 3, 12], ['lateral-raise', 3, 15], ['plank', 3, 40]]),
      day('Glutes & quads', 'Glutes, quads', [['goblet-squat', 4, 10], ['leg-press', 3, 12], ['step-up', 3, 10], ['glute-bridge', 3, 15], ['calf-raise', 3, 15]]),
      day('Upper B', 'Chest, arms', [['db-bench-press', 3, 10], ['db-row', 3, 10], ['face-pull', 3, 15], ['db-curl', 2, 12], ['triceps-pushdown', 2, 12], ['dead-bug', 3, 10]]),
    ],
  },
  {
    id: 'dumbbells',
    name: 'Dumbbells only',
    perWeek: '3 days a week',
    level: 'beginner',
    goal: 'general',
    summary: 'Three full-body workouts with nothing but a pair of dumbbells and a bench. Good for a home gym or a busy gym floor.',
    schedule: 'Mon A · Wed B · Fri C.',
    days: [
      day('Dumbbell A', 'Full body', [['goblet-squat', 3, 10], ['db-bench-press', 3, 10], ['db-row', 3, 10], ['lateral-raise', 3, 15], ['dead-bug', 2, 10]]),
      day('Dumbbell B', 'Full body', [['walking-lunge', 3, 10], ['db-shoulder-press', 3, 10], ['chest-supported-row', 3, 12], ['hammer-curl', 2, 12], ['overhead-triceps-extension', 2, 12]]),
      day('Dumbbell C', 'Full body', [['bulgarian-split-squat', 3, 10], ['incline-db-press', 3, 10], ['rear-delt-fly', 3, 15], ['glute-bridge', 3, 15], ['push-up', 2, 12]]),
    ],
  },
];

const byId = new Map(PROGRAMS.map((p) => [p.id, p]));

export function getProgram(id) {
  return byId.get(id) ?? null;
}

export const goalName = (id) => GOALS.find((g) => g.id === id)?.name ?? '';

// Days in the shape repo.addDays takes: names and body parts from the library.
export function programDays(program) {
  return program.days.map((d) => ({
    name: d.name,
    exercises: d.exercises.map(({ ex, sets, reps }) => {
      const e = getExercise(ex);
      return { name: e.name, primary: e.primary, secondary: e.secondary, sets, reps };
    }),
  }));
}
