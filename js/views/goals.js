// Food › Daily goals (#/goals): calories and macros, typed in or worked out
// from sex, age, height, weight, activity and aim.
import { h, clear, toast, ICONS } from '../ui.js';
import { dateKey, parseKg } from '../logic.js';
import { SEXES, ACTIVITY, AIMS, suggestTargets, dayTargets, macroCalories, formatKcal, formatWeight } from '../nutrition.js';

export const title = 'Daily goals';
export const kicker = 'Calories and macros';

export function render(el, { repo, navigate }) {
  const nutrition = repo.getNutrition();
  const latest = repo.latestWeight();

  // ---------- Your targets ----------
  const field = (label, value, unit) => {
    const input = h('input', {
      class: 'field',
      type: 'text',
      inputmode: 'decimal',
      autocomplete: 'off',
      maxlength: '5',
      value: value ?? '',
      'aria-label': label,
    });
    const wrap = h('label', { class: 'mini-label' }, label, h('span', { class: 'unit-field' }, input, h('span', { class: 'unit' }, unit)));
    return { input, wrap };
  };
  const kcal = field('Calories', nutrition.calories, 'kcal');
  const protein = field('Protein', nutrition.protein, 'g');
  const carbs = field('Carbs', nutrition.carbs, 'g');
  const fat = field('Fat', nutrition.fat, 'g');
  const sumLine = h('p', { class: 'row-detail', 'aria-live': 'polite' });
  const status = h('p', { class: 'field-status', 'data-tone': 'bad', 'aria-live': 'polite' });

  const read = () => ({
    calories: parseKg(kcal.input.value),
    protein: parseKg(protein.input.value),
    carbs: parseKg(carbs.input.value),
    fat: parseKg(fat.input.value),
  });

  function updateSum() {
    const values = read();
    if (!values.calories) {
      sumLine.textContent = 'Leave a macro empty and it’s filled in for you.';
      return;
    }
    const filled = dayTargets(values, latest?.kg);
    const macroKcal = macroCalories(filled);
    const auto = ['protein', 'carbs', 'fat'].filter((k) => values[k] === null);
    sumLine.textContent =
      `Protein ${filled.protein} g, carbs ${filled.carbs} g and fat ${filled.fat} g come to ${formatKcal(macroKcal)} kcal.` +
      (auto.length ? ` ${auto.length === 3 ? 'All three are' : `${auto.map((k) => k[0].toUpperCase() + k.slice(1)).join(' and ')} ${auto.length === 1 ? 'is' : 'are'}`} filled in for you.` : '');
  }

  function saveTargets() {
    const values = read();
    if (!values.calories || values.calories < 800) {
      status.textContent = 'Type a daily calorie goal of at least 800 kcal.';
      kcal.input.focus();
      return;
    }
    repo.setNutrition(values);
    toast('Daily goals saved');
    navigate('#/food');
  }

  [kcal, protein, carbs, fat].forEach((f) => f.input.addEventListener('input', updateSum));
  updateSum();

  // ---------- Calculator ----------
  const body = {
    sex: 'male',
    activity: 'moderate',
    aim: 'maintain',
    ...(nutrition.body ?? {}),
  };
  const ageField = field('Age', body.age, 'years');
  const heightField = field('Height', body.cm, 'cm');
  const weightField = field('Weight', latest ? formatWeight(latest.kg) : '', 'kg');
  const sexRow = h('div', { class: 'chip-row', role: 'radiogroup', 'aria-label': 'Sex' });
  const activityList = h('div', { class: 'option-list', role: 'radiogroup', 'aria-label': 'Activity' });
  const aimList = h('div', { class: 'option-list', role: 'radiogroup', 'aria-label': 'Goal' });
  const result = h('div', { class: 'result-box', 'aria-live': 'polite' });

  const options = (container, list, key) =>
    clear(container).append(
      ...list.map((o) =>
        h(
          'button',
          {
            class: 'option',
            type: 'button',
            role: 'radio',
            'aria-checked': String(body[key] === o.id),
            onclick: () => {
              body[key] = o.id;
              drawCalculator();
            },
          },
          h('span', { class: 'option-name' }, o.name),
          o.detail ? h('span', { class: 'option-detail' }, o.detail) : null,
        ),
      ),
    );

  const inputs = () => ({
    ...body,
    age: parseKg(ageField.input.value),
    cm: parseKg(heightField.input.value),
    kg: parseKg(weightField.input.value),
  });

  function drawResult() {
    const suggestion = suggestTargets(inputs());
    if (!suggestion) {
      clear(result).append(h('p', { class: 'meta' }, 'Fill in your age, height and weight to see your numbers.'));
      return;
    }
    result.replaceChildren(); // h() skips empty children; native append wouldn't
    result.append(
      h('div', { class: 'result-text' },
      h('p', { class: 'result-main' }, h('strong', {}, formatKcal(suggestion.calories)), ' kcal a day'),
      h('p', { class: 'meta' }, `Protein ${suggestion.protein} g · Carbs ${suggestion.carbs} g · Fat ${suggestion.fat} g`),
      h('p', { class: 'meta' }, `You burn about ${formatKcal(suggestion.maintenance)} kcal a day to stay the same weight.`),
      suggestion.floored ? h('p', { class: 'meta' }, 'Raised to a safe minimum. Going lower is best done with a dietitian.') : null,
      ),
      h(
        'button',
        {
          class: 'btn btn-big',
          type: 'button',
          onclick: () => {
            const values = inputs();
            repo.setNutrition({
              calories: suggestion.calories,
              protein: suggestion.protein,
              carbs: suggestion.carbs,
              fat: suggestion.fat,
              body: { sex: values.sex, age: values.age, cm: values.cm, activity: values.activity, aim: values.aim },
            });
            if (!latest || Math.abs(latest.kg - values.kg) >= 0.05) repo.setWeight(dateKey(), values.kg);
            toast('Daily goals saved');
            navigate('#/food');
          },
        },
        'Use these numbers',
      ),
    );
  }

  function drawCalculator() {
    clear(sexRow).append(
      ...SEXES.map((o) =>
        h(
          'button',
          {
            class: 'chip',
            type: 'button',
            role: 'radio',
            'aria-checked': String(body.sex === o.id),
            onclick: () => {
              body.sex = o.id;
              drawCalculator();
            },
          },
          o.name,
        ),
      ),
    );
    options(activityList, ACTIVITY, 'activity');
    options(aimList, AIMS, 'aim');
    drawResult();
  }

  [ageField, heightField, weightField].forEach((f) => f.input.addEventListener('input', drawResult));
  drawCalculator();

  el.append(
    h(
      'div',
      { class: 'page' },
      h('div', { class: 'page-bar' }, h('a', { class: 'back-link', href: '#/food' }, h('span', { html: ICONS.back }), 'Food')),
      h(
        'section',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Your daily targets'),
        h('p', { class: 'row-detail' }, 'Type your own numbers, or work them out below.'),
        h('div', { class: 'goal-grid' }, kcal.wrap, protein.wrap, carbs.wrap, fat.wrap),
        sumLine,
        status,
        h('button', { class: 'btn btn-big', type: 'button', onclick: saveTargets }, 'Save targets'),
      ),
      h(
        'section',
        { class: 'group' },
        h('h2', { class: 'group-title' }, 'Work it out for me'),
        h('p', { class: 'row-detail' }, 'An estimate from your body and training. Check your weight after 2–3 weeks and adjust by 100–200 kcal if it isn’t moving the way you want.'),
        h('p', { class: 'chip-label' }, 'Sex'),
        sexRow,
        h('div', { class: 'goal-grid goal-grid-3' }, ageField.wrap, heightField.wrap, weightField.wrap),
        h('p', { class: 'chip-label' }, 'How active are you?'),
        activityList,
        h('p', { class: 'chip-label' }, 'Your goal'),
        aimList,
        result,
      ),
    ),
  );
}
