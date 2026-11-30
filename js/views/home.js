// Home: this week at a glance, the next day in the rotation (or the workout in
// progress) as the main card, then the rest of the split.
import { h, clear, ICONS } from '../ui.js';
import { dateKey, formatLongDate, formatDayMonth, formatKg, suggestNextDay, countSets, weekSummary } from '../logic.js';

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const PREVIEW = 4; // exercises listed on the next-day card

export const title = 'Today';

export function kicker() {
  return formatLongDate(dateKey());
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function render(el, { repo, navigate }) {
  const start = (dayId) => {
    if (repo.startWorkout(dayId)) navigate('#/workout');
  };

  const draw = () => {
    clear(el).append(content());
  };

  function weekCard() {
    const { days, count } = weekSummary(repo.getWorkouts());
    const goal = repo.getSettings().weeklyGoal;
    return h(
      'section',
      { class: 'card week-card', 'aria-label': 'This week' },
      h(
        'div',
        { class: 'week-head' },
        h('h2', { class: 'week-title' }, 'This week'),
        h('p', { class: 'meta' }, `${count} of ${plural(goal, 'workout', 'workouts')}`),
      ),
      h(
        'ol',
        { class: 'week-days', 'aria-hidden': 'true' },
        days.map((d, i) =>
          h(
            'li',
            { class: [d.gym && 'is-gym', d.isToday && 'is-today', d.isFuture && 'is-future'].filter(Boolean).join(' ') },
            h('span', { class: 'week-letter' }, LETTERS[i]),
            h('span', { class: 'week-date' }, String(Number(d.key.slice(8)))),
          ),
        ),
      ),
    );
  }

  function lastDone(day, workouts) {
    const last = workouts.find((w) => w.status === 'done' && w.dayId === day.id);
    return last ? `last done ${formatDayMonth(last.date)}` : 'not done yet';
  }

  function nextCard(day, workouts) {
    const sets = day.exercises.reduce((sum, t) => sum + t.sets, 0);
    const shown = day.exercises.slice(0, PREVIEW);
    const position = repo.getDays().findIndex((d) => d.id === day.id) + 1;
    return h(
      'section',
      { class: 'card next-card', 'aria-label': `Up next: ${day.name}` },
      h('p', { class: 'next-label' }, h('span', {}, 'Up next'), h('span', {}, `Day ${position} of ${repo.getDays().length}`)),
      h('h2', { class: 'next-name' }, day.name),
      h(
        'p',
        { class: 'meta' },
        day.exercises.length
          ? `${plural(day.exercises.length, 'exercise', 'exercises')} · ${plural(sets, 'set', 'sets')} · ${lastDone(day, workouts)}`
          : 'No exercises yet. Add them in Split.',
      ),
      shown.length
        ? h(
            'ol',
            { class: 'next-list' },
            shown.map((t, i) =>
              h(
                'li',
                { class: 'next-ex' },
                h('span', { class: 'num' }, String(i + 1)),
                h('span', { class: 'next-ex-name' }, repo.exerciseName(t.exId)),
                h('span', { class: 'next-ex-target' }, `${t.sets} × ${t.reps}${t.kg ? ` · ${formatKg(t.kg)} kg` : ''}`),
              ),
            ),
          )
        : null,
      day.exercises.length > PREVIEW ? h('p', { class: 'next-more' }, `and ${day.exercises.length - PREVIEW} more`) : null,
      h('button', { class: 'btn btn-big', type: 'button', onclick: () => start(day.id) }, 'Start workout'),
    );
  }

  function progressCard(active) {
    const { done, total } = countSets(active);
    const minutes = Math.max(0, Math.round((Date.now() - active.startedAt) / 60000));
    const when = active.date === dateKey() ? `${minutes} min` : formatDayMonth(active.date);
    return h(
      'section',
      { class: 'card next-card', 'aria-label': `${active.dayName} in progress` },
      h('p', { class: 'next-label' }, h('span', {}, 'In progress'), h('span', {}, when)),
      h('h2', { class: 'next-name' }, active.dayName),
      h(
        'div',
        { class: 'progress', 'aria-hidden': 'true' },
        h('span', { class: 'progress-fill', style: `--progress:${total ? (done / total) * 100 : 0}%` }),
      ),
      h('p', { class: 'meta' }, `${done} of ${plural(total, 'set', 'sets')} done`),
      h('a', { class: 'btn btn-big', href: '#/workout' }, 'Resume workout'),
    );
  }

  function routineRow(day, workouts, canStart) {
    const count = day.exercises.length;
    return h(
      'li',
      { class: 'card routine' },
      h('span', { class: 'stripe', style: `--swatch:${repo.colorOf(day.id).bg}`, 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'routine-text' },
        h('h3', { class: 'routine-name' }, day.name),
        h('p', { class: 'meta' }, `${plural(count, 'exercise', 'exercises')} · ${lastDone(day, workouts)}`),
      ),
      canStart
        ? h('button', {
            class: 'play-btn',
            type: 'button',
            'aria-label': `Start ${day.name}`,
            html: ICONS.play,
            onclick: () => start(day.id),
          })
        : null,
    );
  }

  function content() {
    const active = repo.getActiveWorkout();
    const days = repo.getDays();
    const workouts = repo.getWorkouts();

    if (!days.length) {
      return h(
        'div',
        { class: 'page' },
        weekCard(),
        h(
          'div',
          { class: 'empty next-card' },
          h('h2', { class: 'empty-title' }, 'Create your split'),
          h(
            'p',
            { class: 'empty-body' },
            'Add the days you rotate through, like Push, Pull and Legs, with the exercises for each. Then start each workout from here.',
          ),
        ),
        h('div', { class: 'page-actions' }, h('a', { class: 'btn btn-big', href: '#/split' }, 'Create split')),
      );
    }

    const next = suggestNextDay(days, workouts);
    // With a workout in progress, the rest of the split is shown without Start
    // buttons, so a second workout can't be started by accident.
    const others = active ? days : days.filter((d) => d.id !== next.id);
    return h(
      'div',
      { class: 'page' },
      weekCard(),
      active ? progressCard(active) : nextCard(next, workouts),
      others.length ? h('h2', { class: 'section-title' }, active ? 'Your split' : 'Rest of your split', h('a', { href: '#/split' }, 'Edit')) : null,
      others.length ? h('ul', { class: 'routines' }, others.map((d) => routineRow(d, workouts, !active))) : null,
    );
  }

  return repo.subscribe(draw);
}
