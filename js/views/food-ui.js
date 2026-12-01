// Pieces shared by the Food screens: the Today / Recipes / Weight / Alerts
// switcher, the calorie ring, and the sheets for logging food and editing alerts.
import { h, clear, openSheet, stepper, toast, actionSheet } from '../ui.js';
import { s } from '../charts.js';
import { parseKg, dateKey, formatShortDate } from '../logic.js';
import {
  MEALS,
  ALL_DAYS,
  WEEKDAYS,
  mealName,
  mealForTime,
  formatKcal,
  formatQuantity,
  formatServings,
  describeDays,
} from '../nutrition.js';
import { RECIPES, CATEGORIES, findRecipes, getRecipe, categoryOf, photoUrl } from '../recipes/index.js';

const TABS = [
  { id: 'food', label: 'Today', href: '#/food' },
  { id: 'recipes', label: 'Recipes', href: '#/recipes' },
  { id: 'weight', label: 'Weight', href: '#/weight' },
  { id: 'alerts', label: 'Alerts', href: '#/alerts' },
];

export function foodTabs(active) {
  return h(
    'nav',
    { class: 'seg', 'aria-label': 'Food sections' },
    TABS.map((t) =>
      h('a', { class: t.id === active ? 'seg-item is-active' : 'seg-item', href: t.href, 'aria-current': t.id === active ? 'page' : undefined }, t.label),
    ),
  );
}

// Circular progress; fraction 0..1 (more is drawn full).
export function ring(fraction, over = false) {
  const r = 42;
  const length = 2 * Math.PI * r;
  const filled = length * Math.max(0, Math.min(1, fraction));
  return s(
    'svg',
    { class: 'ring', viewBox: '0 0 100 100', 'aria-hidden': 'true' },
    s('circle', { class: 'ring-track', cx: 50, cy: 50, r }),
    filled > 0 &&
      s('circle', {
        class: over ? 'ring-fill is-over' : 'ring-fill',
        cx: 50,
        cy: 50,
        r,
        'stroke-dasharray': `${filled.toFixed(1)} ${length.toFixed(1)}`,
        transform: 'rotate(-90 50 50)',
      }),
  );
}

// '450 kcal · 32 g protein'
export function foodFacts({ kcal, protein }) {
  return `${formatKcal(kcal)} kcal${protein ? ` · ${Math.round(protein)} g protein` : ''}`;
}

// A recipe's photo. thumb: the small square crop for lists. Until it loads (or
// if it can't, offline before it was ever seen) the frame shows a plain tile.
export function recipePhoto(recipe, { thumb = false, alt = '' } = {}) {
  // loading is set before src, or the image starts downloading straight away.
  const img = h('img', {
    class: thumb ? 'recipe-photo recipe-thumb' : 'recipe-photo',
    loading: thumb ? 'lazy' : 'eager',
    decoding: 'async',
    width: thumb ? '160' : '800',
    height: thumb ? '160' : '450',
    alt,
    src: photoUrl(recipe, { thumb }),
  });
  // A blank pixel keeps the tile without the browser's broken-image icon.
  img.addEventListener('error', () => {
    img.alt = '';
    img.src = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
  }, { once: true });
  return img;
}

export function recipeEntry(recipe) {
  return { name: recipe.name, kcal: recipe.kcal, protein: recipe.protein, carbs: recipe.carbs, fat: recipe.fat, recipeId: recipe.id };
}

// Radio chips for a meal. onPick(id) when one is chosen.
export function mealChips(selected, onPick) {
  let current = selected;
  const row = h('div', { class: 'chip-row meal-chips', role: 'radiogroup', 'aria-label': 'Meal' });
  const draw = () =>
    clear(row).append(
      ...MEALS.map((m) =>
        h(
          'button',
          {
            class: 'chip',
            type: 'button',
            role: 'radio',
            'aria-checked': String(m.id === current),
            onclick: () => {
              current = m.id;
              draw();
              onPick(m.id);
            },
          },
          m.name,
        ),
      ),
    );
  draw();
  row.setValue = (id) => {
    current = id;
    draw();
  };
  return row;
}

function numberInput(label, value = '') {
  return h('input', {
    class: 'field num-input',
    type: 'text',
    inputmode: 'decimal',
    autocomplete: 'off',
    maxlength: '6',
    placeholder: '0',
    value: value === null || value === undefined ? '' : String(value),
    'aria-label': label,
  });
}

// ---------- Adding food ----------

