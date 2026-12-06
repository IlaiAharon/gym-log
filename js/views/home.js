// Home: the dashboard. The next day in the rotation (or the workout in
// progress) as the hero, then the last 30 days at a glance, volume and sets
// trends, and body weight when it's logged.
import { h, clear, ICONS, actionSheet, chip, statTile, widget, deltaBadge, formatCompact } from '../ui.js';
import { dateKey, addDays, formatLongDate, formatDayMonth, suggestNextDay, countSets } from '../logic.js';
import { periodTotals, deltaPct, weeklyVolume, weekSets, typicalDuration, recentDays } from '../stats.js';
import { weightChange, formatWeight } from '../nutrition.js';
import { areaSpark, barsWeek } from '../charts.js';

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export const title = 'Today';

export function kicker() {
  return formatLongDate(dateKey());
}

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function render(el, { repo, navigate }) {
  // A day picked from the hero's day menu, instead of the suggested one.
  let pickedId = null;

  const start = (dayId) => {
    if (repo.startWorkout(dayId)) navigate('#/workout');
  };

  const draw = () => {
    clear(el).append(content());
  };

  async function pickDay(days, current) {
    const id = await actionSheet({
      title: 'Which day?',
      actions: days.map((d, i) => ({
        id: d.id,
        label: `${d.name}${d.id === current.id ? ' · selected' : ''}`,
        detail: `Day ${i + 1} · ${plural(d.exercises.length, 'exercise', 'exercises')}`,
      })),
    });
    if (!id) return;
    pickedId = id;
    draw();
  }

  function heroCard(day, days, workouts) {
    const sets = day.exercises.reduce((sum, t) => sum + t.sets, 0);
    const position = days.findIndex((d) => d.id === day.id) + 1;
    const minutes = typicalDuration(workouts, day.id);
    const hasExercises = day.exercises.length > 0;
    return h(
      'section',
      { class: 'card hero', 'aria-label': `Up next: ${day.name}` },
      h('p', { class: 'caption' }, `${pickedId ? 'Chosen' : 'Up next'} · Day ${position} of ${days.length}`),
      h(
        'button',
        {
          class: 'day-pill',
          type: 'button',
          'aria-label': `${day.name}. Choose another day`,
          onclick: () => pickDay(days, day),
        },
        h('span', { class: 'hero-text' }, day.name),
        days.length > 1 ? h('span', { class: 'day-pill-icon', html: ICONS.down }) : null,
      ),
      h(
        'div',
        { class: 'chips' },
        hasExercises
          ? [
              minutes ? chip(ICONS.clock, `~${minutes} min`) : null,
              chip(ICONS.dumbbell, plural(day.exercises.length, 'exercise', 'exercises')),
              chip(ICONS.layers, plural(sets, 'set', 'sets')),
            ]
          : chip(null, 'No exercises yet'),
      ),
      hasExercises
        ? h('button', { class: 'btn btn-big', type: 'button', onclick: () => start(day.id) }, h('span', { html: ICONS.play }), 'Start workout')
        : h('a', { class: 'btn btn-big', href: '#/split' }, 'Add exercises'),
    );
  }

  function progressCard(active) {
    const { done, total } = countSets(active);
    const minutes = Math.max(0, Math.round((Date.now() - active.startedAt) / 60000));
    const when = active.date === dateKey() && !active.reopened ? `${minutes} min` : formatDayMonth(active.date);
    return h(
      'section',
      { class: 'card hero', 'aria-label': `${active.dayName} in progress` },
      h('p', { class: 'caption' }, h('span', { class: 'now-dot', 'aria-hidden': 'true' }), `${active.reopened ? 'Editing' : 'In progress'} · ${when}`),
      h('span', { class: 'hero-text' }, active.dayName),
      h(
        'div',
        { class: 'hero-progress' },
        h('div', { class: 'progress', 'aria-hidden': 'true' }, h('span', { class: 'progress-fill', style: `--progress:${total ? (done / total) * 100 : 0}%` })),
        h('p', { class: 'caption' }, `${done} of ${plural(total, 'set', 'sets')} done`),
      ),
      h('a', { class: 'btn btn-big', href: '#/workout' }, h('span', { html: ICONS.play }), active.reopened ? 'Back to editing' : 'Resume workout'),
    );
  }

  function tiles(workouts, today, hasHistory) {
    const now = periodTotals(workouts, 30, today);
    const before = periodTotals(workouts, 30, addDays(today, -30));
    const tile = (icon, value, unit, label, key) =>
      statTile({
        icon,
        value: hasHistory ? value : '—',
        unit: hasHistory ? unit : '',
        label,
        delta: hasHistory ? deltaBadge(deltaPct(now[key], before[key])) : null,
      });
    return h(
      'div',
      { class: 'tiles', 'aria-label': 'Last 30 days compared with the 30 before' },
      tile(ICONS.dumbbell, now.workouts, '', 'Workouts', 'workouts'),
      tile(ICONS.layers, now.sets, '', 'Sets', 'sets'),
      tile(ICONS.weight, formatCompact(now.volume), 'kg', 'Volume', 'volume'),
    );
  }

  function monthCard(workouts, today) {
    const days = recentDays(workouts, 30, today);
    const count = days.filter((d) => d.trained).length;
    const goal = repo.getSettings().weeklyGoal;
    return widget({
      icon: ICONS.calendar,
      title: 'Last 30 days',
      meta: `${count} · goal ${goal}/wk`,
      href: '#/profile',
      label: `Last 30 days: ${plural(count, 'workout', 'workouts')}. Goal ${goal} a week. Opens Profile.`,
      body: [
        h(
          'div',
          { class: 'days30', 'aria-hidden': 'true' },
          days.map((d) => h('i', { class: ['cell', d.trained && 'is-done', d.isToday && 'is-today'].filter(Boolean).join(' ') })),
        ),
        h('div', { class: 'legend', 'aria-hidden': 'true' }, h('span', {}, h('i', { class: 'is-done' }), 'Trained'), h('span', {}, h('i'), 'Rest')),
      ],
    });
  }

  function trendCards(workouts, today) {
    const weeks = weeklyVolume(workouts, 8, today);
    const last = weeks[weeks.length - 1].volume;
    const prev = weeks[weeks.length - 2].volume;
    const week = weekSets(workouts, today);
    return h(
      'div',
      { class: 'pair' },
      widget({
        icon: ICONS.weight,
        title: 'Volume',
        value: formatCompact(last),
        unit: 'kg',
        delta: deltaBadge(deltaPct(last, prev)),
        sub: 'Last 7 days',
        body: areaSpark({ values: weeks.map((w) => w.volume), label: 'Volume over the last 8 weeks' }),
        cls: 'has-spark',
      }),
      widget({
        icon: ICONS.layers,
        title: 'This week',
        value: week.total,
        unit: 'sets',
        delta: deltaBadge(deltaPct(week.total, week.lastWeek)),
        body: barsWeek({ values: week.perDay, letters: LETTERS, todayIndex: week.todayIndex, label: `Sets each day this week: ${week.perDay.join(', ')}` }),
      }),
    );
  }

  function weightCard(today) {
    const series = repo.getWeights();
    if (!series.length) return null;
    const latest = series[series.length - 1];
    const goal = repo.getNutrition().goalWeight;
    const change = weightChange(series, today, 7);
    const toGo = goal ? Math.round((goal - latest.kg) * 10) / 10 : null;
    return widget({
      icon: ICONS.scale,
      title: 'Body weight',
      href: '#/weight',
      value: formatWeight(latest.kg),
      unit: 'kg',
      delta: change ? deltaBadge(change.kg, { suffix: ' kg', digits: 1, invert: goal ? goal < latest.kg : false, neutral: !goal }) : null,
      sub: goal ? (toGo === 0 ? `At your goal · ${formatWeight(goal)} kg` : `${formatWeight(Math.abs(toGo))} kg to goal · ${formatWeight(goal)} kg`) : `Last weighed ${formatDayMonth(latest.date)}`,
      body: series.length > 1 ? areaSpark({ values: series.slice(-14).map((p) => p.kg), goal: goal ?? null, label: 'Recent weigh-ins' }) : null,
      cls: series.length > 1 ? 'has-spark' : '',
    });
  }

  function content() {
    const active = repo.getActiveWorkout();
    const days = repo.getDays();
    const workouts = repo.getWorkouts();
    const today = dateKey();
    const hasHistory = workouts.some((w) => w.status === 'done');

    let hero;
    if (active) hero = progressCard(active);
    else if (!days.length) {
      hero = h(
        'section',
        { class: 'card hero' },
        h('p', { class: 'caption' }, 'Get started'),
        h('span', { class: 'hero-text' }, 'Your split'),
        h('p', { class: 'hero-body' }, 'Add the days you rotate through, like Push, Pull and Legs, or start from a ready-made program.'),
        h('a', { class: 'btn btn-big', href: '#/split' }, 'Create split'),
      );
    } else {
      const picked = days.find((d) => d.id === pickedId);
      if (!picked) pickedId = null;
      hero = heroCard(picked ?? suggestNextDay(days, workouts), days, workouts);
    }

    return h(
      'div',
      { class: 'page dash' },
      hero,
      tiles(workouts, today, hasHistory),
      monthCard(workouts, today),
      hasHistory ? trendCards(workouts, today) : h('p', { class: 'card dash-empty' }, 'Your trends appear after your first workout.'),
      weightCard(today),
    );
  }

  return repo.subscribe(draw);
}
