// Split › Exercises: the built-in library with photos (#/exercises) and one
// exercise with how to do it, your numbers and what to swap it for
// (#/exercises/{id}).
import { h, clear, ICONS } from '../ui.js';
import { formatKg, formatShortDate } from '../logic.js';
import { BODY_PARTS, partName } from '../stats.js';
import { EXERCISES, EQUIPMENT, getExercise, findExercises, equipmentName, levelName } from '../training/exercises.js';
import { splitTabs, exercisePhoto, addToDaySheet } from './split-ui.js';

// Kept between visits so coming back from an exercise shows the same list.
const browse = { text: '', part: null, equipment: null, scroll: 0, restore: false };

// Opens the list filtered to one body part (from the split's balance card).
export function showPart(part) {
  Object.assign(browse, { text: '', part, equipment: null, scroll: 0, restore: false });
}

const alsoText = (e) => (e.secondary.length ? `also ${e.secondary.map(partName).join(', ')}` : '');

// Names of exercises in the user's split, lower case.
function splitNames(repo) {
  return new Set(repo.getDays().flatMap((d) => d.exercises.map((t) => repo.exerciseName(t.exId).toLowerCase())));
}

export function title({ params }) {
  const e = params[0] && getExercise(params[0]);
  return e ? partName(e.primary) : 'Exercises';
}

export function kicker({ params }) {
  const e = params[0] && getExercise(params[0]);
  if (e) return `Exercise · ${equipmentName(e.equipment)}`;
  return `${EXERCISES.length} exercises with photos`;
}

export function render(el, ctx) {
  if (ctx.params[0]) return exercisePage(el, ctx, getExercise(ctx.params[0]));
  return exerciseList(el, ctx);
}

// ---------- List ----------

function exerciseRow(e, inSplit) {
  return h(
    'li',
    {},
    h(
      'a',
      { class: 'ex-row', href: `#/exercises/${e.id}` },
      exercisePhoto(e, { thumb: true }),
      h(
        'span',
        { class: 'ex-text' },
        h('span', { class: 'ex-name' }, e.name),
        h('span', { class: 'ex-meta' }, [equipmentName(e.equipment), alsoText(e)].filter(Boolean).join(' · ')),
      ),
      inSplit ? h('span', { class: 'ex-tag' }, 'In split') : h('span', { class: 'chev', html: ICONS.chevron }),
    ),
  );
}

function exerciseList(el, { repo }) {
  const search = h('input', {
    class: 'field recipe-search',
    type: 'search',
    placeholder: 'Search exercises or muscles',
    maxlength: '40',
    autocomplete: 'off',
    enterkeyhint: 'search',
    value: browse.text,
    'aria-label': 'Search exercises',
  });
  const partRow = h('div', { class: 'chip-scroll', role: 'radiogroup', 'aria-label': 'Body part' });
  const gearRow = h('div', { class: 'chip-scroll', role: 'radiogroup', 'aria-label': 'Equipment' });
  const results = h('div', { class: 'recipe-results' });

  function drawChips() {
    const chip = (label, checked, onclick, quiet) =>
      h('button', { class: quiet ? 'chip chip-quiet' : 'chip', type: 'button', role: 'radio', 'aria-checked': String(checked), onclick }, label);
    clear(partRow).append(
      ...[{ id: null, name: 'All' }, ...BODY_PARTS].map((p) =>
        chip(p.name, browse.part === p.id, () => {
          browse.part = p.id;
          drawChips();
          drawResults();
        }),
      ),
    );
    // Tapping the chosen equipment again clears it.
    clear(gearRow).append(
      ...EQUIPMENT.map((g) =>
        chip(
          g.name,
          browse.equipment === g.id,
          () => {
            browse.equipment = browse.equipment === g.id ? null : g.id;
            drawChips();
            drawResults();
          },
          true,
        ),
      ),
    );
  }

  function drawResults() {
    const mine = splitNames(repo);
    const found = findExercises({ text: browse.text, part: browse.part, equipment: browse.equipment });
    const list = (items) => h('section', { class: 'card list-card' }, h('ul', { class: 'ex-list' }, items.map((e) => exerciseRow(e, mine.has(e.name.toLowerCase())))));
    if (!found.length) {
      clear(results).append(h('div', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'No exercises match'), h('p', { class: 'empty-body' }, 'Try fewer filters or a different word.')));
      return;
    }
    if (!browse.text.trim() && !browse.part && !browse.equipment) {
      clear(results).append(
        ...BODY_PARTS.flatMap((p) => {
          const items = found.filter((e) => e.primary === p.id);
          return [h('h2', { class: 'section-title' }, h('span', {}, p.name), h('span', { class: 'meta' }, String(items.length))), list(items)];
        }),
      );
      return;
    }
    clear(results).append(h('p', { class: 'recipe-count', 'aria-live': 'polite' }, `${found.length} ${found.length === 1 ? 'exercise' : 'exercises'}`), list(found));
  }

  search.addEventListener('input', () => {
    browse.text = search.value;
    drawResults();
  });

  drawChips();
  drawResults();
  el.append(h('section', { class: 'page' }, splitTabs('exercises'), search, partRow, gearRow, results));
  if (browse.restore) el.scrollTop = browse.scroll;
  browse.restore = false;

  // Redraw the "In split" tags only when the split changes.
  let names = [...splitNames(repo)].join('|');
  const stop = repo.subscribe(() => {
    const next = [...splitNames(repo)].join('|');
    if (next === names) return;
    names = next;
    drawResults();
  });
  return () => {
    browse.scroll = el.scrollTop;
    stop();
  };
}

