// Live workout logging: #/workout shows the unfinished workout.
// The screen works on its own copy of the workout and saves it shortly after
// each change, so typing never fights with incoming updates.
import { h, clear, ICONS, toast, confirmDialog, actionSheet, pickExercise } from '../ui.js';
import { parseReps, parseKg, formatKg, compareSet, countSets, formatShortDate, MAX_REPS, MAX_KG } from '../logic.js';

const KG_STEP = 2.5;
const SAVE_DELAY = 600;
const MARKS = {
  better: { text: 'Better', sign: '▲' },
  same: { text: 'Same', sign: '=' },
  worse: { text: 'Worse', sign: '▼' },
};

export function title({ repo }) {
  return repo.getActiveWorkout()?.dayName ?? 'Workout';
}

export function render(el, { repo, navigate }) {
  const active = repo.getActiveWorkout();
  if (!active) {
    el.append(
      h(
        'section',
        { class: 'page' },
        h(
          'div',
          { class: 'empty' },
          h('h2', { class: 'empty-title' }, 'No workout in progress'),
          h('p', { class: 'empty-body' }, 'Start one from Home. It picks the next day in your split.'),
        ),
        h('div', { class: 'page-actions' }, h('a', { class: 'btn btn-big', href: '#/home' }, 'Go to Home')),
      ),
    );
    return;
  }

  const w = structuredClone(active);
  const expanded = new Set(); // done sets opened for editing, as "exercise:set"
  let saveTimer = null;

  const save = () => {
    clearTimeout(saveTimer);
    saveTimer = null;
    repo.saveWorkout(w);
  };
  const saveSoon = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, SAVE_DELAY);
  };
  const flush = () => {
    if (saveTimer) save();
  };
  const onHide = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  document.addEventListener('visibilitychange', onHide);

  // Last time's sets, looked up once per exercise.
  const lastCache = new Map();
  const lastFor = (exId) => {
    if (!lastCache.has(exId)) lastCache.set(exId, repo.lastPerformance(exId, { excludeId: w.id, onOrBefore: w.date }));
    return lastCache.get(exId);
  };

  const progress = h('p', { class: 'page-date' });
  const updateProgress = () => {
    const { done, total } = countSets(w);
    progress.textContent = `${formatShortDate(w.date)}. ${done} of ${total} sets done.`;
  };

  const list = h('div', { class: 'exercise-list' });
  const drawAll = () => {
    clear(list).append(...w.exercises.map((ex, i) => exerciseBlock(ex, i)));
    if (!w.exercises.length) {
      list.append(
        h('div', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'No exercises'), h('p', { class: 'empty-body' }, 'Add one to keep logging.')),
      );
    }
    updateProgress();
  };
  const redrawExercise = (i) => {
    const old = list.querySelector(`[data-ex="${i}"]`);
    if (old) old.replaceWith(exerciseBlock(w.exercises[i], i));
    updateProgress();
  };

  // ---------- Exercise block ----------

  function exerciseBlock(ex, exIndex) {
    const last = lastFor(ex.exId);
    return h(
      'section',
      { class: 'exercise', dataset: { ex: String(exIndex) } },
      h(
        'div',
        { class: 'exercise-head' },
        h(
          'div',
          { class: 'exercise-titles' },
          h('h2', { class: 'exercise-name' }, ex.name),
          h('p', { class: 'exercise-last' }, last ? `Last time ${formatShortDate(last.date)}` : 'First time logging this'),
        ),
        h('button', {
          class: 'icon-btn',
          type: 'button',
          'aria-label': `Options for ${ex.name}`,
          html: ICONS.more,
          onclick: () => exerciseMenu(exIndex),
        }),
      ),
      h('ol', { class: 'set-list' }, ex.sets.map((set, i) => setRow(ex, exIndex, set, i, last?.sets[i]))),
      h(
        'button',
        {
          class: 'btn btn-quiet btn-small add-set',
          type: 'button',
          onclick: () => {
            const prev = ex.sets[ex.sets.length - 1];
            ex.sets.push({ reps: prev?.reps ?? 8, kg: prev?.kg ?? 0, done: false });
            redrawExercise(exIndex);
            save();
          },
        },
        'Add set',
      ),
    );
  }

  // ---------- Set row ----------

  function setRow(ex, exIndex, set, setIndex, prev) {
    const key = `${exIndex}:${setIndex}`;
    const open = !set.done || expanded.has(key);
    const mark = h('span', { class: 'mark' });
    const updateMark = () => {
      const result = compareSet(set, prev);
      mark.dataset.result = result ?? '';
      mark.textContent = result ? `${MARKS[result].sign} ${MARKS[result].text}` : '';
    };
    updateMark();

    const check = h('button', {
      class: 'check',
      type: 'button',
      'aria-pressed': String(set.done),
      'aria-label': set.done ? `${ex.name} set ${setIndex + 1} done. Tap to undo.` : `Mark ${ex.name} set ${setIndex + 1} done`,
      html: ICONS.check,
      onclick: () => {
        set.done = !set.done;
        expanded.delete(key);
        redrawExercise(exIndex);
        save();
      },
    });

    const label = h(
      'button',
      {
        class: 'set-label',
        type: 'button',
        'aria-expanded': set.done ? String(open) : undefined,
        disabled: !set.done,
        onclick: () => {
          if (expanded.has(key)) expanded.delete(key);
          else expanded.add(key);
          redrawExercise(exIndex);
        },
      },
      h('span', { class: 'set-number' }, `Set ${setIndex + 1}`),
      set.done && !open ? h('span', { class: 'set-summary' }, `${set.reps} × ${formatKg(set.kg)} kg`) : null,
      prev ? h('span', { class: 'set-prev' }, `last ${prev.reps} × ${formatKg(prev.kg)}`) : null,
      mark,
    );

    const row = h('li', { class: set.done ? 'set is-done' : 'set' }, h('div', { class: 'set-top' }, label, check));
    if (open) {
      row.append(
        h(
          'div',
          { class: 'set-inputs' },
          numberControl({
            label: `${ex.name} set ${setIndex + 1} reps`,
            unit: 'reps',
            value: set.reps,
            inputmode: 'numeric',
            step: 1,
            max: MAX_REPS,
            parse: parseReps,
            format: String,
            onChange: (v) => {
              set.reps = v;
              updateMark();
              saveSoon();
            },
          }),
          numberControl({
            label: `${ex.name} set ${setIndex + 1} kg`,
            unit: 'kg',
            value: set.kg,
            inputmode: 'decimal',
            step: KG_STEP,
            max: MAX_KG,
            parse: parseKg,
            format: formatKg,
            onChange: (v) => {
              set.kg = v;
              updateMark();
              saveSoon();
            },
          }),
        ),
      );
    }
    return row;
  }

  // Text field with - and + buttons. Typing uses the phone's number keypad.
  function numberControl({ label, unit, value, inputmode, step, max, parse, format, onChange }) {
    let current = value;
    const input = h('input', {
      class: 'num-input',
      type: 'text',
      inputmode,
      value: format(current),
      autocomplete: 'off',
      enterkeyhint: 'done',
      'aria-label': label,
    });
    const set = (next, fromTyping = false) => {
      current = Math.min(max, Math.max(0, Math.round(next * 100) / 100));
      if (!fromTyping) input.value = format(current);
      onChange(current);
    };
    input.addEventListener('focus', () => {
      input.select();
      // Keep the field above the keyboard once it opens.
      setTimeout(() => input.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
    });
    input.addEventListener('input', () => {
      const parsed = parse(input.value);
      if (parsed !== null) set(parsed, true);
    });
    input.addEventListener('blur', () => {
      input.value = format(current);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
    });
    return h(
      'div',
      { class: 'num-control' },
      h('button', { class: 'num-btn', type: 'button', 'aria-label': `Less: ${label}`, html: ICONS.minus, onclick: () => set(current - step) }),
      h('label', { class: 'num-field-wrap' }, input, h('span', { class: 'num-unit' }, unit)),
      h('button', { class: 'num-btn', type: 'button', 'aria-label': `More: ${label}`, html: ICONS.plus, onclick: () => set(current + step) }),
    );
  }

  // ---------- Exercise options ----------

  const catalogList = () => Object.entries(repo.getCatalog()).map(([id, e]) => ({ id, name: e.name }));

  async function chooseExercise(titleText) {
    const picked = await pickExercise({ title: titleText, exercises: catalogList() });
    if (!picked) return null;
    const exId = picked.id ?? repo.ensureExercise(picked.name);
    return exId ? { exId, name: repo.exerciseName(exId) } : null;
  }

  async function exerciseMenu(exIndex) {
    const ex = w.exercises[exIndex];
    const choice = await actionSheet({
      title: ex.name,
      actions: [
        { id: 'swap', label: 'Swap for another exercise' },
        ex.sets.length > 1 ? { id: 'removeSet', label: 'Remove last set' } : null,
        exIndex > 0 ? { id: 'up', label: 'Move up' } : null,
        exIndex < w.exercises.length - 1 ? { id: 'down', label: 'Move down' } : null,
        { id: 'remove', label: 'Remove from this workout', danger: true },
      ].filter(Boolean),
    });
    if (choice === 'swap') {
      const picked = await chooseExercise(`Swap ${ex.name} for`);
      if (!picked) return;
      w.exercises[exIndex] = {
        exId: picked.exId,
        name: picked.name,
        sets: repo.prefillFor(picked.exId, { count: ex.sets.length, excludeId: w.id, date: w.date }),
      };
      expandedReset();
      drawAll();
      save();
      toast('Swapped for this workout only. Your split is unchanged.');
    } else if (choice === 'removeSet') {
      ex.sets.pop();
      redrawExercise(exIndex);
      save();
    } else if (choice === 'up' || choice === 'down') {
      const target = exIndex + (choice === 'up' ? -1 : 1);
      [w.exercises[exIndex], w.exercises[target]] = [w.exercises[target], w.exercises[exIndex]];
      expandedReset();
      drawAll();
      save();
    } else if (choice === 'remove') {
      const doneSets = ex.sets.filter((s) => s.done).length;
      if (doneSets) {
        const ok = await confirmDialog({
          title: `Remove ${ex.name}?`,
          body: `${doneSets === 1 ? '1 logged set' : `${doneSets} logged sets`} will be removed from this workout. Your split stays the same.`,
          confirmLabel: 'Remove',
          danger: true,
        });
        if (!ok) return;
      }
      w.exercises.splice(exIndex, 1);
      expandedReset();
      drawAll();
      save();
    }
  }

  const expandedReset = () => expanded.clear();

  async function addExercise() {
    const picked = await chooseExercise('Add an exercise');
    if (!picked) return;
    w.exercises.push({
      exId: picked.exId,
      name: picked.name,
      sets: repo.prefillFor(picked.exId, { excludeId: w.id, date: w.date }),
    });
    drawAll();
    save();
    list.lastElementChild?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  async function finish() {
    flush();
    const { done, total } = countSets(w);
    if (done < total) {
      const left = total - done;
      const ok = await confirmDialog({
        title: done ? `${left === 1 ? '1 set isn’t' : `${left} sets aren’t`} checked off` : 'No sets checked off yet',
        body: 'Unchecked sets are saved with the workout but don’t count as done.',
        confirmLabel: 'Finish workout',
        cancelLabel: 'Keep logging',
      });
      if (!ok) return;
    }
    repo.finishWorkout(w);
    finished = true;
    navigate('#/home');
    toast('Workout saved');
  }

  async function discard() {
    const ok = await confirmDialog({
      title: 'Discard this workout?',
      body: 'Everything logged in it will be deleted.',
      confirmLabel: 'Discard',
      danger: true,
    });
    if (!ok) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    repo.deleteWorkout(w);
    finished = true;
    navigate('#/home');
    toast('Workout discarded');
  }

  let finished = false;
  drawAll();
  el.append(
    h(
      'section',
      { class: 'page workout' },
      progress,
      list,
      h(
        'div',
        { class: 'workout-more' },
        h('button', { class: 'btn btn-big btn-quiet', type: 'button', onclick: addExercise }, 'Add exercise'),
        h('button', { class: 'btn btn-danger-quiet', type: 'button', onclick: discard }, 'Discard workout'),
      ),
      h('div', { class: 'workout-footer' }, h('button', { class: 'btn btn-big', type: 'button', onclick: finish }, 'Finish workout')),
    ),
  );

  return () => {
    document.removeEventListener('visibilitychange', onHide);
    if (!finished) flush();
  };
}
