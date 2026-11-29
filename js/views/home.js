// Home: this week's progress, then the split as routine cards. The next day
// in the rotation is marked and carries the primary Start button.
import { h, clear } from '../ui.js';
import { dateKey, formatLongDate, formatDayMonth, suggestNextDay, countSets, weekSummary } from '../logic.js';

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export function title() {
  return formatLongDate(dateKey());
}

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
      'div',
      { class: 'card week-card' },
      h(
        'div',
        { class: 'week-dots', 'aria-hidden': 'true' },
        days.map((d, i) =>
          h(
            'span',
            { class: ['week-dot', d.gym && 'is-gym', d.isToday && 'is-today', d.isFuture && 'is-future'].filter(Boolean).join(' ') },
            LETTERS[i],
          ),
        ),
      ),
      h('p', { class: 'week-summary' }, h('strong', {}, `${count}/${goal}`), 'this week'),
    );
  }

  function routineCard(day, isNext, workouts) {
    const names = day.exercises.map((t) => repo.exerciseName(t.exId));
    const last = workouts.find((w) => w.status === 'done' && w.dayId === day.id);
    return h(
      'article',
      { class: isNext ? 'card routine is-next' : 'card routine' },
      h(
        'div',
        { class: 'routine-head' },
        h('span', { class: 'swatch', style: `--swatch:${repo.colorOf(day.id).bg}`, 'aria-hidden': 'true' }),
        h('h3', { class: 'routine-name' }, day.name),
        isNext ? h('span', { class: 'badge' }, 'Next') : null,
      ),
      h('p', { class: 'routine-ex' }, names.length ? names.join(', ') : 'No exercises yet'),
      h('p', { class: 'routine-meta' }, last ? `Last done ${formatDayMonth(last.date)}` : 'Not done yet'),
      h(
        'button',
        { class: isNext ? 'btn' : 'btn btn-tonal', type: 'button', onclick: () => start(day.id) },
        `Start ${day.name}`,
      ),
    );
  }

  function content() {
    const active = repo.getActiveWorkout();
    const days = repo.getDays();
    const workouts = repo.getWorkouts();

    if (!days.length) {
      return h(
        'section',
        { class: 'page' },
        weekCard(),
        h('h2', { class: 'section-title' }, 'Your split'),
        h(
          'div',
          { class: 'empty' },
          h('h3', { class: 'empty-title' }, 'Create your split'),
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
    let progress = null;
    if (active) {
      const { done, total } = countSets(active);
      const minutes = Math.max(0, Math.round((Date.now() - active.startedAt) / 60000));
      progress = h(
        'div',
        { class: 'card progress-card' },
        h('h3', { class: 'routine-name' }, `${active.dayName} in progress`),
        h('p', { class: 'routine-meta' }, `${active.date === dateKey() ? `${minutes} min, ` : ''}${done} of ${total} sets done`),
        h('a', { class: 'btn', href: '#/workout' }, 'Resume workout'),
      );
    }

    return h(
      'section',
      { class: 'page' },
      progress,
      weekCard(),
      h('h2', { class: 'section-title' }, 'Your split', h('a', { href: '#/split' }, 'Edit')),
      h(
        'div',
        { class: 'routines' },
        days.map((d) => routineCard(d, !active && d.id === next.id, workouts)),
      ),
    );
  }

  return repo.subscribe(draw);
}
