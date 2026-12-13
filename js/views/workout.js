// Live workout logging: #/workout shows the unfinished workout.
// Time / Volume / Sets tiles and a progress bar at the top, one card per exercise
// with its set table (Set, Previous, Kg, Reps, done), Finish within thumb reach.
// The next set to do has a violet edge.
// While a number is being typed, keypad keys (- / + / Next) sit above the keyboard.
// The screen works on its own copy of the workout and saves it shortly after
// each change, so typing never fights with incoming updates.
import { h, clear, ICONS, toast, confirmDialog, actionSheet, pickExercise, formatCompact } from '../ui.js';
import {
  parseReps,
  parseKg,
  formatKg,
  describeChange,
  countSets,
  formatDayMonth,
  formatLongDate,
  dateKey,
  MAX_REPS,
  MAX_KG,
} from '../logic.js';
import { beatsRecord } from '../stats.js';

const KG_STEP = 2.5;
const SAVE_DELAY = 600;
const ARROWS = {
  better: '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M6 2 11 10H1z" fill="currentColor"/></svg>',
  worse: '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M6 10 1 2h10z" fill="currentColor"/></svg>',
  same: '<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 4h8M2 8h8" stroke="currentColor" stroke-width="1.8"/></svg>',
};
const FIELDS = {
  kg: { step: KG_STEP, max: MAX_KG, parse: parseKg, format: formatKg, inputmode: 'decimal', label: 'kg' },
  reps: { step: 1, max: MAX_REPS, parse: parseReps, format: String, inputmode: 'numeric', label: 'reps' },
};

// The rest timer between sets. Kept outside the screen so it keeps counting
// when you look at another screen and come back: { workoutId, endsAt, total } or null.
let rest = null;
const REST_NUDGE = 15; // seconds added or taken off by the timer's - and + buttons

export function title({ repo }) {
  return repo.getActiveWorkout()?.dayName ?? 'Workout';
}

