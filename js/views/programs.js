// Split › Programs: ready-made splits (#/programs) and one program with its
// days (#/programs/{id}). "Use this split" copies the days into My split.
import { h, ICONS, toast, actionSheet, confirmDialog } from '../ui.js';
import { DAY_COLORS } from '../logic.js';
import { PROGRAMS, getProgram, goalName, programDays } from '../training/programs.js';
import { getExercise, levelName } from '../training/exercises.js';
import { splitTabs, exercisePhoto } from './split-ui.js';

const dayCount = (n) => `${n} ${n === 1 ? 'workout' : 'workouts'}`;

export function title({ params }) {
  return params[0] ? 'Program' : 'Programs';
}

export function kicker({ params }) {
  const program = params[0] && getProgram(params[0]);
  if (program) return program.perWeek;
  return `${PROGRAMS.length} ready-made splits`;
}

export function render(el, ctx) {
  const program = ctx.params[0] ? getProgram(ctx.params[0]) : null;
  el.append(ctx.params[0] ? programPage(ctx, program) : programList());
  return null;
}

// ---------- List ----------

function programList() {
  return h(
    'section',
    { class: 'page' },
    splitTabs('programs'),
    h('ul', { class: 'program-list' }, PROGRAMS.map(programCard)),
  );
}

function programCard(program) {
  // A few photos from the first workout, so the list isn't a wall of text.
  const preview = program.days.flatMap((d) => d.exercises.slice(0, 2)).slice(0, 4).map((e) => getExercise(e.ex));
  return h(
    'li',
    {},
    h(
      'a',
      { class: 'card program-card', href: `#/programs/${program.id}` },
      h(
        'div',
        { class: 'program-top' },
        h('span', { class: 'program-name' }, program.name),
        h('span', { class: 'chev', html: ICONS.chevron }),
      ),
      h('p', { class: 'program-meta' }, [program.perWeek, levelName(program.level), goalName(program.goal)].join(' · ')),
      h('div', { class: 'program-strip', 'aria-hidden': 'true' }, preview.map((e) => exercisePhoto(e, { thumb: true }))),
      h(
        'ul',
        { class: 'program-days', 'aria-label': dayCount(program.days.length) },
        program.days.map((d, i) => h('li', { class: 'program-day', style: `--swatch:${DAY_COLORS[i % DAY_COLORS.length].bg}` }, d.name)),
      ),
    ),
  );
}

// ---------- One program ----------

function programPage({ repo, navigate }, program) {
  const back = h('a', { class: 'back-link', href: '#/programs' }, h('span', { html: ICONS.back }), 'Programs');
  if (!program) {
    return h(
      'section',
      { class: 'page' },
      h('div', { class: 'page-bar' }, back),
      h('div', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'Program not found'), h('p', { class: 'empty-body' }, 'Pick one from the list.')),
    );
  }

  async function use() {
    const current = repo.getDays();
    let replace = false;
    if (current.length) {
      const choice = await actionSheet({
        title: `Use ${program.name}`,
        actions: [
          { id: 'add', label: `Add its ${program.days.length} days to my split` },
          { id: 'replace', label: 'Replace my split with it', danger: true },
        ],
      });
      if (!choice) return;
      replace = choice === 'replace';
      if (replace) {
        const ok = await confirmDialog({
          title: 'Replace your split?',
          body: `Your ${current.length === 1 ? 'day is' : `${current.length} days are`} removed from the split. Workouts you already logged stay in your history.`,
          confirmLabel: 'Replace',
          danger: true,
        });
        if (!ok) return;
      }
    }
    const added = repo.addDays(programDays(program), { replace });
    if (!added.length) return;
    navigate('#/split');
    toast(`${program.name} is in your split. Tap a day to change it.`);
  }

  const useButton = () => h('button', { class: 'btn btn-big', type: 'button', onclick: use }, 'Use this split');

  return h(
    'article',
    { class: 'page program' },
    h('div', { class: 'page-bar' }, back),
    h('h2', { class: 'recipe-title' }, program.name),
    h(
      'ul',
      { class: 'recipe-facts' },
      [program.perWeek, levelName(program.level), goalName(program.goal), dayCount(program.days.length)].map((f) => h('li', { class: 'fact' }, f)),
    ),
    h('p', { class: 'recipe-intro' }, program.summary),
    h('section', { class: 'card tip-card' }, h('h2', { class: 'tip-title' }, 'How to run it'), h('p', {}, program.schedule)),
    useButton(),
    program.days.map((d, i) => programDay(d, i)),
    h('p', { class: 'meta program-note' }, 'Once it’s in your split, you can rename days, swap exercises and change sets, reps and weights.'),
    useButton(),
  );
}

function programDay(day, index) {
  const color = DAY_COLORS[index % DAY_COLORS.length];
  return h(
    'section',
    { class: 'card program-day-card', 'aria-label': day.name },
    h(
      'div',
      { class: 'program-day-head' },
      h('span', { class: 'day-dot', style: `--swatch:${color.bg}`, 'aria-hidden': 'true' }),
      h('span', { class: 'day-text' }, h('span', { class: 'day-name' }, day.name), h('span', { class: 'day-meta' }, day.focus)),
    ),
    h(
      'ol',
      { class: 'ex-list' },
      day.exercises.map(({ ex, sets, reps }) => {
        const e = getExercise(ex);
        return h(
          'li',
          {},
          h(
            'a',
            { class: 'ex-row', href: `#/exercises/${e.id}` },
            exercisePhoto(e, { thumb: true }),
            h('span', { class: 'ex-text' }, h('span', { class: 'ex-name' }, e.name), h('span', { class: 'ex-meta' }, `${sets} × ${reps}${e.id === 'plank' || e.id === 'side-plank' ? ' s' : ''}`)),
            h('span', { class: 'chev', html: ICONS.chevron }),
          ),
        );
      }),
    ),
  );
}
