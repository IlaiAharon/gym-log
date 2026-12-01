// Food › Recipes: browse and search (#/recipes), and one recipe with its
// ingredients and steps (#/recipe/{id}).
import { h, clear, toast, stepper, ICONS } from '../ui.js';
import { dateKey } from '../logic.js';
import { formatKcal, ingredientText, stepParts, measuresUsed, describeDays } from '../nutrition.js';
import { RECIPES, CATEGORIES, FILTERS, findRecipes, getRecipe, categoryOf, recipeLabels } from '../recipes/index.js';
import { foodTabs, logRecipeSheet, alertSheet, recipePhoto } from './food-ui.js';

// Kept between visits so coming back from a recipe shows the same list.
const browse = { text: '', category: null, filters: new Set(), scroll: 0, restore: false };

const timeText = (r) => `${r.minutes} min${r.wait ? ` + ${r.wait}` : ''}`;

export const title = 'Recipes';
export const kicker = `${RECIPES.length} recipes, step by step`;

function recipeRow(recipe, saved) {
  return h(
    'li',
    {},
    h(
      'a',
      { class: 'recipe-row', href: `#/recipe/${recipe.id}` },
      recipePhoto(recipe, { thumb: true }),
      h(
        'span',
        { class: 'recipe-text' },
        h('span', { class: 'recipe-name' }, recipe.name, saved ? h('span', { class: 'recipe-saved', html: ICONS.starFill, 'aria-label': 'Saved' }) : null),
        h('span', { class: 'recipe-meta' }, [timeText(recipe), `${recipe.protein} g protein`, recipe.portion ?? (recipe.servings > 1 ? `serves ${recipe.servings}` : null)].filter(Boolean).join(' · ')),
      ),
      h('span', { class: 'recipe-kcal' }, formatKcal(recipe.kcal), h('small', {}, 'kcal')),
    ),
  );
}

export function render(el, { repo }) {
  const search = h('input', {
    class: 'field recipe-search',
    type: 'search',
    placeholder: 'Search recipes or ingredients',
    maxlength: '40',
    autocomplete: 'off',
    enterkeyhint: 'search',
    value: browse.text,
    'aria-label': 'Search recipes',
  });
  const categoryRow = h('div', { class: 'chip-scroll', role: 'radiogroup', 'aria-label': 'Category' });
  const filterRow = h('div', { class: 'chip-scroll', role: 'group', 'aria-label': 'Filters' });
  const results = h('div', { class: 'recipe-results' });

  function drawChips() {
    clear(categoryRow).append(
      ...[{ id: null, name: 'All' }, ...CATEGORIES].map((c) =>
        h(
          'button',
          {
            class: 'chip',
            type: 'button',
            role: 'radio',
            'aria-checked': String(browse.category === c.id),
            onclick: () => {
              browse.category = c.id;
              drawChips();
              drawResults();
            },
          },
          c.name,
        ),
      ),
    );
    clear(filterRow).append(
      ...FILTERS.map((f) =>
        h(
          'button',
          {
            class: 'chip chip-quiet',
            type: 'button',
            'aria-pressed': String(browse.filters.has(f.id)),
            onclick: () => {
              if (browse.filters.has(f.id)) browse.filters.delete(f.id);
              else browse.filters.add(f.id);
              drawChips();
              drawResults();
            },
          },
          f.id === 'saved' ? h('span', { class: 'chip-icon', html: ICONS.star }) : null,
          f.name,
        ),
      ),
    );
  }

  function drawResults() {
    const favorites = repo.getFavorites();
    const found = findRecipes({ text: browse.text, category: browse.category, filters: [...browse.filters], favorites });
    const list = (items) => h('section', { class: 'card list-card' }, h('ul', { class: 'recipe-list' }, items.map((r) => recipeRow(r, Boolean(favorites[r.id])))));
    if (!found.length) {
      clear(results).append(
        h(
          'div',
          { class: 'empty' },
          h('h2', { class: 'empty-title' }, browse.filters.has('saved') && !Object.keys(favorites).length ? 'No saved recipes yet' : 'No recipes match'),
          h(
            'p',
            { class: 'empty-body' },
            browse.filters.has('saved') && !Object.keys(favorites).length
              ? 'Tap the star on a recipe to save it here.'
              : 'Try fewer filters or a different word.',
          ),
        ),
      );
      return;
    }
    // With no search or filters, group by category.
    if (!browse.text.trim() && !browse.category && !browse.filters.size) {
      clear(results).append(
        ...CATEGORIES.flatMap((c) => {
          const items = found.filter((r) => r.category === c.id);
          return [h('h2', { class: 'section-title' }, h('span', {}, c.name), h('span', { class: 'meta' }, String(items.length))), list(items)];
        }),
      );
      return;
    }
    clear(results).append(h('p', { class: 'recipe-count', 'aria-live': 'polite' }, `${found.length} ${found.length === 1 ? 'recipe' : 'recipes'}`), list(found));
  }

  search.addEventListener('input', () => {
    browse.text = search.value;
    drawResults();
  });

  drawChips();
  drawResults();
  el.append(h('div', { class: 'page' }, foodTabs('recipes'), search, categoryRow, filterRow, results));
  if (browse.restore) el.scrollTop = browse.scroll;
  browse.restore = false;

  // Redraw only when saved recipes change (from the detail page or another device).
  let saved = JSON.stringify(repo.getFavorites());
  const stop = repo.subscribe(() => {
    const next = JSON.stringify(repo.getFavorites());
    if (next === saved) return;
    saved = next;
    drawResults();
  });
  return () => {
    browse.scroll = el.scrollTop;
    stop();
  };
}

