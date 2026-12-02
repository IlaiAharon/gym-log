// Food › Today (#/food, or #/food/{date} for an earlier day): calories and
// macros against the daily goal, the next meal alert, what's been eaten in
// each meal, and body weight.
import { h, clear, ICONS, widget } from '../ui.js';
import { dateKey, addDays, formatLongDate, formatShortDate } from '../logic.js';
import {
  MEALS,
  sumTotals,
  entryTotals,
  formatKcal,
  formatServings,
  formatWeight,
  mealName,
  nextAlert,
  recentAlert,
} from '../nutrition.js';
import { getRecipe } from '../recipes/index.js';
import { foodTabs, addFoodSheet, editEntry, foodFacts, recipePhoto } from './food-ui.js';

// Today, or an earlier day from the address. Future days aren't shown.
function viewDate(params) {
  const today = dateKey();
  return /^\d{4}-\d{2}-\d{2}$/.test(params[0] ?? '') && params[0] < today ? params[0] : today;
}

export const title = 'Food';

export function kicker({ params }) {
  return formatLongDate(viewDate(params));
}

export function render(el, ctx) {
  const { repo, navigate, params } = ctx;
  const date = viewDate(params);
  const today = dateKey();

  function dateRow() {
    const prev = addDays(date, -1);
    const next = addDays(date, 1);
    const label = date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : formatShortDate(date);
    return h(
      'div',
      { class: 'date-row' },
      h('a', { class: 'icon-btn', href: `#/food/${prev}`, 'aria-label': `Show ${formatShortDate(prev)}`, html: ICONS.back }),
      h('span', { class: 'date-row-label', 'aria-live': 'polite' }, label),
      date === today
        ? h('span', { class: 'icon-btn', 'aria-hidden': 'true' })
        : h('a', { class: 'icon-btn', href: next === today ? '#/food' : `#/food/${next}`, 'aria-label': 'Next day', html: ICONS.chevron }),
    );
  }

  function macro(label, eaten, goal) {
    const over = eaten > goal * 1.05;
    return h(
      'div',
      { class: over ? 'macro is-over' : 'macro' },
      h('p', { class: 'caption' }, label),
      h('p', { class: 'macro-value' }, h('b', {}, String(Math.round(eaten))), ` / ${Math.round(goal)} g`),
      h('div', { class: 'progress', 'aria-hidden': 'true' }, h('span', { class: 'progress-fill', style: `--progress:${Math.min(100, (eaten / (goal || 1)) * 100)}%` })),
    );
  }

  function calorieCard(totals, targets) {
    if (!targets) {
      return h(
        'section',
        { class: 'card kcal-card' },
        h('p', { class: 'kcal-eaten' }, h('strong', {}, formatKcal(totals.kcal)), ' kcal eaten'),
        h(
          'p',
          { class: 'meta' },
          'Set a daily calorie goal to see what’s left each day. Gym Log can work it out from your height, weight and training.',
        ),
        h('a', { class: 'btn btn-big', href: '#/goals' }, 'Set your daily goal'),
      );
    }
    const left = targets.calories - totals.kcal;
    const over = left < 0;
    return widget({
      icon: ICONS.flame,
      title: 'Calories',
      meta: `Goal ${formatKcal(targets.calories)}`,
      href: '#/goals',
      label: `${formatKcal(totals.kcal)} of ${formatKcal(targets.calories)} kcal eaten, ${formatKcal(Math.abs(left))} ${over ? 'over' : 'left'}. Opens your goals.`,
      value: formatKcal(totals.kcal),
      unit: 'kcal',
      delta: h('span', { class: over ? 'kcal-left is-over' : 'kcal-left' }, `${formatKcal(Math.abs(left))} ${over ? 'over' : 'left'}`),
      cls: 'kcal-card',
      body: [
        h(
          'div',
          { class: 'progress kcal-progress', 'aria-hidden': 'true' },
          h('span', { class: over ? 'progress-fill is-over' : 'progress-fill', style: `--progress:${Math.min(100, (totals.kcal / (targets.calories || 1)) * 100)}%` }),
        ),
        h('div', { class: 'macros' }, macro('Protein', totals.protein, targets.protein), macro('Carbs', totals.carbs, targets.carbs), macro('Fat', totals.fat, targets.fat)),
      ],
    });
  }

  // The alert that just went off (last hour), or the next one later today.
  function nextMealCard() {
    if (date !== today) return null;
    const reminders = repo.getReminders();
    const now = new Date();
    const due = recentAlert(reminders, now, 60);
    const next = nextAlert(reminders, now);
    const pick = due ?? (next && dateKey(next.at) === today ? next : null);
    if (!pick) return null;
    const alert = pick.reminder;
    const recipe = alert.recipeId ? getRecipe(alert.recipeId) : null;
    return h(
      'section',
      { class: 'card next-meal', 'aria-label': due ? 'Time to eat' : 'Next meal' },
      h('span', { class: 'next-meal-time' }, alert.time),
      recipe ? recipePhoto(recipe, { thumb: true }) : null,
      h(
        'div',
        { class: 'next-meal-text' },
        h('p', { class: 'next-meal-label' }, due ? `Time to eat · ${mealName(alert.meal)}` : `Next · ${mealName(alert.meal)}`),
        h('p', { class: 'next-meal-what' }, alert.what || recipe?.name || mealName(alert.meal)),
        recipe ? h('p', { class: 'meta' }, foodFacts(recipe)) : null,
      ),
      recipe
        ? h('a', { class: 'btn btn-small', href: `#/recipe/${recipe.id}` }, 'Recipe')
        : h('button', { class: 'btn btn-small', type: 'button', onclick: () => addFoodSheet({ repo, date, meal: alert.meal }) }, 'Log'),
    );
  }

  function foodRow(entry) {
    const totals = entryTotals(entry);
    const servings = entry.servings ?? 1;
    const meta = [servings !== 1 ? formatServings(servings) : null, totals.protein ? `${Math.round(totals.protein)} g protein` : null].filter(Boolean).join(' · ');
    return h(
      'li',
      {},
      h(
        'button',
        { class: 'food-row', type: 'button', onclick: () => editEntry({ repo, date, entry, navigate }) },
        h('span', { class: 'food-text' }, h('span', { class: 'food-name' }, entry.name), meta ? h('span', { class: 'food-meta' }, meta) : null),
        h('span', { class: 'food-kcal' }, formatKcal(totals.kcal)),
      ),
    );
  }

  function mealCard(meal, entries) {
    const kcal = sumTotals(entries).kcal;
    return h(
      'section',
      { class: 'card meal-card', 'aria-label': meal.name },
      h(
        'div',
        { class: 'meal-head' },
        h('h2', { class: 'meal-name' }, meal.name),
        entries.length ? h('span', { class: 'meal-kcal' }, `${formatKcal(kcal)} kcal`) : null,
        h('button', {
          class: 'icon-btn meal-add',
          type: 'button',
          'aria-label': `Add to ${meal.name}`,
          html: ICONS.plus,
          onclick: () => addFoodSheet({ repo, date, meal: meal.id }),
        }),
      ),
      entries.length ? h('ul', { class: 'food-list' }, entries.map(foodRow)) : null,
    );
  }

  function weightRow() {
    const latest = repo.latestWeight();
    const goal = repo.getNutrition().goalWeight;
    let detail = 'Log your weight to see your progress.';
    if (latest) detail = `${formatWeight(latest.kg)} kg${goal ? ` · goal ${formatWeight(goal)} kg` : ''}${latest.date === today ? '' : ` · last ${formatShortDate(latest.date)}`}`;
    return h(
      'a',
      { class: 'card link-row', href: '#/weight' },
      h('span', { class: 'link-row-text' }, h('span', { class: 'link-row-title' }, 'Body weight'), h('span', { class: 'meta' }, detail)),
      h('span', { class: 'chev', html: ICONS.chevron }),
    );
  }

  function content() {
    const entries = repo.getFoodDay(date);
    const totals = sumTotals(entries);
    return h(
      'div',
      { class: 'page food-page' },
      foodTabs('food'),
      dateRow(),
      nextMealCard(),
      calorieCard(totals, repo.getTargets()),
      MEALS.map((m) => mealCard(m, entries.filter((e) => (MEALS.some((x) => x.id === e.meal) ? e.meal : 'snack') === m.id))),
      date === today ? weightRow() : null,
    );
  }

  function draw() {
    const scroll = el.scrollTop;
    clear(el).append(content());
    el.scrollTop = scroll;
  }

  // Keep "next meal" current while the screen stays open.
  const tick = setInterval(draw, 60000);
  const stop = repo.subscribe(draw);
  return () => {
    clearInterval(tick);
    stop();
  };
}
