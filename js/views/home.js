import { h, clear } from '../ui.js';
import { dateKey, formatLongDate, formatShortDate, suggestNextDay, countSets } from '../logic.js';

export const title = 'Today';

export function render(el, { repo, navigate }) {
  const start = (dayId) => {
    if (repo.startWorkout(dayId)) navigate('#/workout');
  };

  const draw = () => {
    clear(el).append(content());
  };

  function content() {
    const today = h('p', { class: 'page-date' }, formatLongDate(dateKey()));
    const active = repo.getActiveWorkout();
    const days = repo.getDays();

    if (active) {
      const { done, total } = countSets(active);
      return h(
        'section',
        { class: 'page home' },
        today,
        h(
          'div',
          { class: 'home-hero' },
          h('p', { class: 'hero-kicker' }, 'Workout in progress'),
          h('h2', { class: 'hero-day' }, active.dayName),
          h('p', { class: 'hero-detail' }, `${done} of ${total} sets done`),
        ),
        h('div', { class: 'page-actions' }, h('a', { class: 'btn btn-big', href: '#/workout' }, 'Resume workout')),
      );
    }

    if (!days.length) {
      return h(
        'section',
        { class: 'page home' },
        today,
        h(
          'div',
          { class: 'empty' },
          h('h2', { class: 'empty-title' }, 'Set up your split first'),
          h(
            'p',
            { class: 'empty-body' },
            'Add your training days, like Push, Pull and Legs, with the exercises for each. Then start logging from here.',
          ),
        ),
        h('div', { class: 'page-actions' }, h('a', { class: 'btn btn-big', href: '#/split' }, 'Set up split')),
      );
    }

    const workouts = repo.getWorkouts();
    const next = suggestNextDay(days, workouts);
    const lastDone = workouts.find((w) => w.status === 'done');
    const names = next.exercises.map((t) => repo.exerciseName(t.exId));
    const others = days.filter((d) => d.id !== next.id);

    return h(
      'section',
      { class: 'page home' },
      today,
      h(
        'div',
        { class: 'home-hero' },
        h('p', { class: 'hero-kicker' }, 'Next up'),
        h('h2', { class: 'hero-day' }, next.name),
        h(
          'p',
          { class: 'hero-detail' },
          names.length ? names.join(', ') : 'No exercises in this day yet. You can add them during the workout.',
        ),
        lastDone ? h('p', { class: 'hero-last' }, `Last workout: ${lastDone.dayName}, ${formatShortDate(lastDone.date)}`) : null,
      ),
      h(
        'div',
        { class: 'page-actions' },
        others.length
          ? h(
              'div',
              { class: 'other-days' },
              h('p', { class: 'other-days-label' }, 'Or start another day'),
              h(
                'div',
                { class: 'chip-row' },
                others.map((d) => h('button', { class: 'chip', type: 'button', onclick: () => start(d.id) }, d.name)),
              ),
            )
          : null,
        h('button', { class: 'btn btn-big', type: 'button', onclick: () => start(next.id) }, `Start ${next.name}`),
      ),
    );
  }

  return repo.subscribe(draw);
}
