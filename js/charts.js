// Hand-drawn SVG charts: gym-days grid, body-part radar, strength line and the
// Home sparkline and week bars. No chart library, so they work offline with
// nothing extra to cache. Grey only; violet marks the selected point or today.
import { parseDateKey } from './logic.js';

const NS = 'http://www.w3.org/2000/svg';

// s('rect', { x: 1, class: 'a' }, child, ...) builds an SVG element.
export function s(tag, attrs = {}, ...children) {
  const el = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value);
  }
  for (const child of children.flat(Infinity)) {
    if (child === undefined || child === null || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

const round = (n) => Math.round(n * 10) / 10;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------- Gym-days grid ----------

const CELL = 13;
const GAP = 3;
const STEP = CELL + GAP;
const LEFT = 30;
const TOP = 18;

// weeks: columns of 7 date keys (Sunday first). levelOf(key) -> 0..4.
export function heatmap({ weeks, levelOf, todayKey, selected, label, onSelect }) {
  const width = LEFT + weeks.length * STEP;
  const height = TOP + 7 * STEP;
  // A month's name sits over the week that contains its 1st.
  const monthLabels = [];
  weeks.forEach((week, col) => {
    const first = week.find((key) => key.endsWith('-01'));
    if (first) monthLabels.push(s('text', { class: 'heat-month', x: LEFT + col * STEP, y: 11 }, MONTHS[parseDateKey(first).getMonth()]));
  });
  const cells = [];
  weeks.forEach((week, col) =>
    week.forEach((key, row) => {
      if (key > todayKey) return;
      const classes = ['heat-cell', `lv-${levelOf(key)}`, key === todayKey && 'is-today', key === selected && 'is-selected'];
      cells.push(
        s('rect', {
          class: classes.filter(Boolean).join(' '),
          x: LEFT + col * STEP,
          y: TOP + row * STEP,
          width: CELL,
          height: CELL,
          rx: 3,
          'data-date': key,
        }),
      );
    }),
  );
  const svg = s(
    'svg',
    {
      class: 'heatmap',
      viewBox: `0 0 ${width} ${height}`,
      width,
      height,
      role: 'img',
      'aria-label': label,
      onclick: (e) => {
        const key = e.target.getAttribute?.('data-date');
        if (key) onSelect?.(key);
      },
    },
    monthLabels,
    ['Mon', 'Wed', 'Fri'].map((day, i) => s('text', { class: 'heat-day', x: 0, y: TOP + (i * 2 + 1) * STEP + CELL - 2 }, day)),
    cells,
  );
  return svg;
}

// ---------- Body-part radar ----------

const R = 100;
const C = 160;

const point = (i, n, r) => {
  const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
  return [round(C + r * Math.cos(angle)), round(C + r * Math.sin(angle))];
};
const shape = (values, n) =>
  values.map((v, i) => point(i, n, R * Math.max(0, Math.min(1, v))).join(',')).join(' ');

// axes: [{ label, value: 0..1 }]. compare: [0..1] per axis or null.
export function radar({ axes, compare = null, selected = null, label, onSelect }) {
  const n = axes.length;
  const top = axes.reduce((best, a, i) => (a.value > axes[best].value ? i : best), 0);
  const hasTop = axes[top].value > 0;
  const rings = [0.25, 0.5, 0.75, 1].map((f) =>
    s('polygon', { class: f === 1 ? 'radar-ring is-outer' : 'radar-ring', points: shape(Array(n).fill(f), n) }),
  );
  const spokes = axes.map((_, i) => {
    const [x, y] = point(i, n, R);
    return s('line', { class: 'radar-spoke', x1: C, y1: C, x2: x, y2: y });
  });
  const mine = axes.map((a) => a.value);
  const labels = axes.map((a, i) => {
    const [x, y] = point(i, n, R + 30);
    const classes = ['radar-label', hasTop && i === top && 'is-top', selected === i && 'is-selected'];
    return s(
      'g',
      { class: 'radar-hit', role: 'button', tabindex: 0, 'aria-label': `${a.label}: ${a.detail ?? ''}`, onclick: () => onSelect?.(i), onkeydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect?.(i)) },
      s('circle', { class: 'radar-target', cx: x, cy: y, r: 26 }),
      s('text', { class: classes.filter(Boolean).join(' '), x, y: y + 5, 'text-anchor': 'middle' }, a.label),
    );
  });
  return s(
    'svg',
    { class: 'radar', viewBox: '0 0 320 320', role: 'img', 'aria-label': label },
    s('circle', { class: 'radar-disc', cx: C, cy: C, r: R + 8 }),
    rings,
    spokes,
    compare && s('polygon', { class: 'radar-compare', points: shape(compare, n) }),
    s('polygon', { class: 'radar-shape', points: shape(mine, n) }),
    mine.map((v, i) => {
      const [x, y] = point(i, n, R * Math.max(0, Math.min(1, v)));
      return s('circle', { class: selected === i ? 'radar-dot is-selected' : 'radar-dot', cx: x, cy: y, r: selected === i ? 5 : 3.5 });
    }),
    labels,
  );
}

// ---------- Strength line ----------

const W = 340;
const H = 190;
const PAD = { left: 10, right: 12, top: 14, bottom: 26 };

function niceTicks(min, max, count = 4) {
  const span = max - min || 1;
  const raw = span / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => span / st <= count) ?? 10 * mag;
  const start = Math.floor(min / step) * step;
  const ticks = [];
  for (let v = start; v <= max + step * 0.001; v += step) ticks.push(Math.round(v * 100) / 100);
  if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

// points: [{ date, value, pr }], oldest first. goal: optional value drawn as a dashed line.
export function lineChart({ points, selected = null, label, onSelect, unit = 'kg', goal = null }) {
  const times = points.map((p) => parseDateKey(p.date).getTime());
  const t0 = times[0];
  const t1 = times[times.length - 1] === t0 ? t0 + 86400e3 : times[times.length - 1];
  const values = points.map((p) => p.value);
  if (goal !== null) values.push(goal);
  const ticks = niceTicks(Math.min(...values) * 0.97, Math.max(...values) * 1.02);
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const x = (t) => round(PAD.left + ((t - t0) / (t1 - t0)) * (W - PAD.left - PAD.right));
  const y = (v) => round(H - PAD.bottom - ((v - y0) / (y1 - y0 || 1)) * (H - PAD.top - PAD.bottom));
  const xy = points.map((p, i) => [x(times[i]), y(p.value)]);
  const line = xy.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join(' ');
  const area = `${line} L${xy[xy.length - 1][0]},${H - PAD.bottom} L${xy[0][0]},${H - PAD.bottom} Z`;

  // Month ticks, at most 5.
  const months = [];
  const d = new Date(t0);
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  for (; d.getTime() <= t1; d.setMonth(d.getMonth() + 1)) months.push(new Date(d));
  const every = Math.ceil(months.length / 5) || 1;

  const nearest = (clientX, svg) => {
    const box = svg.getBoundingClientRect();
    const px = ((clientX - box.left) / box.width) * W;
    let best = 0;
    xy.forEach(([cx], i) => {
      if (Math.abs(cx - px) < Math.abs(xy[best][0] - px)) best = i;
    });
    return best;
  };

  const svg = s(
    'svg',
    { class: 'line-chart', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': label },
    s('defs', {}, s('linearGradient', { id: 'line-fill', x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: '0%', class: 'line-fill-top' }), s('stop', { offset: '100%', class: 'line-fill-bottom' }))),
    months.filter((_, i) => i % every === 0).map((m) =>
      s('text', { class: 'line-axis', x: x(m.getTime()), y: H - 8, 'text-anchor': 'middle' }, MONTHS[m.getMonth()]),
    ),
    goal !== null && [
      s('line', { class: 'line-goal', x1: PAD.left, x2: W - PAD.right, y1: y(goal), y2: y(goal) }),
      s('text', { class: 'line-goal-label', x: W - PAD.right - 2, y: y(goal) - 5, 'text-anchor': 'end' }, 'Goal'),
    ],
    points.length > 1 && s('path', { class: 'line-area', d: area }),
    points.length > 1 && s('path', { class: 'line-path', d: line }),
    selected !== null && s('line', { class: 'line-cursor', x1: xy[selected][0], x2: xy[selected][0], y1: PAD.top, y2: H - PAD.bottom }),
    points.map((p, i) =>
      i === selected || i === points.length - 1
        ? s('circle', {
            class: ['line-dot', selected === i && 'is-selected', i === points.length - 1 && 'is-last'].filter(Boolean).join(' '),
            cx: xy[i][0],
            cy: xy[i][1],
            r: selected === i ? 6 : 4.5,
          })
        : null,
    ),
    s('rect', {
      class: 'line-hit',
      x: 0,
      y: 0,
      width: W,
      height: H,
      onclick: (e) => onSelect?.(nearest(e.clientX, svg)),
    }),
  );
  return svg;
}

// ---------- Home: sparkline and week bars ----------

// Area sparkline with no axes that runs to the card's edges (the card sets the
// negative margins). Dot on the last point. goal: optional dashed line.
export function areaSpark({ values, goal = null, label }) {
  const w = 300;
  const h = 74;
  const all = goal === null ? values : [...values, goal];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const END = 0.9; // the line stops short of the right edge so its last dot shows
  const x = (i) => round(values.length > 1 ? (i / (values.length - 1)) * w * END : w * END);
  const y = (v) => round(h - 8 - ((v - lo) / span) * (h - 26));
  const pts = values.map((v, i) => [x(i), y(v)]);
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px},${py}`).join('');
  const last = pts[pts.length - 1];
  const wrap = document.createElement('div');
  wrap.className = 'spark';
  wrap.setAttribute('role', 'img');
  wrap.setAttribute('aria-label', label);
  wrap.append(
    s(
      'svg',
      { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' },
      s('defs', {}, s('linearGradient', { id: 'spark-fill', x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: '0%', class: 'spark-fill-top' }), s('stop', { offset: '100%', class: 'spark-fill-bottom' }))),
      values.length > 1 && s('path', { class: 'spark-area', d: `${line}L${last[0]},${h}L0,${h}Z` }),
      goal !== null && s('path', { class: 'spark-goal', d: `M0,${y(goal)}H${w}` }),
      values.length > 1 && s('path', { class: 'spark-line', d: line }),
    ),
  );
  // The SVG stretches sideways, so the round dot is drawn in HTML.
  const dot = document.createElement('i');
  dot.className = 'spark-dot';
  dot.style.left = `calc(${(last[0] / w) * 100}% - 4.5px)`;
  dot.style.top = `${last[1] - 4.5}px`;
  wrap.append(dot);
  return wrap;
}

// Seven bars, value above and day letter below; today's letter in violet.
export function barsWeek({ values, letters, todayIndex, label }) {
  const max = Math.max(...values, 1);
  const wrap = document.createElement('div');
  wrap.className = 'bars';
  wrap.setAttribute('role', 'img');
  wrap.setAttribute('aria-label', label);
  values.forEach((v, i) => {
    const bar = document.createElement('div');
    bar.className = i === todayIndex ? 'bar is-today' : 'bar';
    bar.innerHTML = v
      ? `<b>${v}</b><i style="height:${Math.max(8, Math.round((v / max) * 56))}px"></i>`
      : '<i class="is-zero"></i>';
    const letter = document.createElement('span');
    letter.textContent = letters[i];
    bar.append(letter);
    wrap.append(bar);
  });
  return wrap;
}
