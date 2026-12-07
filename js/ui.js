// Small DOM helpers shared by all views.

// h('button', { class: 'btn', onclick: fn }, 'Label', child, ...)
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2), value);
    } else if (key === 'html') {
      el.innerHTML = value; // only used with trusted, static SVG strings
    } else if (key === 'dataset') {
      Object.assign(el.dataset, value);
    } else if (value === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, value);
    }
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

export function clear(el) {
  el.replaceChildren();
  return el;
}

// Inline icons (24px, stroke = currentColor).
const svg = (paths) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const ICONS = {
  home: svg('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>'),
  settings: svg(
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  ),
  minus: svg('<path d="M5 12h14"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  split: svg('<path d="M4 6h16M4 12h16M4 18h10"/>'),
  dumbbell: svg('<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>'),
  profile: svg('<circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
  up: svg('<path d="m6 15 6-6 6 6"/>'),
  down: svg('<path d="m6 9 6 6 6-6"/>'),
  close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  more: svg('<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  chevron: svg('<path d="m9 6 6 6-6 6"/>'),
  back: svg('<path d="m15 6-6 6 6 6"/>'),
  play: svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>'),
  food: svg('<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9"/><path d="M17 21V3c-2.2 1-3.5 3.6-3.5 7v3H17"/>'),
  layers: svg('<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>'),
  weight: svg('<path d="M6.5 8h11l2.5 12H4z"/><circle cx="12" cy="5.5" r="2.5"/>'),
  clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  calendar: svg('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17"/>'),
  scale: svg('<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M8.5 9a5 5 0 0 1 7 0M12 9.5l1.5-2"/>'),
  flame: svg('<path d="M12 21c-4 0-6.5-2.7-6.5-6.2 0-3.6 3-5.6 3.6-9.3 2.4 1.3 3.6 3.6 3.6 5.6 1-.6 1.6-1.8 1.7-3 2 1.6 4.1 4 4.1 6.7 0 3.5-2.5 6.2-6.5 6.2z"/>'),
  trophy: svg('<path d="M7.5 4h9v5a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6H4.5a3 3 0 0 0 3 4M16.5 6h3a3 3 0 0 1-3 4M12 13.5V17M8.5 20h7l-1-3h-5z"/>'),
  star: svg('<path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.8l-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z"/>'),
  starFill: svg('<path d="m12 3.5 2.6 5.3 5.9.9-4.2 4.1 1 5.8L12 16.8l-5.3 2.8 1-5.8-4.2-4.1 5.9-.9z" fill="currentColor"/>'),
  bell: svg('<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/>'),
};


// ---------- Look (Settings › Look) ----------
// White: white buttons and light fills, the default. Violet: violet buttons and
// mid-grey fills, for phones whose dark mode lightens light fills.

const LOOK_KEY = 'look';

export function currentLook() {
  try {
    return localStorage.getItem(LOOK_KEY) === 'violet' ? 'violet' : 'white';
  } catch {
    return 'white';
  }
}

export function applyLook(look = currentLook()) {
  if (look === 'violet') document.documentElement.dataset.look = 'violet';
  else delete document.documentElement.dataset.look;
}

export function setLook(look) {
  try {
    localStorage.setItem(LOOK_KEY, look);
  } catch {
    // Private mode: the look still changes for now.
  }
  applyLook(look);
}

// ---------- Numbers and cards (one template for every widget) ----------

// 12400 -> '12.4k', 950 -> '950', 1250000 -> '1.3M'.
export function formatCompact(n) {
  const abs = Math.abs(n);
  if (abs >= 1e6) return `${(n / 1e6).toFixed(abs >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M`;
  if (abs >= 1e4) return `${(n / 1e3).toFixed(abs >= 1e5 ? 0 : 1).replace(/\.0$/, '')}k`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, '')}k`;
  return String(Math.round(n * 10) / 10);
}

// A big number with a small grey unit: metric('41.2k', 'kg').
export function metric(value, unit = '', { size = '' } = {}) {
  return h('span', { class: size ? `metric metric-${size}` : 'metric' }, String(value), unit ? h('small', {}, unit) : null);
}

// '+12%' in green, '−8%' in coral, '0%' in grey. null -> nothing.
// invert: a fall is good (body weight on a cutting goal). suffix: '%' or ' kg'.
// neutral: grey whatever the sign (no goal to judge it by).
export function deltaBadge(value, { suffix = '%', invert = false, digits = 0, neutral = false } = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const rounded = Number(value.toFixed(digits));
  const tone = rounded === 0 || neutral ? 'flat' : (rounded > 0) !== invert ? 'up' : 'down';
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  return h('span', { class: `delta is-${tone}` }, `${sign}${Math.abs(rounded)}${suffix}`);
}

// Grey pill with an optional icon: chip(ICONS.clock, '~45 min').
export function chip(icon, text, { cls = '' } = {}) {
  return h('span', { class: `chip-meta ${cls}`.trim() }, icon ? h('span', { class: 'chip-icon', html: icon }) : null, text);
}

// Small square stat: icon top left, delta top right, number, caption.
export function statTile({ icon, value, unit = '', label, delta = null }) {
  return h(
    'div',
    { class: 'tile' },
    h('div', { class: 'tile-top' }, icon ? h('span', { class: 'tile-icon', html: icon }) : h('span'), delta),
    metric(value, unit, { size: 'tile' }),
    h('p', { class: 'caption' }, label),
  );
}

// The card template: icon + title (+ meta and a chevron when it links somewhere),
// then optionally a big value with its delta and a muted line, then the body.
export function widget({ icon, title, meta = null, href = null, value = null, unit = '', delta = null, sub = null, body = null, cls = '', label = null }) {
  return h(
    href ? 'a' : 'section',
    { class: `card widget ${href ? 'is-link' : ''} ${cls}`.trim(), href, 'aria-label': label ?? undefined },
    h(
      'div',
      { class: 'w-head' },
      icon ? h('span', { class: 'w-icon', html: icon }) : null,
      h('h2', { class: 'w-title' }, title),
      meta ? h('span', { class: 'w-meta' }, meta) : null,
      href ? h('span', { class: 'w-chev', html: ICONS.chevron }) : null,
    ),
    value !== null ? h('div', { class: 'w-value' }, metric(value, unit), delta) : null,
    sub ? h('p', { class: 'w-sub' }, sub) : null,
    body,
  );
}

// Opens a bottom sheet. build(close) returns its content; close(value) resolves the promise.
function openSheet(labelId, build, { fullHeight = false } = {}) {
  return new Promise((resolve) => {
    const dialog = h('dialog', { class: fullHeight ? 'sheet sheet-tall' : 'sheet', 'aria-labelledby': labelId });
    let closed = false;
    const close = (value) => {
      if (closed) return;
      closed = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(null);
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) close(null);
    });
    swipeToClose(dialog, () => close(null));
    dialog.append(...[build(close)].flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
    document.body.append(dialog);
    dialog.showModal();
  });
}

// Drag a sheet down by its top edge (the handle and title) to close it.
function swipeToClose(dialog, onClose) {
  let startY = null;
  let startTime = 0;
  let dy = 0;
  dialog.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1 || dialog.scrollTop > 0) return;
      if (e.target.closest('input, textarea, select, button, a, .chip-scroll')) return;
      const y = e.touches[0].clientY;
      if (y - dialog.getBoundingClientRect().top > 64) return;
      startY = y;
      startTime = e.timeStamp;
      dy = 0;
      dialog.style.transition = 'none';
    },
    { passive: true },
  );
  dialog.addEventListener(
    'touchmove',
    (e) => {
      if (startY === null) return;
      dy = Math.max(0, e.touches[0].clientY - startY);
      dialog.style.transform = `translateY(${dy}px)`;
      e.preventDefault();
    },
    { passive: false },
  );
  const end = (e) => {
    if (startY === null) return;
    const flick = dy > 30 && dy / Math.max(1, e.timeStamp - startTime) > 0.5;
    startY = null;
    dialog.style.transition = 'transform 0.18s ease';
    if (dy > 110 || flick) {
      dialog.style.transform = 'translateY(100%)';
      setTimeout(onClose, 150);
    } else {
      dialog.style.transform = '';
    }
  };
  dialog.addEventListener('touchend', end);
  dialog.addEventListener('touchcancel', end);
}

// Text entry sheet. Resolves the trimmed text, or null when cancelled.
// type: 'password' hides what's typed and keeps it exactly as typed (no trimming).
export function promptDialog({ title, label, value = '', confirmLabel, placeholder = '', type = 'text', autocomplete = 'off' }) {
  const secret = type === 'password';
  return openSheet('prompt-title', (close) => {
    const input = h('input', {
      class: 'field',
      type,
      value,
      placeholder,
      maxlength: secret ? '200' : '40',
      autocomplete,
      autocapitalize: secret ? 'off' : 'sentences',
      enterkeyhint: 'done',
      'aria-label': label,
    });
    const submit = () => {
      const text = secret ? input.value : input.value.trim();
      if (text) close(text);
      else input.focus();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submit();
    });
    requestAnimationFrame(() => {
      input.focus();
      input.select();
    });
    return [
      h('h2', { id: 'prompt-title', class: 'sheet-title' }, title),
      h('label', { class: 'field-label' }, label, input),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(null) }, 'Cancel'),
        h('button', { class: 'btn', type: 'button', onclick: submit }, confirmLabel),
      ),
    ];
  });
}

// Menu of actions. Resolves the chosen action's id, or null.
// An action can have a detail: a smaller second line under its label.
export function actionSheet({ title, actions }) {
  return openSheet('actions-title', (close) => [
    h('h2', { id: 'actions-title', class: 'sheet-title' }, title),
    h(
      'div',
      { class: 'sheet-list' },
      actions.map((a) =>
        h(
          'button',
          { class: a.danger ? 'sheet-item is-danger' : 'sheet-item', type: 'button', onclick: () => close(a.id) },
          a.detail ? [h('span', { class: 'sheet-item-label' }, a.label), h('span', { class: 'sheet-item-detail' }, a.detail)] : a.label,
        ),
      ),
    ),
    h('button', { class: 'btn btn-quiet sheet-cancel', type: 'button', onclick: () => close(null) }, 'Cancel'),
  ]);
}

// Exercise picker: type to filter known exercises or add a new name.
// Resolves { id, name } for a known exercise, { id: null, name } for a new one, or null.
export function pickExercise({ title, exercises }) {
  return openSheet(
    'picker-title',
    (close) => {
      const sorted = [...exercises].sort((a, b) => a.name.localeCompare(b.name));
      const input = h('input', {
        class: 'field',
        type: 'text',
        placeholder: 'Search or type a new exercise',
        maxlength: '40',
        autocomplete: 'off',
        autocapitalize: 'sentences',
        enterkeyhint: 'done',
        'aria-label': 'Exercise name',
      });
      const list = h('div', { class: 'sheet-list picker-list' });
      const render = () => {
        const text = input.value.replace(/\s+/g, ' ').trim();
        const query = text.toLowerCase();
        const matches = sorted.filter((e) => e.name.toLowerCase().includes(query));
        const exact = sorted.some((e) => e.name.toLowerCase() === query);
        clear(list).append(
          ...[
            text && !exact
              ? h('button', { class: 'sheet-item is-new', type: 'button', onclick: () => close({ id: null, name: text }) }, `Add “${text}”`)
              : null,
            ...matches.map((e) =>
              h('button', { class: 'sheet-item', type: 'button', onclick: () => close({ id: e.id, name: e.name }) }, e.name),
            ),
            !text && !sorted.length ? h('p', { class: 'sheet-body' }, 'Type the name of your first exercise.') : null,
          ].filter(Boolean),
        );
      };
      input.addEventListener('input', render);
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const text = input.value.replace(/\s+/g, ' ').trim();
        if (!text) return;
        const known = sorted.find((x) => x.name.toLowerCase() === text.toLowerCase());
        close(known ? { id: known.id, name: known.name } : { id: null, name: text });
      });
      render();
      requestAnimationFrame(() => input.focus());
      return [
        h('h2', { id: 'picker-title', class: 'sheet-title' }, title),
        input,
        list,
        h('button', { class: 'btn btn-quiet sheet-cancel', type: 'button', onclick: () => close(null) }, 'Cancel'),
      ];
    },
    { fullHeight: true },
  );
}

// A short message at the bottom. With an action (toast('Removed', { action: 'Undo',
// onAction })), it has a button and stays a little longer so there's time to tap it.
let toastTimer;
export function toast(message, { action = null, onAction = null } = {}) {
  const el = document.getElementById('toast');
  const hide = () => el.classList.remove('is-visible');
  clearTimeout(toastTimer);
  el.replaceChildren(h('span', { class: 'toast-text' }, message));
  const withAction = Boolean(action && onAction);
  if (withAction) {
    el.append(
      h(
        'button',
        {
          class: 'toast-action',
          type: 'button',
          onclick: () => {
            clearTimeout(toastTimer);
            hide();
            el.classList.remove('has-action');
            onAction();
          },
        },
        action,
      ),
    );
  }
  el.classList.toggle('has-action', withAction);
  el.classList.add('is-visible');
  toastTimer = setTimeout(hide, withAction ? 6000 : 3000);
}

// Bottom-sheet confirmation. Resolves true when the confirm button is tapped.
export function confirmDialog({ title, body, confirmLabel, cancelLabel = 'Cancel', danger = false }) {
  return openSheet('sheet-title', (close) => [
    h('h2', { id: 'sheet-title', class: 'sheet-title' }, title),
    body && h('p', { class: 'sheet-body' }, body),
    h(
      'div',
      { class: 'sheet-actions' },
      h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(false) }, cancelLabel),
      h('button', { class: danger ? 'btn btn-danger' : 'btn', type: 'button', onclick: () => close(true) }, confirmLabel),
    ),
  ]).then((result) => result === true);
}

// Number control with large - and + buttons. onChange receives the new value.
// format(value) gives the text shown (default: the number).
export function stepper({ value, min, max, step = 1, label, unit, onChange, format = String }) {
  let current = value;
  const output = h('output', { class: 'stepper-value', 'aria-live': 'polite' }, format(current));
  const set = (next) => {
    const clamped = Math.min(max, Math.max(min, Math.round(next * 1000) / 1000));
    if (clamped === current) return;
    current = clamped;
    output.textContent = format(current);
    minus.disabled = current <= min;
    plus.disabled = current >= max;
    onChange(current);
  };
  const minus = h('button', {
    class: 'stepper-btn',
    type: 'button',
    'aria-label': `Decrease ${label}`,
    html: ICONS.minus,
    onclick: () => set(current - step),
  });
  const plus = h('button', {
    class: 'stepper-btn',
    type: 'button',
    'aria-label': `Increase ${label}`,
    html: ICONS.plus,
    onclick: () => set(current + step),
  });
  minus.disabled = current <= min;
  plus.disabled = current >= max;
  const el = h(
    'div',
    { class: 'stepper', role: 'group', 'aria-label': label },
    minus,
    h('div', { class: 'stepper-readout' }, output, unit && h('span', { class: 'stepper-unit' }, unit)),
    plus,
  );
  // Shows a value that changed elsewhere (another device) without calling onChange.
  el.setValue = (next) => {
    current = next;
    output.textContent = format(current);
    minus.disabled = current <= min;
    plus.disabled = current >= max;
  };
  return el;
}

// Body parts for an exercise: one main part and any others it also works.
// parts: [{ id, name }]. Resolves { primary, secondary } or null when cancelled.
export function pickBodyParts({ title, parts, primary = null, secondary = [] }) {
  return openSheet('parts-title', (close) => {
    let main = primary;
    const extra = new Set(secondary);
    const mainRow = h('div', { class: 'chip-row', role: 'radiogroup', 'aria-label': 'Main body part' });
    const extraRow = h('div', { class: 'chip-row', role: 'group', 'aria-label': 'Also works' });
    const draw = () => {
      clear(mainRow).append(
        ...parts.map((p) =>
          h(
            'button',
            {
              class: 'chip',
              type: 'button',
              role: 'radio',
              'aria-checked': String(main === p.id),
              onclick: () => {
                main = main === p.id ? null : p.id;
                extra.delete(main);
                draw();
              },
            },
            p.name,
          ),
        ),
      );
      clear(extraRow).append(
        ...parts
          .filter((p) => p.id !== main)
          .map((p) =>
            h(
              'button',
              {
                class: 'chip chip-quiet',
                type: 'button',
                'aria-pressed': String(extra.has(p.id)),
                disabled: !main,
                onclick: () => {
                  if (extra.has(p.id)) extra.delete(p.id);
                  else extra.add(p.id);
                  draw();
                },
              },
              p.name,
            ),
          ),
      );
    };
    draw();
    return [
      h('h2', { id: 'parts-title', class: 'sheet-title' }, title),
      h('p', { class: 'sheet-body' }, 'Sets count fully for the main part and half for the others. This feeds your profile radar.'),
      h('p', { class: 'chip-label' }, 'Main'),
      mainRow,
      h('p', { class: 'chip-label' }, 'Also works'),
      extraRow,
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', type: 'button', onclick: () => close(null) }, 'Cancel'),
        h('button', { class: 'btn', type: 'button', onclick: () => close({ primary: main, secondary: main ? [...extra] : [] }) }, 'Save'),
      ),
    ];
  });
}

// Open a custom bottom sheet. build(close) returns its content.
export { openSheet };
