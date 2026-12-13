// Split editor: #/split lists the days, #/split/{dayId} edits one day.
import { h, clear, ICONS, toast, confirmDialog, promptDialog, pickExercise, pickBodyParts } from '../ui.js';
import { parseReps, parseKg, formatKg, formatDayMonth, DAY_COLORS } from '../logic.js';
import { BODY_PARTS, partName, splitBalance, WEEKLY_SETS } from '../stats.js';
import { EXERCISES, exerciseByName } from '../training/exercises.js';
import { splitTabs } from './split-ui.js';
import { showPart } from './exercises.js';

export function title({ repo, params }) {
  return (params[0] && repo.getDay(params[0])?.name) || 'Split';
}

export function kicker({ repo, params }) {
  if (params[0]) return 'Split day';
  const n = repo.getDays().length;
  return n ? `${n} ${n === 1 ? 'day' : 'days'} in rotation` : '';
}

export function render(el, ctx) {
  const { repo, params } = ctx;
  const draw = () => {
    // Don't redraw under the user's fingers while they type a target.
    if (el.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
    const dayId = params[0];
    clear(el).append(dayId ? dayEditor(ctx, dayId) : dayList(ctx));
  };
  return repo.subscribe(draw);
}

// ---------- Day list ----------

function dayList({ repo, navigate }) {
  const days = repo.getDays();

  async function addDay() {
    const name = await promptDialog({
      title: 'New workout day',
      label: 'Day name',
      placeholder: 'For example Push',
      confirmLabel: 'Add day',
    });
    if (!name) return;
    const id = repo.addDay(name);
    if (id) navigate(`#/split/${id}`);
  }

  if (!days.length) {
    return h(
      'section',
      { class: 'page' },
      splitTabs('split'),
      h(
        'div',
        { class: 'empty' },
        h('h2', { class: 'empty-title' }, 'No workout days yet'),
        h(
          'p',
          { class: 'empty-body' },
          'Start from a ready-made split and change it to suit you, or add the days you rotate through yourself.',
        ),
      ),
      h(
        'div',
        { class: 'page-actions' },
        h('a', { class: 'btn btn-big', href: '#/programs' }, 'Browse ready-made splits'),
        h('button', { class: 'btn btn-big btn-quiet', type: 'button', onclick: addDay }, 'Start from scratch'),
      ),
    );
  }

  return h(
    'section',
    { class: 'page' },
    splitTabs('split'),
    h(
      'ol',
      { class: 'day-list' },
      days.map((day, i) =>
        h(
          'li',
          { class: 'card day-row' },
          h(
            'a',
            { class: 'day-open', href: `#/split/${day.id}` },
            h('span', { class: 'day-dot', style: `--swatch:${repo.colorOf(day.id).bg}`, 'aria-hidden': 'true' }),
            h(
              'span',
              { class: 'day-text' },
              h('span', { class: 'day-name' }, day.name),
              h(
                'span',
                { class: 'day-meta' },
                day.exercises.length === 1 ? '1 exercise' : `${day.exercises.length} exercises`,
              ),
            ),
          ),
          h('button', {
            class: 'icon-btn move-btn',
            type: 'button',
            'aria-label': `Move ${day.name} up`,
            disabled: i === 0,
            html: ICONS.up,
            onclick: () => repo.moveDay(day.id, -1),
          }),
          h('button', {
            class: 'icon-btn move-btn',
            type: 'button',
            'aria-label': `Move ${day.name} down`,
            disabled: i === days.length - 1,
            html: ICONS.down,
            onclick: () => repo.moveDay(day.id, 1),
          }),
        ),
      ),
    ),
    h('div', { class: 'page-actions' }, h('button', { class: 'btn btn-big btn-quiet', type: 'button', onclick: addDay }, 'Add day')),
    balanceCard(repo, days, navigate),
  );
}

// ---------- Muscle balance ----------

// Weekly sets per muscle from the split, against the 10-20 range. Tapping a
// muscle opens the exercise library on that body part.
function balanceCard(repo, days, navigate) {
  if (!days.some((d) => d.exercises.length)) return null;
  const perWeek = repo.getSettings().weeklyGoal;
  const rows = splitBalance(days, repo.getCatalog(), perWeek);
  const scale = Math.max(WEEKLY_SETS.high + 6, ...rows.map((r) => r.sets));
  const pct = (n) => `${Math.min(100, (n / scale) * 100).toFixed(1)}%`;
  const low = rows.filter((r) => r.level === 'low');
  const high = rows.filter((r) => r.level === 'high');
  const names = (list) => list.map((r) => r.name).join(', ');
  const summary =
    [low.length ? `Room for more: ${names(low)}.` : null, high.length ? `A lot for ${names(high)}, so make sure you recover.` : null].filter(Boolean).join(' ') ||
    'Every muscle is in a good range.';
  const label = { low: 'Low', ok: 'Good', high: 'High' };

  return h(
    'section',
    { class: 'card balance-card', 'aria-labelledby': 'balance-title' },
    h('div', { class: 'card-title' }, h('h2', { id: 'balance-title', class: 'balance-title' }, 'Muscle balance'), h('span', { class: 'meta' }, 'sets a week')),
    h(
      'p',
      { class: 'meta balance-basis' },
      `At ${perWeek} ${perWeek === 1 ? 'workout' : 'workouts'} a week. `,
      h('a', { class: 'card-link', href: '#/settings' }, 'Change'),
    ),
    h(
      'ul',
      { class: 'balance-list', style: `--zone-from:${pct(WEEKLY_SETS.low)};--zone-to:${pct(WEEKLY_SETS.high)}` },
      rows.map((r) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              class: `balance-row is-${r.level}`,
              type: 'button',
              'aria-label': `${r.name}: ${r.sets} sets a week, ${label[r.level].toLowerCase()}. Show ${r.name.toLowerCase()} exercises`,
              onclick: () => {
                showPart(r.id);
                navigate('#/exercises');
              },
            },
            h('span', { class: 'balance-name' }, r.name),
            h('span', { class: 'balance-bar', 'aria-hidden': 'true' }, h('span', { class: 'balance-fill', style: `--pct:${pct(r.sets)}` })),
            h('span', { class: 'balance-sets' }, String(r.sets)),
          ),
        ),
      ),
    ),
    h('p', { class: 'balance-summary' }, summary),
    h('p', { class: 'meta balance-key' }, h('span', { class: 'balance-swatch', 'aria-hidden': 'true' }), `${WEEKLY_SETS.low}–${WEEKLY_SETS.high} sets a week suits most people. Helper muscles count half.`),
  );
}

