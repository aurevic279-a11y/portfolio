const NS = 'http://www.w3.org/2000/svg';
export const $ = id => document.getElementById(id);
export const el = (tag, attrs, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) k.startsWith('--') ? n.style.setProperty(k, v) : n.setAttribute(k, v);
  n.append(...kids.flat().filter(k => k != null && k !== false)); // strings become text nodes, never HTML
  return n;
};
export const sv = (tag, attrs, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
  n.append(...kids);
  return n;
};
export const german = () => document.documentElement.lang === 'de';
export const t = (de, en) => (german() ? de : en);
export const num = (v, d = 0) => v.toLocaleString(t('de-DE', 'en-US'), { minimumFractionDigits: d, maximumFractionDigits: d });
export const money = (v, d = 0) => t(num(v, d) + ' $', '$' + num(v, d)); // 1.250 $ / $1,250
export const signed = (v, d = 0) => (v > 0 ? '+' : v < 0 ? '−' : '') + num(Math.abs(v), d);
export const percent = (v, d = 0) => signed(v, d) + t(' %', '%');
export const ago = ms => {
  const m = Math.floor(Math.max(0, Date.now() - ms) / 60_000);
  return m < 1 ? t('gerade eben', 'just now') : m < 60 ? t(`vor ${m} Min.`, `${m} min ago`) : m < 1440 ? t(`vor ${Math.floor(m / 60)} Std.`, `${Math.floor(m / 60)} h ago`) : t(`vor ${Math.floor(m / 1440)} T.`, `${Math.floor(m / 1440)} d ago`);
};
export const calm = matchMedia('(prefers-reduced-motion: reduce)');

// Run something only while its block is on screen and the tab is open. `on` starts it and returns a function that stops it.
export function whileVisible(node, on) {
  let stop = null, inView = false;
  const update = () => {
    const run = inView && !document.hidden;
    if (run && !stop) stop = on() || (() => {});
    if (!run && stop) { stop(); stop = null; }
  };
  new IntersectionObserver(e => { inView = e.at(-1).isIntersecting; update(); }, { rootMargin: '80px' }).observe(node);
  document.addEventListener('visibilitychange', update);
}
// Call `fn` now and then every `ms` until stopped.
export const every = (ms, fn) => { fn(); const id = setInterval(fn, ms); return () => clearInterval(id); };

export const bus = new EventTarget(); // live data for everyone who wants to show it
export function loop(frame) { // requestAnimationFrame loop with the time since the last frame
  let id, last = performance.now();
  const step = now => { const dt = Math.min(60, now - last); last = now; frame(dt); id = requestAnimationFrame(step); };
  id = requestAnimationFrame(step);
  return () => cancelAnimationFrame(id);
}
export function sharp(canvas, w, h) { // draw in CSS pixels, crisp on every display
  const r = Math.min(2, devicePixelRatio || 1); canvas.width = w * r; canvas.height = h * r;
  const c = canvas.getContext('2d'); c.scale(r, r); return c;
}
