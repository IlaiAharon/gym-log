import { h, clear } from '../ui.js';
import {
  dateKey,
  formatLongDate,
  formatDayMonth,
  suggestNextDay,
  countSets,
  weekSummary,
  formatKg,
  dayColor,
} from '../logic.js';

const HERO_MAX_EXERCISES = 5;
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

  function weekStrip() {
    const { days, count } = weekSummary(repo.getWorkouts());
    const goal = repo.getSettings().weeklyGoal;
    return h(
      'div',
      { class: 'week' },
      h(
        'div',
        { 'aria-hidden': 'true' },
        h(
          'div',
          { class: 'week-grid' },
          days.map((d) =>
            h('span', {
              class: ['week-day', d.gym && 'is-gym', d.isToday && 'is-today', d.isFuture && 'is-future'].filter(Boolean).join(' '),
            }),
          ),
        ),
        h('div', { class: 'week-grid' }, LETTERS.map((l) => h('span', { class: 'week-letter' }, l))),
      ),
      h(
        'p',
        { class: 'week-text' },
        h('strong', {}, `${count} of ${goal} this week`),
        count >= goal ? 'Goal reached' : `${goal - count} to go`,
      ),
    );
  }

  const heroStyle = (color) => `--hero-bg:${color.bg};--hero-fg:${color.fg}`;

  function targetText(t) {
    return t.kg > 0 ? `${t.sets} × ${t.reps} at ${formatKg(t.kg)}` : `${t.sets} × ${t.reps}`;
  }

  function content() {
    const active = repo.getActiveWorkout();
    const days = repo.getDays();

    if (active) {
      const { done, total } = countSets(active);
      const color = active.dayId && repo.getDay(active.dayId) ? repo.colorOf(active.dayId) : dayColor(active.dayColor);
      return h(
        'section',
        { class: 'page home' },
        weekStrip(),
        h(
          'div',
          { class: 'hero', style: heroStyle(color) },
          h('h2', { class: 'hero-name' }, active.dayName),
          h('p', { class: 'hero-status' }, `In progress. ${done} of ${total} sets done.`),
          h('div', { class: 'hero-empty' }),
          h('a', { class: 'btn hero-btn', href: '#/workout' }, 'Resume workout'),
        ),
      );
    }

    if (!days.length) {
      return h(
        'section',
        { class: 'page home' },
        h(
          'div',
          { class: 'empty', style: 'margin-top:auto' },
          h('h2', { class: 'empty-title' }, 'Set up your split'),
          h(
            'p',
            { class: 'empty-body' },
            'Add the days you rotate through, like Push, Pull and Legs, with the exercises for each. Then start each workout from here.',
          ),
        ),
        h('div', { class: 'page-actions' }, h('a', { class: 'btn btn-big', href: '#/split' }, 'Set up split')),
      );
    }

    const workouts = repo.getWorkouts();
    const next = suggestNextDay(days, workouts);
    const color = repo.colorOf(next.id);
    const lastOfDay = workouts.find((w) => w.status === 'done' && w.dayId === next.id);
    const others = days.filter((d) => d.id !== next.id);
    const shown = next.exercises.slice(0, HERO_MAX_EXERCISES);
    const hidden = next.exercises.length - shown.length;

    return h(
      'section',
      { class: 'page home' },
      weekStrip(),
      h(
        'div',
        { class: 'hero', style: heroStyle(color) },
        h('h2', { class: 'hero-name' }, next.name),
        next.exercises.length
          ? h(
              'ul',
              { class: 'hero-list' },
              shown.map((t) => h('li', {}, h('span', {}, repo.exerciseName(t.exId)), h('span', {}, targetText(t)))),
              hidden > 0 ? h('li', { class: 'hero-more' }, `and ${hidden} more`) : null,
            )
          : h('p', { class: 'hero-empty' }, 'No exercises in this day yet. You can add them during the workout.'),
        h('button', { class: 'btn hero-btn', type: 'button', onclick: () => start(next.id) }, `Start ${next.name}`),
      ),
      h(
        'p',
        { class: 'home-note' },
        lastOfDay
          ? `Last ${next.name} on ${formatDayMonth(lastOfDay.date)}: ${countSets(lastOfDay).done} sets done.`
          : `First time doing ${next.name}.`,
      ),
      others.length
        ? h(
            'div',
            { class: 'chip-row', role: 'group', 'aria-label': 'Start another day' },
            others.map((d) =>
              h(
                'button',
                { class: 'chip', type: 'button', onclick: () => start(d.id), 'aria-label': `Start ${d.name}` },
                h('span', { class: 'swatch', style: `--swatch:${repo.colorOf(d.id).bg}` }),
                d.name,
              ),
            ),
          )
        : null,
    );
  }

  return repo.subscribe(draw);
}