// ---------- One day ----------

function dayEditor({ repo, navigate }, dayId) {
  const day = repo.getDay(dayId);
  if (!day) {
    return h(
      'section',
      { class: 'page' },
      h('div', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'This day was deleted'), h('p', { class: 'empty-body' }, 'Pick another day from your split.')),
      h('div', { class: 'page-actions' }, h('a', { class: 'btn btn-big btn-quiet', href: '#/split' }, 'Back to split')),
    );
  }

  async function rename() {
    const name = await promptDialog({ title: 'Rename day', label: 'Day name', value: day.name, confirmLabel: 'Save name' });
    if (name) repo.renameDay(day.id, name);
  }

  async function remove() {
    const ok = await confirmDialog({
      title: `Delete ${day.name}?`,
      body: 'It’s removed from your split. Workouts you already logged on this day stay in your history.',
      confirmLabel: 'Delete day',
      danger: true,
    });
    if (!ok) return;
    repo.deleteDay(day.id);
    navigate('#/split');
    toast(`${day.name} deleted`);
  }

  // Your exercises plus the built-in library, without doubles.
  async function addExercise() {
    const mine = Object.entries(repo.getCatalog()).map(([id, e]) => ({ id, name: e.name }));
    const known = new Set(mine.map((e) => e.name.toLowerCase()));
    const library = EXERCISES.filter((e) => !known.has(e.name.toLowerCase())).map((e) => ({ id: null, name: e.name }));
    const picked = await pickExercise({ title: `Add to ${day.name}`, exercises: [...mine, ...library] });
    if (picked) repo.addExerciseToDay(day.id, picked.name, exerciseByName(picked.name));
  }

  const current = repo.colorOf(day.id).id;
  const colorRow = h(
    'div',
    { class: 'color-row', role: 'group', 'aria-label': `Colour for ${day.name}` },
    DAY_COLORS.map((c) =>
      h('button', {
        class: 'color-choice',
        type: 'button',
        style: `--swatch:${c.bg};--on-swatch:${c.fg}`,
        'aria-label': c.name,
        'aria-pressed': String(c.id === current),
        html: ICONS.check,
        onclick: () => repo.setDayColor(day.id, c.id),
      }),
    ),
  );

  return h(
    'section',
    { class: 'page' },
    h(
      'div',
      { class: 'page-bar' },
      h('a', { class: 'back-link', href: '#/split' }, h('span', { html: ICONS.back }), 'All days'),
      h('button', { class: 'btn btn-small btn-quiet', type: 'button', onclick: rename }, 'Rename'),
    ),
    colorRow,
    day.exercises.length
      ? h(
          'ol',
          { class: 'target-list' },
          day.exercises.map((t, i) => targetRow(repo, day, t, i)),
        )
      : h(
          'div',
          { class: 'empty' },
          h('h2', { class: 'empty-title' }, 'No exercises yet'),
          h('p', { class: 'empty-body' }, 'Add the exercises you do on this day, in the order you do them.'),
        ),
    h(
      'div',
      { class: 'page-actions' },
      h('button', { class: 'btn btn-big', type: 'button', onclick: addExercise }, 'Add exercise'),
      h('button', { class: 'btn btn-danger-quiet', type: 'button', onclick: remove }, 'Delete day'),
    ),
  );
}

