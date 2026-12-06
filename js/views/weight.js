// Food › Weight (#/weight): current weight against the goal, a log for today,
// the chart over time and every weigh-in.
import { h, clear, toast, actionSheet, confirmDialog, openSheet } from '../ui.js';
import { dateKey, addDays, parseKg, formatShortDate, formatDayMonth, parseDateKey } from '../logic.js';
import { formatWeight, formatSigned, weightTrend, weightChange, goalSummary } from '../nutrition.js';
import { MIN_WEIGHT, MAX_WEIGHT } from '../repo.js';
import { lineChart } from '../charts.js';
import { foodTabs, numberSheet } from './food-ui.js';

const RANGES = [
  { id: '1m', label: '1M', days: 31 },
  { id: '3m', label: '3M', days: 92 },
  { id: '6m', label: '6M', days: 183 },
  { id: '1y', label: '1Y', days: 365 },
  { id: 'all', label: 'All', days: null },
];
const HISTORY = 10;

const longDate = (key) => parseDateKey(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export const title = 'Weight';

export function kicker({ repo }) {
  const goal = repo.getNutrition().goalWeight;
  return goal ? `Goal ${formatWeight(goal)} kg` : 'Body weight';
}

export function render(el, ctx) {
  const { repo } = ctx;
  const view = { range: '3m', sel: null, showAll: false };
  const today = dateKey();

  // Green-ish (better) when moving towards the goal, coral when away from it.
  const tone = (change, toGo) => {
    if (!change || toGo === null || toGo === undefined || Math.abs(toGo) < 0.05) return '';
    return Math.sign(change) === Math.sign(toGo) ? 'is-better' : 'is-worse';
  };

  function heroCard(series, nutrition) {
    const latest = series[series.length - 1];
    const trend = weightTrend(series, today);
    const change = weightChange(series, today, 30);
    const summary = goalSummary({
      current: latest.kg,
      goal: nutrition.goalWeight,
      start: nutrition.startWeight,
      goalDate: nutrition.goalDate,
      trend,
      todayKey: today,
    });
    const lines = [];
    if (summary?.reached) lines.push('Goal reached. Set a new one, or keep your weight steady.');
    else if (summary) {
      if (summary.eta) lines.push(`At your current pace (${formatSigned(trend, 2)} kg a week) you’ll get there around ${formatShortDate(summary.eta)}.`);
      else if (trend !== null) lines.push(`Over the last 4 weeks you’ve averaged ${formatSigned(trend, 2)} kg a week.`);
      if (summary.perWeekNeeded !== null) lines.push(`To reach it by ${formatShortDate(nutrition.goalDate)} you need ${formatSigned(summary.perWeekNeeded, 2)} kg a week.`);
    } else if (trend !== null) lines.push(`Over the last 4 weeks you’ve averaged ${formatSigned(trend, 2)} kg a week.`);

    return h(
      'section',
      { class: 'card weight-card' },
      h(
        'div',
        { class: 'weight-hero' },
        h('p', { class: 'weight-now' }, formatWeight(latest.kg), h('small', {}, ' kg')),
        change
          ? h('p', { class: `weight-change ${tone(change.kg, summary?.toGo)}` }, `${formatSigned(change.kg)} kg`, h('small', {}, ` since ${formatDayMonth(change.since)}`))
          : null,
      ),
      h('p', { class: 'meta' }, latest.date === today ? 'Weighed today' : `Last weighed ${formatShortDate(latest.date)}`),
      summary
        ? [
            h(
              'div',
              { class: 'goal-line' },
              h('span', {}, `Goal ${formatWeight(nutrition.goalWeight)} kg`),
              h('span', {}, summary.reached ? 'Reached' : `${formatWeight(Math.abs(summary.toGo))} kg to ${summary.toGo < 0 ? 'lose' : 'gain'}`),
            ),
            h('div', { class: 'progress progress-thick', 'aria-hidden': 'true' }, h('span', { class: 'progress-fill', style: `--progress:${Math.round(summary.progress * 100)}%` })),
            nutrition.startWeight != null
              ? h('div', { class: 'goal-ends' }, h('span', {}, `Start ${formatWeight(nutrition.startWeight)}`), h('span', {}, `${Math.round(summary.progress * 100)}%`))
              : null,
          ]
        : null,
      lines.map((text) => h('p', { class: 'row-detail weight-note' }, text)),
    );
  }

  function logCard(series) {
    const todays = series.find((p) => p.date === today);
    const input = h('input', {
      class: 'field',
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      maxlength: '6',
      placeholder: series.length ? formatWeight(series[series.length - 1].kg) : '80.0',
      value: todays ? formatWeight(todays.kg) : '',
      'aria-label': 'Today’s weight in kg',
    });
    const status = h('p', { class: 'field-status', 'data-tone': 'bad', 'aria-live': 'polite' });
    const save = () => {
      const kg = parseKg(input.value);
      if (kg === null || kg < MIN_WEIGHT || kg > MAX_WEIGHT) {
        status.textContent = `Type your weight in kg, between ${MIN_WEIGHT} and ${MAX_WEIGHT}.`;
        input.focus();
        return;
      }
      input.blur(); // first, so the redraw that follows isn't skipped
      repo.setWeight(today, kg);
      toast(`Saved ${formatWeight(kg)} kg for today`);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') save();
    });
    return h(
      'section',
      { class: 'card' },
      h('h2', { class: 'card-title' }, todays ? 'Today’s weight' : 'Log today’s weight'),
      h('div', { class: 'log-row' }, h('span', { class: 'unit-field' }, input, h('span', { class: 'unit' }, 'kg')), h('button', { class: 'btn', type: 'button', onclick: save }, todays ? 'Update' : 'Save')),
      status,
      h('p', { class: 'meta' }, 'Weigh yourself at the same time each day, ideally in the morning before eating.'),
      h('button', { class: 'btn btn-quiet btn-small log-other', type: 'button', onclick: () => logOtherDay(series) }, 'Log an earlier day'),
    );
  }

  // A weigh-in you forgot to log: pick the day, then the weight.
  async function logOtherDay(series) {
    const saved = await openSheet('other-day-title', (close) => {
      const yesterday = addDays(today, -1);
      const date = h('input', { class: 'field', type: 'date', value: yesterday, max: yesterday, required: true, 'aria-label': 'Day' });
      const kg = h('input', {
        class: 'field',
        type: 'text',
        inputmode: 'decimal',
        autocomplete: 'off',
        maxlength: '6',
        enterkeyhint: 'done',
        placeholder: series.length ? formatWeight(series[series.length - 1].kg) : '80.0',
        'aria-label': 'Weight in kg',
      });
      const status = h('p', { class: 'field-status', 'data-tone': 'bad', 'aria-live': 'polite' });
      const submit = () => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date.value) || date.value >= today) {
          status.textContent = 'Pick a day before today.';
          return;
        }
        const value = parseKg(kg.value);
        if (value === null || value < MIN_WEIGHT || value > MAX_WEIGHT) {
          status.textContent = `Type your weight in kg, between ${MIN_WEIGHT} and ${MAX_WEIGHT}.`;
          kg.focus();
          return;
        }
        repo.setWeight(date.value, value);
        close({ date: date.value, kg: value });
      };
      kg.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submit();
      });
      return [
        h('h2', { id: 'other-day-title', class: 'sheet-title' }, 'Log an earlier day'),
        h('label', { class: 'field-label' }, 'Day', date),
        h('label', { class: 'field-label' }, 'Weight', h('span', { class: 'unit-field' }, kg, h('span', { class: 'unit' }, 'kg'))),
        status,
        h(
          'div',
          { class: 'sheet-actions' },
          h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(null) }, 'Cancel'),
          h('button', { class: 'btn', type: 'button', onclick: submit }, 'Save'),
        ),
      ];
    });
    if (saved) toast(`Saved ${formatWeight(saved.kg)} kg for ${formatShortDate(saved.date)}`);
  }

  function chartCard(series, goal) {
    const range = RANGES.find((r) => r.id === view.range);
    const from = range.days ? addDays(today, -range.days) : '';
    let points = series.filter((p) => p.date >= from);
    if (points.length < 2) points = series.slice(-2);
    const sel = view.sel !== null && view.sel < points.length ? view.sel : null;
    const shown = sel !== null ? points[sel] : points[points.length - 1];
    return h(
      'section',
      { class: 'card chart-card' },
      h(
        'div',
        { class: 'chip-row range-row', role: 'radiogroup', 'aria-label': 'Time range' },
        RANGES.map((r) =>
          h(
            'button',
            {
              class: 'chip',
              type: 'button',
              role: 'radio',
              'aria-checked': String(r.id === view.range),
              onclick: () => {
                view.range = r.id;
                view.sel = null;
                draw();
              },
            },
            r.label,
          ),
        ),
      ),
      lineChart({
        points: points.map((p) => ({ date: p.date, value: p.kg })),
        selected: sel,
        goal: goal ?? null,
        label: `Body weight, ${points.length} weigh-ins, from ${formatWeight(points[0].kg)} to ${formatWeight(points[points.length - 1].kg)} kg`,
        onSelect: (i) => {
          view.sel = view.sel === i ? null : i;
          draw();
        },
      }),
      h('p', { class: 'chart-detail', 'aria-live': 'polite' }, `${formatShortDate(shown.date)} · ${formatWeight(shown.kg)} kg`),
    );
  }

  async function goalSheet(nutrition, latest) {
    const goal = await numberSheet({
      title: nutrition.goalWeight ? 'Change your goal' : 'Set a weight goal',
      label: 'Goal weight',
      value: nutrition.goalWeight ? formatWeight(nutrition.goalWeight) : '',
      unit: 'kg',
      confirmLabel: 'Next',
    });
    if (goal === null) return;
    if (goal < MIN_WEIGHT || goal > MAX_WEIGHT) {
      toast(`Choose a goal between ${MIN_WEIGHT} and ${MAX_WEIGHT} kg.`);
      return;
    }
    const when = await actionSheet({
      title: 'By when?',
      actions: [
        { id: '0', label: 'No date' },
        { id: '56', label: 'In 8 weeks' },
        { id: '91', label: 'In 3 months' },
        { id: '182', label: 'In 6 months' },
        { id: '365', label: 'In a year' },
      ],
    });
    if (when === null) return;
    const goalDate = when === '0' ? null : addDays(today, Number(when));
    repo.setWeightGoal(goal, goalDate);
    const diff = latest ? goal - latest.kg : 0;
    toast(latest ? `Goal set: ${formatWeight(Math.abs(diff))} kg to ${diff < 0 ? 'lose' : 'gain'}` : 'Goal set');
  }

  function goalCard(nutrition, latest) {
    const summary = nutrition.goalWeight
      ? `${formatWeight(nutrition.goalWeight)} kg${nutrition.goalDate ? ` by ${longDate(nutrition.goalDate)}` : ''}`
      : 'No goal yet. Set one to see how far you have to go and when you’ll get there.';
    return h(
      'section',
      { class: 'card' },
      h('h2', { class: 'card-title' }, 'Weight goal'),
      h('p', { class: 'row-detail' }, summary),
      h(
        'div',
        { class: 'button-row' },
        h('button', { class: 'btn btn-tonal btn-small', type: 'button', onclick: () => goalSheet(nutrition, latest) }, nutrition.goalWeight ? 'Change goal' : 'Set a goal'),
        nutrition.goalWeight
          ? h(
              'button',
              {
                class: 'btn btn-quiet btn-small',
                type: 'button',
                onclick: async () => {
                  const ok = await confirmDialog({ title: 'Remove your weight goal?', body: 'Your weigh-ins stay.', confirmLabel: 'Remove goal' });
                  if (ok) repo.clearWeightGoal();
                },
              },
              'Remove',
            )
          : null,
      ),
    );
  }

  async function editWeighIn(point) {
    const choice = await actionSheet({
      title: `${formatShortDate(point.date)} · ${formatWeight(point.kg)} kg`,
      actions: [
        { id: 'edit', label: 'Change weight' },
        { id: 'delete', label: 'Delete', danger: true },
      ],
    });
    if (choice === 'edit') {
      const kg = await numberSheet({ title: formatShortDate(point.date), label: 'Weight', value: formatWeight(point.kg), unit: 'kg' });
      if (kg !== null && !repo.setWeight(point.date, kg)) toast(`Type a weight between ${MIN_WEIGHT} and ${MAX_WEIGHT} kg.`);
    } else if (choice === 'delete') {
      repo.deleteWeight(point.date);
      toast('Weigh-in deleted', { action: 'Undo', onAction: () => repo.setWeight(point.date, point.kg) });
    }
  }

  function historyCard(series) {
    const rows = [...series].reverse();
    const shown = view.showAll ? rows : rows.slice(0, HISTORY);
    return [
      h('h2', { class: 'section-title' }, h('span', {}, 'Weigh-ins'), h('span', { class: 'meta' }, String(series.length))),
      h(
        'section',
        { class: 'card list-card' },
        h(
          'ul',
          { class: 'weigh-list' },
          shown.map((p) => {
            const index = series.indexOf(p);
            const prev = series[index - 1];
            const diff = prev ? p.kg - prev.kg : null;
            return h(
              'li',
              {},
              h(
                'button',
                { class: 'weigh-row', type: 'button', onclick: () => editWeighIn(p) },
                h('span', { class: 'weigh-date' }, formatShortDate(p.date)),
                h('span', { class: 'weigh-diff' }, diff === null ? '' : `${formatSigned(diff)}`),
                h('span', { class: 'weigh-kg' }, `${formatWeight(p.kg)} kg`),
              ),
            );
          }),
        ),
        rows.length > HISTORY
          ? h(
              'button',
              {
                class: 'btn btn-quiet list-more',
                type: 'button',
                onclick: () => {
                  view.showAll = !view.showAll;
                  draw();
                },
              },
              view.showAll ? 'Show fewer' : `Show all ${rows.length}`,
            )
          : null,
      ),
    ];
  }

  function content() {
    const series = repo.getWeights();
    const nutrition = repo.getNutrition();
    const latest = series[series.length - 1] ?? null;
    if (!latest) {
      return h(
        'div',
        { class: 'page' },
        foodTabs('weight'),
        h(
          'div',
          { class: 'empty' },
          h('h2', { class: 'empty-title' }, 'Track your weight'),
          h('p', { class: 'empty-body' }, 'Log your weight every few days. Gym Log draws the trend, and tells you when you’ll reach your goal.'),
        ),
        logCard(series),
        goalCard(nutrition, latest),
      );
    }
    return h(
      'div',
      { class: 'page' },
      foodTabs('weight'),
      heroCard(series, nutrition),
      logCard(series),
      series.length >= 2 ? chartCard(series, nutrition.goalWeight) : null,
      goalCard(nutrition, latest),
      historyCard(series),
    );
  }

  function draw() {
    const scroll = el.scrollTop;
    const focused = document.activeElement;
    if (focused?.matches?.('.view input') && el.contains(focused)) return; // don't wipe a field mid-typing
    clear(el).append(content());
    ctx.refreshTitle?.();
    el.scrollTop = scroll;
  }

  return repo.subscribe(draw);
}