// Search recent foods and recipes, or type in calories. Resolves true when something was added.
export function addFoodSheet({ repo, date, meal = mealForTime() }) {
  return openSheet(
    'add-food-title',
    (close) => {
      let chosen = meal;
      const recent = repo.recentFoods();
      const search = h('input', {
        class: 'field',
        type: 'text',
        placeholder: 'Search recipes, or name a food',
        maxlength: '60',
        autocomplete: 'off',
        autocapitalize: 'sentences',
        enterkeyhint: 'search',
        'aria-label': 'Food name',
      });
      const list = h('div', { class: 'sheet-list picker-list' });
      const kcal = numberInput('Calories');
      const protein = numberInput('Protein in grams');
      const carbs = numberInput('Carbs in grams');
      const fat = numberInput('Fat in grams');
      const status = h('p', { class: 'field-status', 'data-tone': 'bad', 'aria-live': 'polite' });

      const add = (entry) => {
        repo.addFood(date, { ...entry, meal: chosen, servings: 1 });
        toast(`Added to ${mealName(chosen)}: ${entry.name}`);
        close(true);
      };

      const item = (name, detail, onclick) =>
        h('button', { class: 'sheet-item pick-item', type: 'button', onclick }, h('span', { class: 'pick-name' }, name), h('span', { class: 'pick-meta' }, detail));

      const render = () => {
        const text = search.value.trim().toLowerCase();
        const foods = recent.filter((f) => !text || f.name.toLowerCase().includes(text)).slice(0, text ? 10 : 6);
        const recipes = text
          ? findRecipes({ text }).slice(0, 25)
          : RECIPES.filter((r) => categoryOf(r).meal === chosen).slice(0, 12);
        clear(list).append(
          ...[
            foods.length ? h('p', { class: 'pick-head' }, text ? 'Your foods' : 'Recent') : null,
            ...foods.map((f) => item(f.name, foodFacts(f), () => add(f))),
            recipes.length ? h('p', { class: 'pick-head' }, text ? 'Recipes' : `${mealName(chosen)} recipes`) : null,
            ...recipes.map((r) => item(r.name, `${foodFacts(r)} per serving`, () => add(recipeEntry(r)))),
            !foods.length && !recipes.length
              ? h('p', { class: 'sheet-body' }, 'No matches. Type the calories below to add it as it is.')
              : null,
          ].filter(Boolean),
        );
      };

      const submit = () => {
        const value = parseKg(kcal.value);
        if (value === null) {
          status.textContent = 'Type the calories, or pick something from the list.';
          kcal.focus();
          return;
        }
        add({
          name: search.value.trim() || 'Quick add',
          kcal: value,
          protein: parseKg(protein.value) ?? 0,
          carbs: parseKg(carbs.value) ?? 0,
          fat: parseKg(fat.value) ?? 0,
        });
      };

      search.addEventListener('input', render);
      render();
      const labelled = (text, input) => h('label', { class: 'mini-label' }, text, input);
      return [
        h('h2', { id: 'add-food-title', class: 'sheet-title' }, date === dateKey() ? 'Add food' : `Add food for ${formatShortDate(date)}`),
        mealChips(chosen, (id) => {
          chosen = id;
          render();
        }),
        search,
        list,
        h(
          'div',
          { class: 'quick-add' },
          h('p', { class: 'chip-label' }, 'Or type it in'),
          h('div', { class: 'num-grid' }, labelled('kcal', kcal), labelled('Protein', protein), labelled('Carbs', carbs), labelled('Fat', fat)),
          status,
        ),
        h(
          'div',
          { class: 'sheet-actions' },
          h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(false) }, 'Cancel'),
          h('button', { class: 'btn', type: 'button', onclick: submit }, 'Add'),
        ),
      ];
    },
    { fullHeight: true },
  );
}

// Log servings of a recipe. Resolves true when logged.
export function logRecipeSheet({ repo, recipe, date }) {
  return openSheet('log-title', (close) => {
    let meal = categoryOf(recipe).meal;
    let servings = 1;
    const total = h('p', { class: 'sheet-body', 'aria-live': 'polite' });
    const update = () => {
      total.textContent = `${formatServings(servings)}: ${foodFacts({ kcal: recipe.kcal * servings, protein: recipe.protein * servings })}`;
    };
    update();
    return [
      h('h2', { id: 'log-title', class: 'sheet-title' }, `Log ${recipe.name}`),
      h('p', { class: 'chip-label' }, 'Meal'),
      mealChips(meal, (id) => (meal = id)),
      h('p', { class: 'chip-label' }, 'Servings'),
      stepper({
        value: 1,
        min: 0.5,
        max: 10,
        step: 0.5,
        label: 'servings',
        format: formatQuantity,
        onChange: (v) => {
          servings = v;
          update();
        },
      }),
      total,
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(false) }, 'Cancel'),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              repo.addFood(date, { ...recipeEntry(recipe), meal, servings });
              toast(`Logged to ${mealName(meal)}`);
              close(true);
            },
          },
          'Log it',
        ),
      ),
    ];
  });
}

