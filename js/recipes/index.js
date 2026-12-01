// The recipe library: every recipe with its category, plus search and filters.
import breakfast from './breakfast.js';
import lunch from './lunch.js';
import dinner from './dinner.js';
import shakes from './shakes.js';
import snacks from './snacks.js';
import sweets from './sweets.js';

// meal: where a serving goes in the food log by default.
export const CATEGORIES = [
  { id: 'breakfast', name: 'Breakfast', meal: 'breakfast' },
  { id: 'lunch', name: 'Lunch', meal: 'lunch' },
  { id: 'dinner', name: 'Dinner', meal: 'dinner' },
  { id: 'shake', name: 'Shakes', meal: 'snack' },
  { id: 'snack', name: 'Snacks', meal: 'snack' },
  { id: 'sweet', name: 'Sweets', meal: 'snack' },
];

const withCategory = (list, category) => list.map((r) => ({ ...r, category }));

export const RECIPES = [
  ...withCategory(breakfast, 'breakfast'),
  ...withCategory(lunch, 'lunch'),
  ...withCategory(dinner, 'dinner'),
  ...withCategory(shakes, 'shake'),
  ...withCategory(snacks, 'snack'),
  ...withCategory(sweets, 'sweet'),
];

const byId = new Map(RECIPES.map((r) => [r.id, r]));

export function getRecipe(id) {
  return byId.get(id) ?? null;
}

// The recipe's photo: img/recipes/{id}.webp (800×450), or a 160×160 crop in
// thumb/ for lists. Resolved from this file so it works from any page.
export function photoUrl(recipe, { thumb = false } = {}) {
  return new URL(`../../img/recipes/${thumb ? 'thumb/' : ''}${recipe.id}.webp`, import.meta.url).href;
}

export function categoryOf(recipe) {
  return CATEGORIES.find((c) => c.id === recipe.category) ?? CATEGORIES[4];
}

// At least 25 g, or at least 30% of the calories from protein.
export function isHighProtein(recipe) {
  return recipe.protein >= 25 || (recipe.protein * 4) / recipe.kcal >= 0.3;
}

export const FILTERS = [
  { id: 'saved', name: 'Saved' },
  { id: 'protein', name: 'High protein' },
  { id: 'quick', name: '15 min or less' },
  { id: 'vegetarian', name: 'Vegetarian' },
  { id: 'vegan', name: 'Vegan' },
  { id: 'meal-prep', name: 'Meal prep' },
];

const TAG_NAMES = {
  vegetarian: 'Vegetarian',
  vegan: 'Vegan',
  'gluten-free': 'Gluten-free',
  'dairy-free': 'Dairy-free',
  'meal-prep': 'Meal prep',
};

// Labels for a recipe's detail page: 'High protein', 'Vegan', 'Gluten-free'...
export function recipeLabels(recipe) {
  return [isHighProtein(recipe) ? 'High protein' : null, ...recipe.tags.map((t) => TAG_NAMES[t])].filter(Boolean);
}

export function matchesFilter(recipe, filter, favorites = {}) {
  switch (filter) {
    case 'saved':
      return Boolean(favorites[recipe.id]);
    case 'protein':
      return isHighProtein(recipe);
    case 'quick':
      return recipe.minutes <= 15 && !recipe.wait;
    case 'vegetarian':
      return recipe.tags.includes('vegetarian') || recipe.tags.includes('vegan');
    default:
      return recipe.tags.includes(filter);
  }
}

const searchText = new Map(
  RECIPES.map((r) => [
    r.id,
    [r.name, categoryOf(r).name, ...r.ingredients.map((i) => String(i[2]).replace('|', ' ')), ...recipeLabels(r)]
      .join(' ')
      .toLowerCase(),
  ]),
);

// Recipes matching every word of `text`, the category and every filter.
export function findRecipes({ text = '', category = null, filters = [], favorites = {} } = {}) {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return RECIPES.filter(
    (r) =>
      (!category || r.category === category) &&
      filters.every((f) => matchesFilter(r, f, favorites)) &&
      words.every((w) => searchText.get(r.id).includes(w)),
  );
}
