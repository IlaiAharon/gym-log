// Main buttons drawn on a canvas, in Samsung Internet only.
//
// Samsung Internet's dark mode repaints every colour a page uses, even on pages
// that declare color-scheme: dark only: the white main button comes out grey and
// its black label white. Every CSS way of drawing white failed on a phone, but
// canvas pixels are left alone (tests/force-dark.html, tests/force-dark-2.html).
// So there, each main button gets a canvas that draws its fill, icon and label;
// the real label stays in the button, transparent, for layout and screen readers.

// The main button: white (or violet) pill. Quiet and danger buttons are dark
// fills, which Samsung leaves about as they are.
const PRIMARY = '.btn:not(.btn-quiet):not(.btn-tonal):not(.btn-danger):not(.btn-danger-quiet)';

export function wantsPaint() {
  try {
    if (localStorage.getItem('paint') === 'on') return true;
  } catch {
    // Private mode: fall through to the browser check.
  }
  return /SamsungBrowser/i.test(navigator.userAgent);
}

export function startPainting(root = document.body) {
  if (!wantsPaint() || document.documentElement.classList.contains('paints-buttons')) return;
  document.documentElement.classList.add('paints-buttons');

  const pending = new Set();
  let frame = 0;
  const schedule = (btn) => {
    pending.add(btn);
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      const list = [...pending];
      pending.clear();
      list.forEach(paint);
    });
  };
  const repaintAll = () => root.querySelectorAll('.is-painted').forEach(schedule);

  const resize = new ResizeObserver((entries) => entries.forEach((e) => schedule(e.target)));
  const watched = new WeakSet();
  const watch = (btn) => {
    if (!watched.has(btn)) {
      watched.add(btn);
      resize.observe(btn);
    }
    schedule(btn);
  };
  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.matches(PRIMARY)) watch(node);
    node.querySelectorAll(PRIMARY).forEach(watch);
  };

  function paint(btn) {
    if (!btn.isConnected) {
      resize.unobserve(btn);
      watched.delete(btn);
      return;
    }
    let canvas = btn.querySelector(':scope > canvas.paint');
    if (!btn.matches(PRIMARY)) {
      canvas?.remove();
      btn.classList.remove('is-painted');
      return;
    }
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.className = 'paint';
      canvas.setAttribute('aria-hidden', 'true');
      btn.append(canvas);
    }
    btn.classList.add('is-painted');
    draw(btn, canvas, () => schedule(btn));
  }

  scan(root);
  new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(scan);
      const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      const btn = el?.closest(PRIMARY) ?? (el?.classList.contains('is-painted') ? el : null);
      // Our own canvas going in is the only change that needs no repaint.
      if (btn && !(r.type === 'childList' && [...r.addedNodes].every((n) => n.classList?.contains('paint')))) watch(btn);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'disabled'] });

  // Settings › Look changes the colours; a web font arriving changes the label.
  new MutationObserver(repaintAll).observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] });
  document.fonts?.addEventListener('loadingdone', repaintAll);
}

// ---------- Drawing ----------

const icons = new Map(); // SVG markup -> Image (null while loading)

function iconImage(markup, onReady) {
  if (icons.has(markup)) return icons.get(markup);
  icons.set(markup, null);
  const img = new Image();
  img.onload = () => {
    icons.set(markup, img);
    onReady();
  };
  img.src = `data:image/svg+xml,${encodeURIComponent(markup)}`;
  return null;
}

function pill(ctx, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(w, 0, w, h, r);
  ctx.arcTo(w, h, 0, h, r);
  ctx.arcTo(0, h, 0, 0, r);
  ctx.arcTo(0, 0, w, 0, r);
  ctx.closePath();
}

function draw(btn, canvas, redraw) {
  const w = btn.offsetWidth;
  const h = btn.offsetHeight;
  if (!w || !h) return;
  const dpr = window.devicePixelRatio || 1;
  const cw = Math.round(w * dpr);
  const ch = Math.round(h * dpr);
  if (canvas.width !== cw) canvas.width = cw;
  if (canvas.height !== ch) canvas.height = ch;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);

  const style = getComputedStyle(btn);
  const fill = style.getPropertyValue('--cta').trim() || '#fff';
  const ink = style.getPropertyValue('--on-cta').trim() || '#000';
  ctx.fillStyle = fill;
  pill(ctx, w, h, parseFloat(style.borderTopLeftRadius) || 0);
  ctx.fill();

  // Content positions come from the real (transparent) content, so the canvas
  // matches the layout exactly. The press animation scales the button, so undo it.
  const box = btn.getBoundingClientRect();
  const scale = box.width / w || 1;
  const at = (r) => ({ x: (r.left - box.left) / scale, y: (r.top - box.top) / scale, w: r.width / scale, h: r.height / scale });

  ctx.fillStyle = ink;
  const walker = document.createTreeWalker(btn, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeType === 1 && n.matches('canvas, svg *') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.nodeType === 1) {
      if (n.localName !== 'svg') continue;
      const r = at(n.getBoundingClientRect());
      if (!r.w || !r.h) continue;
      const copy = n.cloneNode(true);
      copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      copy.setAttribute('width', String(Math.round(r.w * dpr)));
      copy.setAttribute('height', String(Math.round(r.h * dpr)));
      const markup = new XMLSerializer().serializeToString(copy).replaceAll('currentColor', ink);
      const img = iconImage(markup, redraw);
      if (img) ctx.drawImage(img, r.x, r.y, r.w, r.h);
      continue;
    }
    const text = n.data;
    const start = text.search(/\S/);
    if (start < 0) continue;
    const end = text.trimEnd().length;
    const range = document.createRange();
    range.setStart(n, start);
    range.setEnd(n, end);
    const rect = range.getClientRects()[0];
    if (!rect) continue;
    const r = at(rect);
    const font = getComputedStyle(n.parentElement);
    ctx.font = `${font.fontStyle} ${font.fontWeight} ${font.fontSize} ${font.fontFamily}`;
    ctx.letterSpacing = font.letterSpacing === 'normal' ? '0px' : font.letterSpacing;
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(text.slice(start, end));
    // A text box is the font's ascent plus descent, so its top plus the ascent is the baseline.
    ctx.fillText(text.slice(start, end).replace(/\s+/g, ' '), r.x, r.y + m.fontBoundingBoxAscent);
  }
}