// ---------- One exercise ----------

// Heaviest done set ever (more reps breaks a tie) and the last time, from finished workouts.
function yourNumbers(repo, exId) {
  let best = null;
  for (const w of repo.getWorkouts()) {
    if (w.status !== 'done') continue;
    for (const ex of w.exercises ?? []) {
      if (ex.exId !== exId) continue;
      for (const s of ex.sets ?? []) {
        if (!s.done) continue;
        if (!best || s.kg > best.kg || (s.kg === best.kg && s.reps > best.reps)) best = { kg: s.kg, reps: s.reps, date: w.date };
      }
    }
  }
  return { best, last: repo.lastPerformance(exId) };
}

const setText = (s) => (s.kg ? `${s.reps} × ${formatKg(s.kg)} kg` : `${s.reps} reps`);

function exercisePage(el, { repo }, e) {
  // Back to wherever the exercise was opened from (a program, the list), or the list.
  const back = h(
    'a',
    {
      class: 'back-link',
      href: '#/exercises',
      onclick: (event) => {
        if ((history.state?.screen ?? 1) > 1) {
          event.preventDefault();
          history.back();
        }
      },
    },
    h('span', { html: ICONS.back }),
    'Back',
  );
  browse.restore = true;
  if (!e) {
    el.append(
      h(
        'section',
        { class: 'page' },
        h('div', { class: 'page-bar' }, back),
        h('div', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'Exercise not found'), h('p', { class: 'empty-body' }, 'Find it in the list.')),
      ),
    );
    return null;
  }

  const mineBox = h('div');
  function drawMine() {
    const exId = repo.findExerciseIdByName(e.name);
    const days = repo.getDays().filter((d) => exId && d.exercises.some((t) => t.exId === exId));
    const { best, last } = exId ? yourNumbers(repo, exId) : { best: null, last: null };
    if (!days.length && !best) {
      clear(mineBox);
      return;
    }
    const tile = (value, label) => h('div', { class: 'stat-tile' }, h('span', { class: 'stat-value' }, value), h('span', { class: 'stat-label' }, label));
    clear(mineBox).append(
      h(
        'section',
        { class: 'card recipe-card' },
        h('h2', { class: 'card-title' }, 'You'),
        best
          ? h(
              'div',
              { class: 'stat-tiles ex-stats' },
              tile(setText(best), `Best · ${formatShortDate(best.date)}`),
              last ? tile(`${last.sets.length} × ${setText(last.sets[0])}`, `Last · ${formatShortDate(last.date)}`) : null,
            )
          : null,
        days.length
          ? h(
              'div',
              { class: 'ex-days' },
              h('span', { class: 'meta' }, 'In your split'),
              days.map((d) => h('a', { class: 'chip chip-quiet', href: `#/split/${d.id}` }, d.name)),
            )
          : null,
      ),
    );
  }
  drawMine();

  const alts = e.alts.map(getExercise).filter(Boolean);

  el.append(
    h(
      'article',
      { class: 'page recipe exercise' },
      h('div', { class: 'page-bar' }, back),
      h('figure', { class: 'recipe-hero ex-hero' }, exercisePhoto(e, { alt: `${e.name}, mid-rep` })),
      h('h2', { class: 'recipe-title' }, e.name),
      h(
        'ul',
        { class: 'recipe-facts' },
        [partName(e.primary), alsoText(e), equipmentName(e.equipment), levelName(e.level)].filter(Boolean).map((f) => h('li', { class: 'fact' }, f)),
      ),
      h('div', { class: 'recipe-actions' }, h('button', { class: 'btn', type: 'button', onclick: () => addToDaySheet({ repo, exercise: e }) }, h('span', { class: 'btn-icon', html: ICONS.plus }), 'Add to a day')),
      mineBox,
      h(
        'section',
        { class: 'card recipe-card' },
        h('h2', { class: 'card-title' }, 'How to do it'),
        h(
          'ol',
          { class: 'howto-list' },
          e.steps.map((text, i) => h('li', { class: 'howto-row' }, h('span', { class: 'step-num' }, String(i + 1)), h('span', { class: 'step-text' }, text))),
        ),
      ),
      h('section', { class: 'card tip-card' }, h('h2', { class: 'tip-title' }, 'Tip'), h('p', {}, e.tip)),
      alts.length
        ? h(
            'section',
            { class: 'card recipe-card' },
            h('h2', { class: 'card-title' }, 'Swap it for'),
            h(
              'ul',
              { class: 'ex-list' },
              alts.map((a) =>
                h(
                  'li',
                  {},
                  h(
                    'a',
                    { class: 'ex-row', href: `#/exercises/${a.id}` },
                    exercisePhoto(a, { thumb: true }),
                    h('span', { class: 'ex-text' }, h('span', { class: 'ex-name' }, a.name), h('span', { class: 'ex-meta' }, equipmentName(a.equipment))),
                    h('span', { class: 'chev', html: ICONS.chevron }),
                  ),
                ),
              ),
            ),
          )
        : null,
    ),
  );

  // Redraw "You" only when the split or workouts change.
  let key = '';
  return repo.subscribe(() => {
    const next = JSON.stringify([repo.getDays(), repo.getWorkouts().length]);
    if (next === key) return;
    key = next;
    drawMine();
  });
}