// ---------- One recipe ----------

export const recipeView = {
  title({ params }) {
    const recipe = getRecipe(params[0]);
    return recipe ? categoryOf(recipe).name : 'Recipe';
  },

  kicker({ params }) {
    const recipe = getRecipe(params[0]);
    return recipe ? `Recipe · ${timeText(recipe)}` : '';
  },

  render(el, { repo, params }) {
    const recipe = getRecipe(params[0]);
    browse.restore = true;
    const back = h('div', { class: 'page-bar' }, h('a', { class: 'back-link', href: '#/recipes' }, h('span', { html: ICONS.back }), 'Recipes'));
    if (!recipe) {
      el.append(
        h(
          'div',
          { class: 'page' },
          back,
          h('div', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'Recipe not found'), h('p', { class: 'empty-body' }, 'It may have been renamed. Find it in the list.')),
        ),
      );
      return null;
    }

    let servings = recipe.servings;
    const ticked = new Set();
    const done = new Set();

    const favButton = h('button', {
      class: 'fav-btn',
      type: 'button',
      onclick: () => {
        const now = repo.toggleFavorite(recipe.id);
        toast(now ? 'Saved to your recipes' : 'Removed from saved');
      },
    });
    const drawFav = () => {
      const on = repo.isFavorite(recipe.id);
      favButton.setAttribute('aria-pressed', String(on));
      favButton.setAttribute('aria-label', on ? 'Saved. Tap to remove.' : 'Save recipe');
      favButton.innerHTML = on ? ICONS.starFill : ICONS.star;
    };
    drawFav();

    const ingredientList = h('ul', { class: 'ing-list' });
    const drawIngredients = () => {
      const factor = servings / recipe.servings;
      clear(ingredientList).append(
        ...recipe.ingredients.map((ing, i) => {
          const { amount, name } = ingredientText(ing, factor, { long: true });
          const li = h(
            'li',
            { class: ticked.has(i) ? 'ing-row is-ticked' : 'ing-row' },
            h(
              'button',
              {
                class: 'ing-btn',
                type: 'button',
                'aria-pressed': String(ticked.has(i)),
                onclick: () => {
                  if (ticked.has(i)) ticked.delete(i);
                  else ticked.add(i);
                  li.classList.toggle('is-ticked', ticked.has(i));
                  li.firstChild.setAttribute('aria-pressed', String(ticked.has(i)));
                },
              },
              h('span', { class: 'check-dot', 'aria-hidden': 'true', html: ICONS.check }),
              h('span', { class: 'ing-amount' }, amount),
              h('span', { class: 'ing-name' }, name),
            ),
          );
          return li;
        }),
      );
    };
    // Steps carry their amounts ('Put 50 g rolled oats in the jar'), so they
    // redraw with the ingredients when the servings change.
    const steps = h('ol', { class: 'step-list' });
    const drawSteps = () => {
      const factor = servings / recipe.servings;
      clear(steps).append(
        ...recipe.steps.map((text, i) => {
          const li = h(
            'li',
            { class: done.has(i) ? 'step-row is-done' : 'step-row' },
            h(
              'button',
              {
                class: 'step-btn',
                type: 'button',
                'aria-pressed': String(done.has(i)),
                onclick: () => {
                  if (done.has(i)) done.delete(i);
                  else done.add(i);
                  li.classList.toggle('is-done', done.has(i));
                  li.firstChild.setAttribute('aria-pressed', String(done.has(i)));
                },
              },
              h('span', { class: 'step-num' }, String(i + 1)),
              h(
                'span',
                { class: 'step-text' },
                stepParts(text, recipe.ingredients, factor).map((part) => (typeof part === 'string' ? part : h('strong', { class: 'step-amount' }, part.amount))),
              ),
            ),
          );
          return li;
        }),
      );
    };
    drawIngredients();
    drawSteps();

    const measures = measuresUsed(recipe.ingredients);
    const measureNotes = [
      measures.spoons ? 'Tablespoon = a big spoon, like a soup spoon. Teaspoon = a small spoon, like a tea spoon. Fill the spoon flat, not in a big pile.' : null,
      measures.grams ? 'g = grams. Put a bowl on the kitchen scale, press the 0 button, then add the food until you see the number.' : null,
      measures.millilitres ? 'ml = millilitres. Pour it into a measuring jug until it reaches the line.' : null,
    ].filter(Boolean);

    const tile = (value, label) => h('div', { class: 'stat-tile' }, h('span', { class: 'stat-value' }, value), h('span', { class: 'stat-label' }, label));
    const remind = async () => {
      const id = await alertSheet({ repo, preset: { recipeId: recipe.id, what: recipe.name, meal: categoryOf(recipe).meal } });
      if (!id) return;
      const alert = repo.getReminders().find((r) => r.id === id);
      const days = describeDays(alert.days);
      toast(`Alert set for ${alert.time}, ${days === 'Every day' ? 'every day' : days}`);
    };

    el.append(
      h(
        'article',
        { class: 'page recipe' },
        h('div', { class: 'page-bar' }, back.firstChild, favButton),
        h('figure', { class: 'recipe-hero' }, recipePhoto(recipe, { alt: `${recipe.name}, ready to eat` })),
        h('h2', { class: 'recipe-title' }, recipe.name),
        h('p', { class: 'recipe-intro' }, recipe.intro),
        h(
          'ul',
          { class: 'recipe-facts' },
          [timeText(recipe), recipe.servings > 1 ? `Makes ${recipe.servings} servings` : '1 serving', recipe.portion ? `Serving: ${recipe.portion}` : null, ...recipeLabels(recipe)]
            .filter(Boolean)
            .map((f) => h('li', { class: 'fact' }, f)),
        ),
        h('div', { class: 'stat-tiles macro-tiles' }, tile(formatKcal(recipe.kcal), 'kcal'), tile(`${recipe.protein} g`, 'protein'), tile(`${recipe.carbs} g`, 'carbs'), tile(`${recipe.fat} g`, 'fat')),
        h('p', { class: 'macro-note' }, 'Per serving, approximate.'),
        h(
          'div',
          { class: 'recipe-actions' },
          h('button', { class: 'btn', type: 'button', onclick: () => logRecipeSheet({ repo, recipe, date: dateKey() }) }, 'Log it'),
          h('button', { class: 'btn btn-tonal', type: 'button', onclick: remind }, h('span', { class: 'btn-icon', html: ICONS.bell }), 'Remind me'),
        ),
        recipe.tools?.length
          ? h(
              'section',
              { class: 'card recipe-card' },
              h('h2', { class: 'card-title' }, 'You will need'),
              h('ul', { class: 'tool-list' }, recipe.tools.map((t) => h('li', { class: 'tool-row' }, t))),
            )
          : null,
        h(
          'section',
          { class: 'card recipe-card' },
          h('div', { class: 'ing-head' }, h('h2', { class: 'card-title' }, 'Ingredients')),
          h(
            'div',
            { class: 'servings-row' },
            h('span', { class: 'meta' }, 'Servings'),
            stepper({
              value: servings,
              min: 1,
              max: 12,
              label: 'servings',
              onChange: (v) => {
                servings = v;
                drawIngredients();
                drawSteps();
              },
            }),
          ),
          ingredientList,
          h('p', { class: 'meta ing-hint' }, 'Tap an ingredient to tick it off.'),
          measureNotes.length
            ? h('div', { class: 'measure-key' }, h('h3', { class: 'measure-title' }, 'How to measure'), ...measureNotes.map((n) => h('p', {}, n)))
            : null,
        ),
        h(
          'section',
          { class: 'card recipe-card' },
          h('h2', { class: 'card-title' }, 'Steps'),
          h('p', { class: 'meta step-hint' }, 'Do one step at a time. Read the whole step first. Tap it when it’s done.'),
          steps,
        ),
        recipe.tip ? h('section', { class: 'card tip-card' }, h('h2', { class: 'tip-title' }, 'Tip'), h('p', {}, recipe.tip)) : null,
      ),
    );

    return repo.subscribe(drawFav);
  },
};