// "Chest · also Arms, Shoulders": opens the body-part picker.
function partTag(repo, exId, name) {
  const entry = repo.getCatalog()[exId] ?? {};
  const primary = entry.primary ?? null;
  const secondary = entry.secondary ?? [];
  const text = primary
    ? [partName(primary), secondary.length && `also ${secondary.map(partName).join(', ')}`].filter(Boolean).join(' · ')
    : 'Body part not set';
  async function edit() {
    const picked = await pickBodyParts({ title: name, parts: BODY_PARTS, primary, secondary });
    if (picked) repo.setExerciseParts(exId, picked.primary, picked.secondary);
  }
  return h(
    'button',
    { class: primary ? 'part-tag' : 'part-tag is-unset', type: 'button', onclick: edit, 'aria-label': `Body part for ${name}: ${text}. Change` },
    text,
  );
}

// "How to" for exercises in the built-in library.
function howToLink(name) {
  const entry = exerciseByName(name);
  if (!entry) return null;
  return h('a', { class: 'howto-link', href: `#/exercises/${entry.id}`, 'aria-label': `How to do ${name}` }, 'How to');
}

function targetRow(repo, day, target, index) {
  const name = repo.exerciseName(target.exId);
  const record = repo.personalRecord(target.exId);

  async function renameExercise() {
    const next = await promptDialog({ title: 'Rename exercise', label: 'Exercise name', value: name, confirmLabel: 'Save name' });
    if (!next || next === name) return;
    if (repo.renameExercise(target.exId, next)) toast('Renamed. Past workouts keep the old name.');
    else toast(`You already have an exercise called “${next}”.`);
  }

  async function removeExercise() {
    const ok = await confirmDialog({
      title: `Remove ${name} from ${day.name}?`,
      body: 'Past workouts and progress for this exercise stay as they are.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (ok) repo.removeExerciseFromDay(day.id, index);
  }

  const field = (label, value, inputmode, parse, key, display) => {
    const input = h('input', {
      class: 'num-field',
      type: 'text',
      inputmode,
      value: display(value),
      autocomplete: 'off',
      enterkeyhint: 'done',
      'aria-label': `${label} for ${name}`,
    });
    input.addEventListener('focus', () => {
      input.select();
      input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
    });
    input.addEventListener('change', () => {
      const parsed = parse(input.value);
      if (parsed === null) {
        input.value = display(value);
        toast(`Enter a number for ${label.toLowerCase()}.`);
        return;
      }
      repo.setTarget(day.id, index, { [key]: parsed });
    });
    return h('label', { class: 'target-field' }, h('span', { class: 'target-label' }, label), input);
  };

  return h(
    'li',
    { class: 'card target-row' },
    h(
      'div',
      { class: 'target-head' },
      h('span', { class: 'num', 'aria-hidden': 'true' }, String(index + 1)),
      h('button', { class: 'target-name', type: 'button', onclick: renameExercise, 'aria-label': `Rename ${name}` }, name),
      h('button', {
        class: 'icon-btn',
        type: 'button',
        'aria-label': `Move ${name} up`,
        disabled: index === 0,
        html: ICONS.up,
        onclick: () => repo.moveExerciseInDay(day.id, index, -1),
      }),
      h('button', {
        class: 'icon-btn',
        type: 'button',
        'aria-label': `Move ${name} down`,
        disabled: index === day.exercises.length - 1,
        html: ICONS.down,
        onclick: () => repo.moveExerciseInDay(day.id, index, 1),
      }),
      h('button', {
        class: 'icon-btn',
        type: 'button',
        'aria-label': `Remove ${name} from ${day.name}`,
        html: ICONS.close,
        onclick: removeExercise,
      }),
    ),
    h('div', { class: 'target-sub' }, partTag(repo, target.exId, name), howToLink(name)),
    h(
      'div',
      { class: 'target-fields' },
      field('Sets', target.sets, 'numeric', parseReps, 'sets', String),
      field('Reps', target.reps, 'numeric', parseReps, 'reps', String),
      field('Kg', target.kg, 'decimal', parseKg, 'kg', formatKg),
    ),
    record
      ? h(
          'p',
          { class: 'target-pr' },
          h('span', { html: ICONS.trophy, style: 'display:flex' }),
          h('strong', {}, `PR ${formatKg(record.kg)} kg × ${record.reps}`),
          `· ${formatDayMonth(record.date)}`,
        )
      : null,
  );
}