function servingsSheet(entry) {
  return openSheet('servings-title', (close) => {
    let servings = entry.servings ?? 1;
    return [
      h('h2', { id: 'servings-title', class: 'sheet-title' }, entry.name),
      h('p', { class: 'sheet-body' }, `One serving is ${foodFacts(entry)}.`),
      stepper({ value: servings, min: 0.25, max: 20, step: 0.25, label: 'servings', format: formatQuantity, onChange: (v) => (servings = v) }),
      h('div', { class: 'sheet-spacer' }),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(null) }, 'Cancel'),
        h('button', { class: 'btn', type: 'button', onclick: () => close(servings) }, 'Save'),
      ),
    ];
  });
}

// Menu for a logged food: change servings, move, open the recipe, remove.
export async function editEntry({ repo, date, entry, navigate }) {
  const recipe = entry.recipeId ? getRecipe(entry.recipeId) : null;
  const choice = await actionSheet({
    title: entry.name,
    actions: [
      { id: 'servings', label: `Servings: ${formatQuantity(entry.servings ?? 1)}` },
      { id: 'move', label: `Move from ${mealName(entry.meal)}` },
      recipe ? { id: 'recipe', label: 'Open the recipe' } : null,
      { id: 'delete', label: 'Remove', danger: true },
    ].filter(Boolean),
  });
  if (choice === 'servings') {
    const servings = await servingsSheet(entry);
    if (servings) repo.updateFood(date, entry.id, { servings });
  } else if (choice === 'move') {
    const meal = await actionSheet({
      title: 'Move to',
      actions: MEALS.filter((m) => m.id !== entry.meal).map((m) => ({ id: m.id, label: m.name })),
    });
    if (meal) repo.updateFood(date, entry.id, { meal });
  } else if (choice === 'recipe') {
    navigate(`#/recipe/${recipe.id}`);
  } else if (choice === 'delete') {
    repo.deleteFood(date, entry.id);
    toast(`Removed ${entry.name}`);
  }
}

// ---------- Recipes picker ----------

// Resolves the chosen recipe, or null.
export function pickRecipe({ title = 'Pick a recipe' } = {}) {
  return openSheet(
    'pick-recipe-title',
    (close) => {
      let category = null;
      const input = h('input', {
        class: 'field',
        type: 'text',
        placeholder: 'Search recipes',
        maxlength: '40',
        autocomplete: 'off',
        enterkeyhint: 'search',
        'aria-label': 'Search recipes',
      });
      const chips = h('div', { class: 'chip-scroll', role: 'radiogroup', 'aria-label': 'Category' });
      const list = h('div', { class: 'sheet-list picker-list' });
      const drawChips = () =>
        clear(chips).append(
          ...[{ id: null, name: 'All' }, ...CATEGORIES].map((c) =>
            h(
              'button',
              {
                class: 'chip',
                type: 'button',
                role: 'radio',
                'aria-checked': String(c.id === category),
                onclick: () => {
                  category = c.id;
                  drawChips();
                  drawList();
                },
              },
              c.name,
            ),
          ),
        );
      const drawList = () => {
        const found = findRecipes({ text: input.value, category });
        clear(list).append(
          ...found.map((r) =>
            h(
              'button',
              { class: 'sheet-item pick-item', type: 'button', onclick: () => close(r) },
              recipePhoto(r, { thumb: true }),
              h('span', { class: 'pick-text' }, h('span', { class: 'pick-name' }, r.name), h('span', { class: 'pick-meta' }, `${categoryOf(r).name} · ${foodFacts(r)}`)),
            ),
          ),
          found.length ? '' : h('p', { class: 'sheet-body' }, 'No recipes match.'),
        );
      };
      input.addEventListener('input', drawList);
      drawChips();
      drawList();
      return [
        h('h2', { id: 'pick-recipe-title', class: 'sheet-title' }, title),
        input,
        chips,
        list,
        h('button', { class: 'btn btn-quiet sheet-cancel', type: 'button', onclick: () => close(null) }, 'Cancel'),
      ];
    },
    { fullHeight: true },
  );
}

// ---------- Meal alerts ----------

// A sensible time for a new alert: the next half hour.
function nextHalfHour() {
  const d = new Date(Date.now() + 30 * 60000);
  const minutes = d.getMinutes() < 30 ? 30 : 0;
  if (minutes === 0) d.setHours(d.getHours() + 1);
  return `${String(d.getHours()).padStart(2, '0')}:${minutes ? '30' : '00'}`;
}

