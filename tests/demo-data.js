// Sample account for screenshots: open tests/app.html?demo to replace the test
// data with a Push / Pull / Legs split, ten weeks of workouts, weigh-ins, a
// weight goal and today's meals. Dates are relative to today.
// ?demo=workout also starts today's workout, part way through.

const pad = (n) => String(n).padStart(2, '0');
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const EXERCISES = {
  bench: { name: 'Bench press', primary: 'chest', secondary: ['arms', 'shoulders'] },
  ohp: { name: 'Overhead press', primary: 'shoulders', secondary: ['arms'] },
  incline: { name: 'Incline dumbbell press', primary: 'chest', secondary: ['shoulders'] },
  lateral: { name: 'Lateral raise', primary: 'shoulders', secondary: [] },
  pushdown: { name: 'Triceps pushdown', primary: 'arms', secondary: [] },
  pulldown: { name: 'Lat pulldown', primary: 'back', secondary: ['arms'] },
  row: { name: 'Seated cable row', primary: 'back', secondary: ['arms'] },
  facepull: { name: 'Face pull', primary: 'shoulders', secondary: ['back'] },
  curl: { name: 'Hammer curl', primary: 'arms', secondary: [] },
  deadlift: { name: 'Deadlift', primary: 'back', secondary: ['legs'] },
  squat: { name: 'Squat', primary: 'legs', secondary: [] },
  rdl: { name: 'Romanian deadlift', primary: 'legs', secondary: ['back'] },
  legpress: { name: 'Leg press', primary: 'legs', secondary: [] },
  calf: { name: 'Calf raise', primary: 'legs', secondary: [] },
  plank: { name: 'Plank', primary: 'core', secondary: [] },
};

// [exId, sets, reps, starting kg, kg added every 3 weeks]
const DAYS = [
  { id: 'push', name: 'Push', color: 'blue', ex: [['bench', 4, 6, 70, 2.5], ['ohp', 3, 8, 40, 1.25], ['incline', 3, 10, 24, 1], ['lateral', 3, 15, 10, 0], ['pushdown', 3, 12, 25, 1.25]] },
  { id: 'pull', name: 'Pull', color: 'violet', ex: [['deadlift', 3, 5, 120, 5], ['pulldown', 3, 10, 55, 2.5], ['row', 3, 12, 50, 2.5], ['facepull', 3, 15, 20, 0], ['curl', 3, 10, 14, 1]] },
  { id: 'legs', name: 'Legs', color: 'teal', ex: [['squat', 4, 6, 90, 2.5], ['rdl', 3, 8, 80, 2.5], ['legpress', 3, 12, 160, 10], ['calf', 3, 15, 60, 5], ['plank', 3, 1, 0, 0]] },
];

export function demoSnapshot(now = new Date(), { active = false } = {}) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let seed = 11;
  const rand = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  const months = {};
  const month = (key) => (months[key.slice(0, 7)] ??= {});

  // Workouts: Push, Pull, Legs in turn, three or four a week, for ten weeks.
  // Today is left for the next one (Pull), so Home shows it as up next.
  let turn = 0;
  const trainOn = [1, 3, 5, 6]; // Mon, Wed, Fri, Sat
  for (let back = 70; back >= 1; back -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    if (!trainOn.includes(d.getDay())) continue;
    if (d.getDay() === 6 && rand() < 0.55) continue;
    if (rand() < 0.12) continue; // a missed session now and then
    const day = DAYS[turn % 3];
    turn += 1;
    const weeksIn = Math.floor((70 - back) / 21);
    const key = keyOf(d);
    const startedAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 18, Math.floor(rand() * 40)).getTime();
    const minutes = 44 + Math.floor(rand() * 18);
    const id = `demo-${key}`;
    (month(key).workouts ??= {})[id] = {
      id,
      date: key,
      dayId: day.id,
      dayName: day.name,
      dayColor: day.color,
      status: 'done',
      startedAt,
      finishedAt: startedAt + minutes * 60000,
      exercises: day.ex.map(([exId, sets, reps, kg, step]) => ({
        exId,
        name: EXERCISES[exId].name,
        sets: Array.from({ length: sets }, (_, i) => ({
          kg: kg + step * weeksIn,
          reps: Math.max(1, reps - (i === sets - 1 && rand() < 0.4 ? 1 : 0)),
          done: true,
        })),
      })),
    };
  }

  // Today's workout in progress: the next day in turn, 38 minutes in, the first
  // exercise done and one set of the second.
  if (active) {
    const day = DAYS[turn % 3];
    const key = keyOf(today);
    const id = `demo-${key}`;
    const weeksIn = 3;
    let left = 4;
    (month(key).workouts ??= {})[id] = {
      id,
      date: key,
      dayId: day.id,
      dayName: day.name,
      dayColor: day.color,
      status: 'active',
      startedAt: now.getTime() - 38 * 60000 - 12000,
      exercises: day.ex.map(([exId, sets, reps, kg, step]) => ({
        exId,
        name: EXERCISES[exId].name,
        sets: Array.from({ length: sets }, () => ({ kg: kg + step * weeksIn, reps, done: left-- > 0 })),
      })),
    };
  }

  // Weigh-ins every two or three days, drifting from 81.2 to 78.4 kg.
  for (let back = 40; back >= 0; back -= 2 + (back % 3 === 0 ? 1 : 0)) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    const kg = Math.round((78.4 + (back / 40) * 2.8 + (rand() - 0.5) * 0.5) * 10) / 10;
    (month(keyOf(d)).weights ??= {})[keyOf(d)] = back === 0 ? 78.4 : kg;
  }

  // Today's meals.
  const todayKey = keyOf(today);
  const at = (h) => new Date(today.getFullYear(), today.getMonth(), today.getDate(), h).getTime();
  month(todayKey).food = {
    [todayKey]: {
      f1: { name: 'Greek yogurt bowl', meal: 'breakfast', kcal: 340, protein: 28, carbs: 38, fat: 8, servings: 1, at: at(8) },
      f2: { name: 'Coffee with milk', meal: 'breakfast', kcal: 80, protein: 4, carbs: 6, fat: 4, servings: 1, at: at(8) + 1 },
      f3: { name: 'Chicken rice bowl', meal: 'lunch', kcal: 680, protein: 48, carbs: 82, fat: 16, servings: 1, at: at(13) },
      f4: { name: 'Protein shake', meal: 'snack', kcal: 220, protein: 32, carbs: 10, fat: 4, servings: 1, at: at(16) },
      f5: { name: 'Banana', meal: 'snack', kcal: 105, protein: 1, carbs: 27, fat: 0, servings: 1, at: at(16) + 1 },
    },
  };

  return {
    profile: {
      settings: { weeklyGoal: 3, restSeconds: 120 },
      exercises: EXERCISES,
      days: DAYS.map((d) => ({ id: d.id, name: d.name, color: d.color, exercises: d.ex.map(([exId, sets, reps, kg]) => ({ exId, sets, reps, kg })) })),
      nutrition: { calories: 2400, protein: 160, carbs: 260, fat: 75, goalWeight: 76, goalDate: null, startWeight: 81.2, body: null },
      username: 'test_lifter',
    },
    months,
  };
}
