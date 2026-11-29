// Live workout logging: #/workout shows the unfinished workout.
// A compact table lists every set; the selected set's controls sit in a dock
// above the nav, under the thumb. The screen works on its own copy of the
// workout and saves it shortly after each change, so typing never fights with
// incoming updates.
import { h, clear, ICONS, toast, confirmDialog, actionSheet, pickExercise } from '../ui.js';
import {
  parseReps,
  parseKg,
  formatKg,
  describeChange,
  countSets,
  formatDayMonth,
  dateKey,
  dayColor,
  MAX_REPS,
  MAX_KG,
} from '../logic.js';

const KG_STEP = 2.5;
const SAVE_DELAY = 600;
const ARROWS = {
  better: '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M6 2 11 10H1z" fill="currentColor"/></svg>',
  worse: '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M6 10 1 2h10z" fill="currentColor"/></svg>',
  same: '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M2 4h8M2 8h8" stroke="currentColor" stroke-width="1.8"/></svg>',
};

export function title({ repo }) {
  return repo.getActiveWorkout()?.dayName ?? 'Workout';
}

export function render(el, { repo, navigate, setDayColor }) {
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
  setDayColor(w.dayId && repo.getDay(w.dayId) ? repo.colorOf(w.dayId) : dayColor(w.dayColor));

  // ---------- Saving ----------

  let saveTimer = null;
  let finished = false;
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

  // ---------- Last time ----------

  const lastCache = new Map();
  const lastFor = (exId) => {
    if (!lastCache.has(exId)) lastCache.set(exId, repo.lastPerformance(exId, { excludeId: w.id, onOrBefore: w.date }));
    return lastCache.get(exId);
  };
  const prevSet = (exIndex, setIndex) => lastFor(w.exercises[exIndex].exId)?.sets[setIndex];

  // ---------- Selection: the set the dock controls ----------

  const firstOpenSet = (fromEx = 0, fromSet = 0) => {
    for (let e = fromEx; e < w.exercises.length; e++) {
      const sets = w.exercises[e].sets;
      for (let s = e === fromEx ? fromSet : 0; s < sets.length; s++) if (!sets[s].done) return { ex: e, set: s };
    }
    return null;
  };
  let sel = firstOpenSet() ?? lastSet();
  function lastSet() {
    const e = w.exercises.length - 1;
    return e >= 0 ? { ex: e, set: w.exercises[e].sets.length - 1 } : null;
  }
  const isSel = (e, s) => sel && sel.ex === e && sel.set === s;
  const selectedSet = () => (sel ? w.exercises[sel.ex]?.sets[sel.set] : null);

  // ---------- Layout ----------

  const progressFill = h('div', { class: 'wk-bar-fill' });
  const progressText = h('span');
  const elapsedText = h('span');
  const list = h('div', { class: 'exercise-list' });
  const dock = h('div', { class: 'dock', role: 'region', 'aria-label': 'Current set' });
  const rows = new Map(); // "e:s" -> { row, kg, reps, change }

  const isToday = w.date === dateKey();
  const updateElapsed = () => {
    if (!isToday) return;
    const minutes = Math.max(0, Math.round((Date.now() - w.startedAt) / 60000));
    elapsedText.textContent = `${minutes} min`;
  };
  const elapsedTimer = setInterval(updateElapsed, 30000);

  function updateProgress() {
    const { done, total } = countSets(w);
    progressFill.style.width = total ? `${(done / total) * 100}%` : '0';
    progressText.textContent = `${done} of ${total} sets`;
  }

  function drawAll() {
    rows.clear();
    clear(list).append(...w.exercises.map((ex, i) => exerciseBlock(ex, i)));
    if (!w.exercises.length) {
      list.append(
        h('div', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'No exercises'), h('p', { class: 'empty-body' }, 'Add one to keep logging.')),
      );
    }
    drawDock();
    updateProgress();
  }

  function redrawExercise(i) {
    const old = list.querySelector(`[data-ex="${i}"]`);
    if (old) old.replaceWith(exerciseBlock(w.exercises[i], i));
    updateProgress();
  }

  // ---------- Exercise block ----------

  function exerciseBlock(ex, exIndex) {
    for (const key of [...rows.keys()]) if (key.startsWith(`${exIndex}:`)) rows.delete(key);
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
          h('p', { class: 'exercise-last' }, last ? `Last time ${formatDayMonth(last.date)}` : 'First time logging this'),
        ),
        h('button', {
          class: 'icon-btn',
          type: 'button',
          'aria-label': `Options for ${ex.name}`,
          html: ICONS.more,
          onclick: () => exerciseMenu(exIndex),
        }),
      ),
      h(
        'div',
        { class: 'set-head', 'aria-hidden': 'true' },
        h('span', {}, 'Set'),
        h('span', {}, 'Last'),
        h('span', {}, 'Kg'),
        h('span', {}, 'Reps'),
        h('span'),
      ),
      h('ol', { class: 'set-table' }, ex.sets.map((set, i) => setRow(ex, exIndex, set, i))),
      h(
        'button',
        {
          class: 'add-set',
          type: 'button',
          onclick: () => {
            const prev = ex.sets[ex.sets.length - 1];
            ex.sets.push({ reps: prev?.reps ?? 8, kg: prev?.kg ?? 0, done: false });
            sel = { ex: exIndex, set: ex.sets.length - 1 };
            redrawExercise(exIndex);
            drawDock();
            save();
          },
        },
        `+ Add set to ${ex.name}`,
      ),
    );
  }

  // ---------- Set row ----------

  function rowClass(set, e, s) {
    return ['set-row', set.done && 'is-done', isSel(e, s) && 'is-current', !set.done && !isSel(e, s) && 'is-pending']
      .filter(Boolean)
      .join(' ');
  }

  function changeLine(el, set, prev, show) {
    const change = show ? describeChange(set, prev) : null;
    el.hidden = !change;
    if (!change) return;
    el.dataset.result = change.result;
    el.innerHTML = ARROWS[change.result];
    el.append(change.text);
    el.setAttribute('aria-label', change.spoken);
  }

  function setRow(ex, exIndex, set, setIndex) {
    const prev = prevSet(exIndex, setIndex);
    const key = `${exIndex}:${setIndex}`;
    const change = h('span', { class: 'set-change' });
    changeLine(change, set, prev, set.done || isSel(exIndex, setIndex));

    const cell = (field, inputmode, parse, format, label) => {
      const input = h('input', {
        class: 'cell-input',
        type: 'text',
        inputmode,
        value: format(set[field]),
        autocomplete: 'off',
        enterkeyhint: 'done',
        'aria-label': `${ex.name} set ${setIndex + 1} ${label}`,
      });
      input.addEventListener('focus', () => {
        input.select();
        selectQuietly(exIndex, setIndex);
        setTimeout(() => input.closest('.set-row')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
      });
      input.addEventListener('input', () => {
        const parsed = parse(input.value);
        if (parsed === null) return;
        set[field] = parsed;
        afterValueChange(exIndex, setIndex, { skipRow: input });
      });
      input.addEventListener('blur', () => {
        input.value = format(set[field]);
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') input.blur();
      });
      return input;
    };

    const kg = cell('kg', 'decimal', parseKg, formatKg, 'kg');
    const reps = cell('reps', 'numeric', parseReps, String, 'reps');

    const check = h('button', {
      class: 'check',
      type: 'button',
      'aria-pressed': String(set.done),
      'aria-label': set.done ? `${ex.name} set ${setIndex + 1} done. Tap to undo.` : `Mark ${ex.name} set ${setIndex + 1} done`,
      html: ICONS.check,
      onclick: (e) => {
        e.stopPropagation();
        toggleDone(exIndex, setIndex);
      },
    });

    const row = h(
      'li',
      {
        class: rowClass(set, exIndex, setIndex),
        dataset: { key },
        onclick: (e) => {
          if (e.target.closest('input, button')) return;
          select(exIndex, setIndex);
        },
      },
      h('span', { class: 'set-n' }, String(setIndex + 1)),
      h('span', { class: 'set-last' }, prev ? `${formatKg(prev.kg)} × ${prev.reps}` : '–', change),
      kg,
      reps,
      check,
    );
    rows.set(key, { row, kg, reps, change });
    return row;
  }

  // ---------- Changing sets ----------

  // Keeps the row, the dock and the comparison in step after a value changes.
  function afterValueChange(e, s, { skipRow, skipDock } = {}) {
    const set = w.exercises[e].sets[s];
    const ref = rows.get(`${e}:${s}`);
    if (ref) {
      if (ref.kg !== skipRow && document.activeElement !== ref.kg) ref.kg.value = formatKg(set.kg);
      if (ref.reps !== skipRow && document.activeElement !== ref.reps) ref.reps.value = String(set.reps);
      changeLine(ref.change, set, prevSet(e, s), set.done || isSel(e, s));
    }
    if (!skipDock && isSel(e, s)) updateDockValues();
    saveSoon();
  }

  function toggleDone(e, s) {
    const set = w.exercises[e].sets[s];
    set.done = !set.done;
    if (set.done && isSel(e, s)) {
      sel = firstOpenSet(e, s + 1) ?? firstOpenSet() ?? sel;
    }
    redrawExercise(e);
    if (sel && sel.ex !== e) redrawExercise(sel.ex);
    drawDock();
    save();
  }

  // Select by tapping a row: redraw both rows so the outline moves.
  function select(e, s) {
    const before = sel;
    sel = { ex: e, set: s };
    redrawExercise(e);
    if (before && before.ex !== e) redrawExercise(before.ex);
    drawDock();
  }

  // Select because a field in the row got focus: only swap classes, so the field keeps focus.
  function selectQuietly(e, s) {
    if (isSel(e, s)) return;
    const before = sel;
    sel = { ex: e, set: s };
    for (const p of [before, sel]) {
      if (!p) continue;
      const ref = rows.get(`${p.ex}:${p.set}`);
      const set = w.exercises[p.ex]?.sets[p.set];
      if (!ref || !set) continue;
      ref.row.className = rowClass(set, p.ex, p.set);
      changeLine(ref.change, set, prevSet(p.ex, p.set), set.done || isSel(p.ex, p.set));
    }
    drawDock();
  }

  // ---------- Dock ----------

  let dockKg = null;
  let dockReps = null;

  function dockStep({ field, unit, step, max, parse, format }) {
    const input = h('input', {
      class: 'dock-input',
      type: 'text',
      inputmode: field === 'kg' ? 'decimal' : 'numeric',
      autocomplete: 'off',
      enterkeyhint: 'done',
      'aria-label': `${unit === 'kg' ? 'Weight in kg' : 'Reps'} for the current set`,
    });
    const setValue = (next) => {
      const set = selectedSet();
      if (!set) return;
      set[field] = Math.min(max, Math.max(0, Math.round(next * 100) / 100));
      input.value = format(set[field]);
      afterValueChange(sel.ex, sel.set, { skipDock: true });
    };
    input.addEventListener('focus', () => input.select());
    input.addEventListener('input', () => {
      const parsed = parse(input.value);
      const set = selectedSet();
      if (parsed === null || !set) return;
      set[field] = Math.min(max, parsed);
      afterValueChange(sel.ex, sel.set, { skipDock: true });
    });
    input.addEventListener('blur', () => {
      const set = selectedSet();
      if (set) input.value = format(set[field]);
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') input.blur();
    });
    const name = unit === 'kg' ? 'weight' : 'reps';
    const box = h(
      'div',
      { class: 'dock-step' },
      h('button', {
        class: 'step-btn',
        type: 'button',
        'aria-label': `Less ${name}`,
        html: ICONS.minus,
        onclick: () => setValue((selectedSet()?.[field] ?? 0) - step),
      }),
      h('label', { class: 'dock-value' }, input, h('span', { class: 'dock-unit' }, unit)),
      h('button', {
        class: 'step-btn',
        type: 'button',
        'aria-label': `More ${name}`,
        html: ICONS.plus,
        onclick: () => setValue((selectedSet()?.[field] ?? 0) + step),
      }),
    );
    return { box, input };
  }

  function updateDockValues() {
    const set = selectedSet();
    if (!set) return;
    if (dockKg && document.activeElement !== dockKg) dockKg.value = formatKg(set.kg);
    if (dockReps && document.activeElement !== dockReps) dockReps.value = String(set.reps);
  }

  function drawDock() {
    const set = selectedSet();
    if (!set) {
      dock.hidden = true;
      return;
    }
    dock.hidden = false;
    const ex = w.exercises[sel.ex];
    const prev = prevSet(sel.ex, sel.set);
    const kgStep = dockStep({ field: 'kg', unit: 'kg', step: KG_STEP, max: MAX_KG, parse: parseKg, format: formatKg });
    const repsStep = dockStep({ field: 'reps', unit: 'reps', step: 1, max: MAX_REPS, parse: parseReps, format: String });
    dockKg = kgStep.input;
    dockReps = repsStep.input;
    const allDone = !firstOpenSet();
    let label = `Log set ${sel.set + 1}`;
    let action = () => toggleDone(sel.ex, sel.set);
    if (set.done) {
      label = allDone ? 'Finish workout' : 'Next set';
      action = allDone
        ? finish
        : () => {
            select(...Object.values(firstOpenSet()));
            scrollToSelected();
          };
    }
    clear(dock).append(
      h(
        'div',
        { class: 'dock-head' },
        h('span', { class: 'dock-title' }, `${ex.name}, set ${sel.set + 1}`),
        h('span', { class: 'dock-last' }, prev ? `Last time ${formatKg(prev.kg)} kg × ${prev.reps}` : 'No last time'),
      ),
      h('div', { class: 'dock-steps' }, kgStep.box, repsStep.box),
      h(
        'button',
        {
          class: 'btn btn-day dock-log',
          type: 'button',
          onclick: () => {
            const logging = !set.done;
            action();
            if (logging) scrollToSelected();
          },
        },
        label,
      ),
    );
    updateDockValues();
  }

  function scrollToSelected() {
    const ref = sel && rows.get(`${sel.ex}:${sel.set}`);
    ref?.row.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  // ---------- Exercise options ----------

  const catalogList = () => Object.entries(repo.getCatalog()).map(([id, e]) => ({ id, name: e.name }));

  async function chooseExercise(titleText) {
    const picked = await pickExercise({ title: titleText, exercises: catalogList() });
    if (!picked) return null;
    const exId = picked.id ?? repo.ensureExercise(picked.name);
    return exId ? { exId, name: repo.exerciseName(exId) } : null;
  }

  const resetSelection = () => {
    sel = firstOpenSet() ?? lastSet();
  };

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
      resetSelection();
      drawAll();
      save();
      toast('Swapped for this workout only. Your split is unchanged.');
    } else if (choice === 'removeSet') {
      ex.sets.pop();
      resetSelection();
      drawAll();
      save();
    } else if (choice === 'up' || choice === 'down') {
      const target = exIndex + (choice === 'up' ? -1 : 1);
      [w.exercises[exIndex], w.exercises[target]] = [w.exercises[target], w.exercises[exIndex]];
      resetSelection();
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
      resetSelection();
      drawAll();
      save();
    }
  }

  async function addExercise() {
    const picked = await chooseExercise('Add an exercise');
    if (!picked) return;
    w.exercises.push({
      exId: picked.exId,
      name: picked.name,
      sets: repo.prefillFor(picked.exId, { excludeId: w.id, date: w.date }),
    });
    sel = { ex: w.exercises.length - 1, set: 0 };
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

  updateElapsed();
  drawAll();
  el.append(
    h(
      'section',
      { class: 'page workout' },
      h(
        'div',
        { class: 'wk-progress' },
        isToday ? elapsedText : null,
        h('div', { class: 'wk-bar', role: 'presentation' }, progressFill),
        progressText,
      ),
      list,
      h(
        'div',
        { class: 'workout-more' },
        h('button', { class: 'btn btn-big btn-quiet', type: 'button', onclick: addExercise }, 'Add exercise'),
        h('button', { class: 'btn btn-big', type: 'button', onclick: finish }, 'Finish workout'),
        h('button', { class: 'btn btn-danger-quiet', type: 'button', onclick: discard }, 'Discard workout'),
      ),
      dock,
    ),
  );

  return () => {
    document.removeEventListener('visibilitychange', onHide);
    clearInterval(elapsedTimer);
    if (!finished) flush();
  };
}
