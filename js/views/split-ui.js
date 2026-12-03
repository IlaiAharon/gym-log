// Pieces shared by the Split screens: the My split / Programs / Exercises
// switcher, exercise photos, and adding a library exercise to a day.
import { h, ICONS, toast, actionSheet, promptDialog } from '../ui.js';
import { exercisePhotoUrl } from '../training/exercises.js';

const TABS = [
  { id: 'split', label: 'My split', href: '#/split' },
  { id: 'programs', label: 'Programs', href: '#/programs' },
  { id: 'exercises', label: 'Exercises', href: '#/exercises' },
];

export function splitTabs(active) {
  return h(
    'nav',
    { class: 'seg', 'aria-label': 'Split sections' },
    TABS.map((t) =>
      h('a', { class: t.id === active ? 'seg-item is-active' : 'seg-item', href: t.href, 'aria-current': t.id === active ? 'page' : undefined }, t.label),
    ),
  );
}

// The exercise's photo, or a plain tile with a dumbbell while there isn't one.
export function exercisePhoto(exercise, { thumb = false, alt = '' } = {}) {
  const box = h('span', { class: thumb ? 'ex-photo ex-thumb' : 'ex-photo' });
  const missing = () => {
    box.classList.add('is-missing');
    box.innerHTML = ICONS.dumbbell;
  };
  const src = exercisePhotoUrl(exercise, { thumb });
  if (!src) {
    missing();
    return box;
  }
  // loading is set before src, or the image starts downloading straight away.
  const img = h('img', {
    loading: thumb ? 'lazy' : 'eager',
    decoding: 'async',
    width: thumb ? '160' : '800',
    height: thumb ? '160' : '450',
    alt,
    src,
  });
  img.addEventListener(
    'error',
    () => {
      img.remove();
      missing();
    },
    { once: true },
  );
  box.append(img);
  return box;
}

// "Add to a day" for a library exercise: pick one of the user's days (or make
// one). Resolves the day id it went into, or null.
export async function addToDaySheet({ repo, exercise }) {
  const days = repo.getDays();
  const inDay = (d) => d.exercises.some((t) => repo.exerciseName(t.exId).toLowerCase() === exercise.name.toLowerCase());
  const picked = await actionSheet({
    title: `Add ${exercise.name} to`,
    actions: [
      ...days.map((d) => ({ id: d.id, label: inDay(d) ? `${d.name} · already there` : d.name })),
      { id: '__new', label: days.length ? 'A new day' : 'A new day (your first)' },
    ],
  });
  if (!picked) return null;
  let dayId = picked;
  if (picked === '__new') {
    const name = await promptDialog({ title: 'New workout day', label: 'Day name', placeholder: 'For example Push', confirmLabel: 'Add day' });
    if (!name) return null;
    dayId = repo.addDay(name);
    if (!dayId) return null;
  }
  repo.addExerciseToDay(dayId, exercise.name, exercise);
  toast(`Added to ${repo.getDay(dayId)?.name ?? 'your day'}`);
  return dayId;
}
