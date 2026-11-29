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
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

export const ICONS = {
  home: svg('<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5h4v5"/>'),
  settings: svg(
    '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  ),
  minus: svg('<path d="M5 12h14"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
};

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3000);
}

// Bottom-sheet confirmation. Resolves true when the confirm button is tapped.
export function confirmDialog({ title, body, confirmLabel, cancelLabel = 'Cancel', danger = false }) {
  return new Promise((resolve) => {
    const dialog = h(
      'dialog',
      { class: 'sheet', 'aria-labelledby': 'sheet-title' },
      h('h2', { id: 'sheet-title', class: 'sheet-title' }, title),
      body && h('p', { class: 'sheet-body' }, body),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { class: 'btn btn-quiet', value: 'cancel', type: 'button', onclick: () => close(false) }, cancelLabel),
        h(
          'button',
          { class: danger ? 'btn btn-danger' : 'btn', type: 'button', onclick: () => close(true) },
          confirmLabel,
        ),
      ),
    );
    function close(result) {
      dialog.close();
      dialog.remove();
      resolve(result);
    }
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(false);
    });
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) close(false); // tap on the dimmed backdrop
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}

// Number control with large - and + buttons. onChange receives the new value.
export function stepper({ value, min, max, step = 1, label, unit, onChange }) {
  let current = value;
  const output = h('output', { class: 'stepper-value', 'aria-live': 'polite' }, String(current));
  const set = (next) => {
    const clamped = Math.min(max, Math.max(min, next));
    if (clamped === current) return;
    current = clamped;
    output.textContent = String(current);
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
    output.textContent = String(current);
    minus.disabled = current <= min;
    plus.disabled = current >= max;
  };
  return el;
}