export function kicker({ repo }) {
  const active = repo.getActiveWorkout();
  if (!active) return '';
  if (active.reopened) return `Editing · ${formatLongDate(active.date)}`;
  return active.date === dateKey() ? 'Workout' : `Workout on ${formatLongDate(active.date)}`;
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
          h('p', { class: 'empty-body' }, 'Start one from Home. The next day in your split is marked there.'),
        ),
        h('div', { class: 'page-actions' }, h('a', { class: 'btn btn-big', href: '#/home' }, 'Go to Home')),
      ),
    );
    return;
  }

  const w = structuredClone(active);
  document.body.classList.add('has-footer');
  let mounted = true;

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
  const prevSet = (e, s) => lastFor(w.exercises[e].exId)?.sets[s];

  // ---------- Personal records ----------

  // Records from other finished workouts, so this one's sets can beat them.
  const recordFor = (exId) => repo.personalRecord(exId);
  const isNewPr = (exId, set) => {
    const record = recordFor(exId);
    return Boolean(record && set.done && set.reps > 0 && beatsRecord(set, record));
  };
  const newPrCount = () => w.exercises.filter((ex) => ex.sets.some((s) => isNewPr(ex.exId, s))).length;

  // ---------- Stats ----------

  const isToday = w.date === dateKey() && !w.reopened; // an edited workout shows its date, not a clock
  const timeValue = h('span', { class: 'metric metric-tile' });
  const volumeValue = h('span', { class: 'metric metric-tile' });
  const setsValue = h('span', { class: 'metric metric-tile' });
  const setMetric = (el, value, unit) => el.replaceChildren(String(value), unit ? h('small', {}, unit) : '');
  const stat = (icon, label, value) =>
    h('div', { class: 'tile' }, h('div', { class: 'tile-top' }, h('span', { class: 'tile-icon', html: icon })), value, h('p', { class: 'caption' }, label));
  const progressFill = h('span', { class: 'progress-fill' });

  function updateStats() {
    const { done, total } = countSets(w);
    let volume = 0;
    for (const ex of w.exercises) for (const s of ex.sets) if (s.done) volume += s.kg * s.reps;
    setMetric(volumeValue, formatCompact(volume), 'kg');
    setMetric(setsValue, done, `/${total}`);
    volumeValue.setAttribute('aria-label', `${Math.round(volume)} kg`);
    setsValue.setAttribute('aria-label', `${done} of ${total} sets`);
    progressFill.style.setProperty('--progress', `${total ? (done / total) * 100 : 0}%`);
    markCurrent();
  }

  // The next set to do, across the whole workout.
  function markCurrent() {
    list.querySelector('.set-row.is-current')?.classList.remove('is-current');
    list.querySelector('.set-row:not(.is-done)')?.classList.add('is-current');
  }
  // A running clock for today's workout; past workouts show their date.
  const pad = (n) => String(n).padStart(2, '0');
  function updateTime() {
    if (!isToday) {
      timeValue.textContent = formatDayMonth(w.date);
      return;
    }
    const seconds = Math.max(0, Math.floor((Date.now() - w.startedAt) / 1000));
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    timeValue.textContent = hours ? `${hours}:${pad(minutes)}:${pad(seconds % 60)}` : `${minutes}:${pad(seconds % 60)}`;
  }
  const timeTimer = isToday ? setInterval(updateTime, 1000) : null;

  // ---------- Exercises ----------

  const list = h('div', { class: 'exercise-list' });

  function drawAll() {
    clear(list).append(...w.exercises.map((ex, i) => exerciseBlock(ex, i)));
    if (!w.exercises.length) {
      list.append(
        h('div', { class: 'empty' }, h('h2', { class: 'empty-title' }, 'No exercises'), h('p', { class: 'empty-body' }, 'Add one to keep logging.')),
      );
    }
    updateStats();
  }

  function redrawExercise(i) {
    const old = list.querySelector(`[data-ex="${i}"]`);
    if (old) old.replaceWith(exerciseBlock(w.exercises[i], i));
    updateStats();
  }

  function exerciseBlock(ex, exIndex) {
    const last = lastFor(ex.exId);
    const record = recordFor(ex.exId);
    const complete = ex.sets.length > 0 && ex.sets.every((s) => s.done);
    return h(
      'section',
      { class: complete ? 'card exercise is-complete' : 'card exercise', dataset: { ex: String(exIndex) } },
      h(
        'div',
        { class: 'exercise-head' },
        h(
          'div',
          { class: 'exercise-titles' },
          h('h2', { class: 'exercise-name' }, ex.name, complete ? h('span', { class: 'exercise-done', html: ICONS.check, 'aria-label': 'Done' }) : null),
          h(
            'p',
            { class: 'exercise-last' },
            last ? `Last time ${formatDayMonth(last.date)}` : 'First time logging this',
            record
              ? h(
                  'span',
                  { class: 'exercise-pr', 'aria-label': `Personal record ${formatKg(record.kg)} kg for ${record.reps} reps` },
                  h('span', { html: ICONS.trophy }),
                  `PR ${formatKg(record.kg)} kg × ${record.reps}`,
                )
              : null,
          ),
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
        h('span', {}, 'Previous'),
        h('span', {}, 'Kg'),
        h('span', {}, 'Reps'),
        h('span', { html: ICONS.check.replace('width="24" height="24"', 'width="16" height="16" style="margin:auto"') }),
      ),
      h('ol', { class: 'set-table' }, ex.sets.map((set, i) => setRow(ex, exIndex, set, i))),
      h(
        'button',
        {
          class: 'btn btn-quiet add-set',
          type: 'button',
          onclick: () => {
            const prev = ex.sets[ex.sets.length - 1];
            ex.sets.push({ reps: prev?.reps ?? 8, kg: prev?.kg ?? 0, done: false });
            redrawExercise(exIndex);
            save();
          },
        },
        h('span', { html: ICONS.plus }),
        'Add set',
      ),
    );
  }

  // ---------- Set row ----------

  function changeLine(el, set, prev) {
    const change = describeChange(set, prev);
    el.hidden = !change;
    if (!change) return;
    el.dataset.result = change.result;
    el.innerHTML = ARROWS[change.result];
    el.append(change.text);
    el.setAttribute('aria-label', change.spoken);
  }

  function setRow(ex, exIndex, set, setIndex) {
    const prev = prevSet(exIndex, setIndex);
    const change = h('span', { class: 'set-change' });
    const prBadge = h('span', { class: 'set-pr', 'aria-label': 'New personal record' }, 'PR');
    const refresh = () => {
      changeLine(change, set, prev);
      prBadge.hidden = !isNewPr(ex.exId, set);
    };
    refresh();

    const cell = (field) => {
      const f = FIELDS[field];
      const input = h('input', {
        class: 'cell-input',
        type: 'text',
        inputmode: f.inputmode,
        value: f.format(set[field]),
        autocomplete: 'off',
        enterkeyhint: 'next',
        'aria-label': `${ex.name} set ${setIndex + 1} ${f.label}`,
      });
      input.addEventListener('focus', () => {
        input.select();
        activeField = { input, set, field, refresh };
        updateKeybar();
        setTimeout(() => input.closest('.set-row')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 250);
      });
      input.addEventListener('input', () => {
        const parsed = f.parse(input.value);
        if (parsed === null) return;
        set[field] = Math.min(f.max, parsed);
        refresh();
        updateStats();
        saveSoon();
      });
      input.addEventListener('blur', () => {
        input.value = f.format(set[field]);
        if (activeField?.input === input) activeField = null;
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') focusNext(input);
      });
      return input;
    };

    const check = h(
      'button',
      {
        class: 'check',
        type: 'button',
        'aria-pressed': String(set.done),
        'aria-label': set.done ? `${ex.name} set ${setIndex + 1} done. Tap to undo.` : `Mark ${ex.name} set ${setIndex + 1} done`,
        onclick: () => {
          set.done = !set.done;
          redrawExercise(exIndex);
          save();
          if (set.done) {
            navigator.vibrate?.(12);
            if (isNewPr(ex.exId, set)) toast(`New PR on ${ex.name}: ${formatKg(set.kg)} kg × ${set.reps}`);
            const again = list.querySelector(`[data-ex="${exIndex}"] .set-row:nth-child(${setIndex + 1}) .check`);
            again?.classList.add('just-done');
            again?.focus();
            const { done, total } = countSets(w);
            if (done < total && isToday && !w.reopened) startRest();
          }
        },
      },
      h('span', { class: 'check-box', html: ICONS.check }),
    );

    return h(
      'li',
      { class: set.done ? 'set-row is-done' : 'set-row' },
      h('span', { class: 'set-n' }, String(setIndex + 1)),
      h('span', { class: 'set-prev' }, prev ? `${formatKg(prev.kg)} kg × ${prev.reps}` : '–', h('span', { class: 'set-notes' }, change, prBadge)),
      cell('kg'),
      cell('reps'),
      check,
    );
  }

  // ---------- Keypad keys above the keyboard ----------

  let activeField = null;
  const keyMinus = h('button', { class: 'btn btn-quiet', type: 'button', 'aria-label': 'Less' }, '−');
  const keyPlus = h('button', { class: 'btn btn-quiet', type: 'button', 'aria-label': 'More' }, '+');
  const keyNext = h('button', { class: 'btn', type: 'button' }, 'Next');
  const keybar = h('div', { class: 'keybar', role: 'toolbar', 'aria-label': 'Number keys' }, keyMinus, keyPlus, keyNext);

  // Keep the field focused (and the keyboard open) when a key is pressed.
  for (const key of [keyMinus, keyPlus, keyNext]) key.addEventListener('pointerdown', (e) => e.preventDefault());

  function updateKeybar() {
    if (!activeField) return;
    const step = FIELDS[activeField.field].step;
    const unit = activeField.field === 'kg' ? 'kg' : 'rep';
    keyMinus.textContent = `− ${formatKg(step)}`;
    keyPlus.textContent = `+ ${formatKg(step)}`;
    keyMinus.setAttribute('aria-label', `${formatKg(step)} ${unit} less`);
    keyPlus.setAttribute('aria-label', `${formatKg(step)} ${unit} more`);
  }

  function nudge(direction) {
    if (!activeField) return;
    const { input, set, field, refresh } = activeField;
    const f = FIELDS[field];
    set[field] = Math.min(f.max, Math.max(0, Math.round((set[field] + direction * f.step) * 100) / 100));
    input.value = f.format(set[field]);
    refresh();
    updateStats();
    saveSoon();
  }

  function focusNext(input) {
    const inputs = [...list.querySelectorAll('.cell-input')];
    const next = inputs[inputs.indexOf(input) + 1];
    if (next) next.focus();
    else input.blur();
  }

  keyMinus.addEventListener('click', () => nudge(-1));
  keyPlus.addEventListener('click', () => nudge(1));
  keyNext.addEventListener('click', () => activeField && focusNext(activeField.input));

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
      drawAll();
      save();
      toast('Swapped for this workout only. Your split is unchanged.');
    } else if (choice === 'removeSet') {
      const removed = ex.sets.pop();
      redrawExercise(exIndex);
      save();
      toast(`Set ${ex.sets.length + 1} removed`, {
        action: 'Undo',
        onAction: () => {
          if (!mounted || !w.exercises.includes(ex)) return;
          ex.sets.push(removed);
          drawAll();
          save();
        },
      });
    } else if (choice === 'up' || choice === 'down') {
      const target = exIndex + (choice === 'up' ? -1 : 1);
      [w.exercises[exIndex], w.exercises[target]] = [w.exercises[target], w.exercises[exIndex]];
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
      const [removed] = w.exercises.splice(exIndex, 1);
      drawAll();
      save();
      toast(`Removed ${ex.name}`, {
        action: 'Undo',
        onAction: () => {
          if (!mounted || w.exercises.includes(removed)) return;
          w.exercises.splice(Math.min(exIndex, w.exercises.length), 0, removed);
          drawAll();
          save();
        },
      });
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
    const prs = newPrCount();
    repo.finishWorkout(w);
    finished = true;
    rest = null;
    navigate(w.reopened ? '#/profile' : '#/home');
    const saved = w.reopened ? 'Changes saved' : 'Workout saved';
    toast(prs ? `${saved} · ${prs === 1 ? '1 new PR' : `${prs} new PRs`}` : saved);
  }

  async function discard() {
    const ok = await confirmDialog(
      w.reopened
        ? {
            title: 'Delete this workout?',
            body: `The whole workout from ${formatDayMonth(w.date)} is removed from your history, not just today’s changes. To keep it, tap Save instead.`,
            confirmLabel: 'Delete workout',
            danger: true,
          }
        : {
            title: 'Discard this workout?',
            body: 'Everything logged in it will be deleted.',
            confirmLabel: 'Discard',
            danger: true,
          },
    );
    if (!ok) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    const copy = structuredClone(w);
    repo.deleteWorkout(w);
    finished = true;
    rest = null;
    navigate('#/home');
    toast(w.reopened ? 'Workout deleted' : 'Workout discarded', {
      action: 'Undo',
      onAction: () => {
        // Only while nothing else has been started in its place.
        if (repo.getActiveWorkout()) return;
        repo.saveWorkout(copy);
        navigate('#/workout');
      },
    });
  }

  // ---------- Rest timer ----------

  const restLabel = h('span', { class: 'rest-label' }, 'Rest');
  const restTime = h('span', { class: 'rest-time' });
  const restFill = h('span', { class: 'rest-fill' });
  const restButton = (text, label, onclick) => h('button', { class: 'btn btn-quiet btn-small rest-btn', type: 'button', 'aria-label': label, onclick }, text);
  const restBar = h(
    'div',
    { class: 'rest-bar', role: 'timer', 'aria-label': 'Rest timer', hidden: true },
    h('span', { class: 'rest-text' }, restLabel, restTime),
    restButton(`−${REST_NUDGE}`, `${REST_NUDGE} seconds less rest`, () => nudgeRest(-REST_NUDGE)),
    restButton(`+${REST_NUDGE}`, `${REST_NUDGE} seconds more rest`, () => nudgeRest(REST_NUDGE)),
    restButton('Skip', 'Skip the rest', () => stopRest()),
    h('span', { class: 'rest-track', 'aria-hidden': 'true' }, restFill),
  );
  let restTick = null;
  let restOverTimer = null;

  function startRest() {
    const seconds = repo.getSettings().restSeconds;
    if (!seconds) return;
    rest = { workoutId: w.id, endsAt: Date.now() + seconds * 1000, total: seconds * 1000 };
    drawRest();
  }

  function nudgeRest(seconds) {
    if (!rest) return;
    rest.endsAt += seconds * 1000;
    rest.total = Math.max(rest.total + seconds * 1000, rest.endsAt - Date.now(), 1000);
    drawRest();
  }

  function stopRest() {
    rest = null;
    drawRest();
  }

  function drawRest() {
    clearTimeout(restOverTimer);
    restBar.classList.remove('is-over');
    if (!rest || rest.workoutId !== w.id) {
      restBar.hidden = true;
      clearInterval(restTick);
      restTick = null;
      return;
    }
    const msLeft = rest.endsAt - Date.now();
    if (msLeft <= 0) {
      // Just ran out while watching: buzz and say so for a moment. Long gone
      // (the phone was locked, or another screen was open): just put it away.
      const justNow = msLeft > -3000;
      rest = null;
      clearInterval(restTick);
      restTick = null;
      if (!justNow) {
        restBar.hidden = true;
        return;
      }
      navigator.vibrate?.([200, 100, 200]);
      restBar.classList.add('is-over');
      restLabel.textContent = 'Rest over. Next set';
      restTime.textContent = '';
      restFill.style.setProperty('--progress', '0%');
      restOverTimer = setTimeout(() => (restBar.hidden = true), 4000);
      return;
    }
    const left = Math.ceil(msLeft / 1000);
    restBar.hidden = false;
    restLabel.textContent = 'Rest';
    restTime.textContent = `${Math.floor(left / 60)}:${pad(left % 60)}`;
    restFill.style.setProperty('--progress', `${Math.min(100, (msLeft / rest.total) * 100)}%`);
    restTick ??= setInterval(drawRest, 250);
  }

  updateTime();
  drawAll();
  drawRest();
  el.append(
    h(
      'section',
      { class: 'page workout' },
      // Leaving keeps the workout going: Home and the bar at the bottom bring you back.
      h('div', { class: 'page-bar' }, h('a', { class: 'back-link', href: '#/home' }, h('span', { html: ICONS.back }), 'Home')),
      h(
        'div',
        { class: 'tiles wk-stats' },
        stat(isToday ? ICONS.clock : ICONS.calendar, isToday ? 'Time' : 'Date', timeValue),
        stat(ICONS.weight, 'Volume', volumeValue),
        stat(ICONS.layers, 'Sets', setsValue),
      ),
      h('div', { class: 'progress', 'aria-hidden': 'true' }, progressFill),
      list,
      h(
        'div',
        { class: 'workout-more' },
        h('button', { class: 'btn btn-danger-quiet', type: 'button', onclick: discard }, w.reopened ? 'Delete workout' : 'Discard workout'),
      ),
      h(
        'div',
        { class: 'wk-footer' },
        restBar,
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: addExercise }, 'Add exercise'),
        h('button', { class: 'btn', type: 'button', onclick: finish }, w.reopened ? 'Save' : 'Finish'),
      ),
      keybar,
    ),
  );

  return () => {
    mounted = false;
    document.removeEventListener('visibilitychange', onHide);
    document.body.classList.remove('has-footer');
    clearInterval(timeTimer);
    clearInterval(restTick);
    clearTimeout(restOverTimer);
    if (!finished) flush();
  };
}