// New alert (no `alert`, optional `preset`) or edit one. Resolves the saved alert's id, or null.
export function alertSheet({ repo, alert = null, preset = {} }) {
  return openSheet('alert-title', (close) => {
    const draft = {
      time: nextHalfHour(),
      what: '',
      recipeId: null,
      meal: mealForTime(),
      days: [...ALL_DAYS],
      on: true,
      ...preset,
      ...(alert ?? {}),
    };
    const time = h('input', { class: 'field time-field', type: 'time', value: draft.time, required: true, 'aria-label': 'Time' });
    const what = h('input', {
      class: 'field',
      type: 'text',
      maxlength: '60',
      value: draft.what || getRecipe(draft.recipeId)?.name || '',
      placeholder: 'For example: protein shake',
      autocomplete: 'off',
      autocapitalize: 'sentences',
      'aria-label': 'What to eat',
    });
    const recipeLine = h('p', { class: 'field-status' });
    const meals = mealChips(draft.meal, (id) => (draft.meal = id));
    const dayRow = h('div', { class: 'day-picks', role: 'group', 'aria-label': 'Days' });
    const status = h('p', { class: 'field-status', 'data-tone': 'bad', 'aria-live': 'polite' });

    const drawRecipe = () => {
      const recipe = getRecipe(draft.recipeId);
      recipeLine.textContent = recipe ? `Recipe: ${recipe.name} · ${foodFacts(recipe)}` : '';
    };
    const drawDays = () =>
      clear(dayRow).append(
        ...WEEKDAYS.map((name, d) =>
          h(
            'button',
            {
              class: 'day-pick',
              type: 'button',
              'aria-pressed': String(draft.days.includes(d)),
              'aria-label': name,
              onclick: () => {
                draft.days = draft.days.includes(d) ? draft.days.filter((x) => x !== d) : [...draft.days, d];
                drawDays();
              },
            },
            name[0],
          ),
        ),
        h('p', { class: 'day-summary' }, describeDays(draft.days)),
      );

    what.addEventListener('input', () => {
      const recipe = getRecipe(draft.recipeId);
      if (recipe && what.value.trim() !== recipe.name) {
        draft.recipeId = null;
        drawRecipe();
      }
    });

    const choose = async () => {
      const recipe = await pickRecipe({ title: 'What to eat' });
      if (!recipe) return;
      draft.recipeId = recipe.id;
      draft.meal = categoryOf(recipe).meal;
      what.value = recipe.name;
      meals.setValue(draft.meal);
      drawRecipe();
    };

    const save = () => {
      if (!time.value) {
        status.textContent = 'Choose a time.';
        return;
      }
      if (!draft.days.length) {
        status.textContent = 'Choose at least one day.';
        return;
      }
      const id = repo.saveReminder({ ...draft, id: alert?.id, time: time.value, what: what.value.trim() });
      if (!id) {
        status.textContent = 'That time doesn’t look right.';
        return;
      }
      close(id);
    };

    drawRecipe();
    drawDays();
    return [
      h('h2', { id: 'alert-title', class: 'sheet-title' }, alert ? 'Edit alert' : 'New meal alert'),
      h('label', { class: 'field-label' }, 'Time', time),
      h(
        'label',
        { class: 'field-label field-label-tight' },
        'What to eat',
        what,
      ),
      h('div', { class: 'alert-recipe' }, recipeLine, h('button', { class: 'btn btn-tonal btn-small', type: 'button', onclick: choose }, 'Pick a recipe')),
      h('p', { class: 'chip-label' }, 'Meal'),
      meals,
      h('p', { class: 'chip-label' }, 'Repeat on'),
      dayRow,
      status,
      alert
        ? h(
            'button',
            {
              class: 'btn btn-danger-quiet',
              type: 'button',
              onclick: () => {
                repo.deleteReminder(alert.id);
                toast('Alert deleted');
                close(null);
              },
            },
            'Delete alert',
          )
        : null,
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(null) }, 'Cancel'),
        h('button', { class: 'btn', type: 'button', onclick: save }, 'Save'),
      ),
    ];
  });
}

// Short sheet to type a number (a weight). Resolves the number, or null.
export function numberSheet({ title, label, value = '', unit = '', confirmLabel = 'Save' }) {
  return openSheet('number-title', (close) => {
    const input = numberInput(label, value);
    input.classList.add('num-big');
    const status = h('p', { class: 'field-status', 'data-tone': 'bad', 'aria-live': 'polite' });
    const submit = () => {
      const n = parseKg(input.value);
      if (n === null) {
        status.textContent = 'Type a number, like 82.5.';
        input.focus();
        return;
      }
      close(n);
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
    return [
      h('h2', { id: 'number-title', class: 'sheet-title' }, title),
      h('label', { class: 'field-label' }, label, h('span', { class: 'unit-field' }, input, unit && h('span', { class: 'unit' }, unit))),
      status,
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(null) }, 'Cancel'),
        h('button', { class: 'btn', type: 'button', onclick: submit }, confirmLabel),
      ),
    ];
  });
}
