// Live gold forecast: the price until this minute, the path the program expects, and the range it allows for.
// The forecast starts at the last full hour, so the current price wanders through it in real time.
import { sv, calm } from '../home/util.js';

const HOUR = 36e5;
const money = v => Math.round(v).toLocaleString(document.documentElement.lang === 'de' ? 'de-DE' : 'en-US');

// words(): { now, target, wrong, hours(h) }; opts: { height, past, candles, tip(event, bar, ema20, ema50), leave() }
export function forecast(box, opts) {
  let g = null, live = null, W = 0, geo = null, marker = null, played = false;

  function draw() {
    if (!g) return;
    W = box.clientWidth - 2 * parseFloat(getComputedStyle(box).paddingLeft); if (W <= 0) return;
    const H = opts.height(W), past = opts.past(W), big = opts.candles, w = opts.words(), B = g.bars.slice(-past), n = B.length, e20 = g.ema20.slice(-n), e50 = g.ema50.slice(-n), m = { l: 6, r: 56, t: 14, b: 26 };
    const c = g.call, main = c.main || [[0, g.px], [24, c.target]], end = main.at(-1), AHEAD = end[0] <= 23 ? 24 : 48; // look one day ahead, or two if the target is further away
    const cone = [[0, Array(5).fill(g.px)], ...[6, 12, 24, 48].filter(h => h <= AHEAD && g.range[h]).map(h => [h, g.range[h]])];
    const all = [...B.flatMap(b => [b[2], b[3]]), ...cone.flatMap(q => [q[1][0], q[1][4]]), c.target]; let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * .06; lo -= pad; hi += pad;
    const X = h => m.l + (h + n) / (n + AHEAD) * (W - m.l - m.r), Y = p => m.t + (hi - p) / (hi - lo) * (H - m.t - m.b), col = c.side > 0 ? 'var(--pos)' : 'var(--neg)', slot = X(1) - X(0);
    const svg = sv('svg', { height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': w.label(g) });
    const add = (...k) => svg.append(...k), text = (x, y, s, a = {}) => sv('text', { x, y, ...a }, s);

    // grid
    const raw = (hi - lo) / 5, p10 = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(k => k * p10 >= raw) * p10;
    for (let v = Math.ceil(lo / step) * step; v < hi; v += step) add(sv('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: 'var(--grid, var(--line))', opacity: big ? 1 : .6 }), text(W - m.r + 8, Y(v) + 4, money(v), { class: 'f-axis' }));
    let free = X(AHEAD) + 60; for (const h of [1, .75, .5, .25].map(k => k * AHEAD)) if (free - X(h) >= 58) { free = X(h); add(text(X(h), H - 8, w.hours(h), { 'text-anchor': h === AHEAD ? 'end' : 'middle' })); }
    if (big) { let day = ''; B.forEach((b, i) => { const d = new Date(b[0]), k = d.toDateString(); if (day && k !== day && X(i - n) < X(0) - 50) add(text(X(i - n), H - 8, d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }))); day = k; }); }
    // support and resistance
    const labels = [];
    if (big) for (const z of [...g.sup.slice(0, 2).map(z => ({ ...z, k: 'Support' })), ...g.res.slice(0, 2).map(z => ({ ...z, k: 'Resistance' }))]) {
      const y1 = Y(z.p + z.half), y2 = Y(z.p - z.half); if (y1 < m.t || y2 > H - m.b) continue;
      add(sv('rect', { x: m.l, width: X(0) - m.l, y: y1, height: Math.max(2, y2 - y1), fill: 'var(--muted)', opacity: .13 }));
      if (labels.every(l => Math.abs(l[0] - Y(z.p)) > 16)) labels.push([Y(z.p), `${z.k} ${money(z.p)}`]);
    }

    // everything right of "now" opens once when the chart first appears
    const id = 'future' + Math.random().toString(36).slice(2), clip = sv('rect', { x: X(0), y: 0, width: W - X(0), height: H }), future = sv('g', { 'clip-path': `url(#${id})` });
    add(sv('defs', {}, sv('clipPath', { id }, clip), sv('marker', { id: id + 'a', viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, sv('path', { d: 'M0 0L10 5L0 10Z', fill: col }))));
    const poly = (a, b) => 'M' + cone.map(q => `${X(q[0])} ${Y(q[1][b])}`).join('L') + 'L' + [...cone].reverse().map(q => `${X(q[0])} ${Y(q[1][a])}`).join('L') + 'Z';
    future.append(sv('path', { d: poly(0, 4), fill: 'var(--accent)', opacity: .13 }), sv('path', { d: poly(1, 3), fill: 'var(--accent)', opacity: .16 }));
    // expected path as a smooth curve
    const P = main.map(([h, p]) => [X(h), Y(p)]); let d = `M${P[0]}`;
    for (let i = 1; i < P.length; i++) { const [x1, y1] = P[i - 1], [x2, y2] = P[i], mx = (x1 + x2) / 2, last = i === P.length - 1; d += `C${mx} ${y1} ${last ? x2 - (x2 - x1) * .3 : mx} ${last ? y2 - (y2 - y1) * .5 : y2} ${x2} ${y2}`; } // the last piece arrives at an angle, so the arrow points where the price goes
    future.append(sv('path', { d, fill: 'none', stroke: col, 'stroke-width': 9, opacity: .14, 'stroke-linecap': 'round' }), sv('path', { d, class: 'f-path', fill: 'none', stroke: col, 'stroke-width': 2.6, 'stroke-dasharray': '7 7', 'marker-end': `url(#${id}a)` }));
    if (!calm.matches) { const runner = sv('circle', { r: 4.5, fill: col }); runner.append(sv('animateMotion', { path: d, dur: '3.6s', repeatCount: 'indefinite', keyPoints: '0;1;1', keyTimes: '0;.8;1', calcMode: 'spline', keySplines: '.4 0 .3 1;0 0 1 1' })); future.append(runner); }
    const tx = X(end[0]), ty = Y(end[1]);
    future.append(sv('circle', { cx: tx, cy: ty, r: 9, fill: 'none', stroke: col, 'stroke-width': 2, class: 'f-ring' }));
    const above = c.side > 0; future.append(text(Math.max(X(0) + 48, Math.min(tx, W - m.r - 48)), ty + (above ? -18 : 28), `${w.target} ${money(end[1])}`, { 'text-anchor': 'middle', class: 'f-label', style: `fill:${col};paint-order:stroke;stroke:var(--card);stroke-width:4px;stroke-linejoin:round` }));
    add(future);

    // the past
    if (big) {
      const bw = Math.max(1.5, Math.min(9, slot - 2));
      B.forEach(([, o, h, l, cl], i) => { const k = `var(--${cl >= o ? 'pos' : 'neg'})`, x = X(i - n + .5); add(sv('line', { x1: x, x2: x, y1: Y(h), y2: Y(l), stroke: k }), sv('rect', { x: x - bw / 2, width: bw, y: Y(Math.max(o, cl)), height: Math.max(1, Math.abs(Y(o) - Y(cl))), fill: k })); });
      for (const [e, k] of [[e20, 'e20'], [e50, 'e50']]) add(sv('path', { d: e.map((v, i) => (i ? 'L' : 'M') + X(i - n + .5) + ' ' + Y(Math.max(lo, Math.min(hi, v)))).join(''), fill: 'none', stroke: `var(--${k})`, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    } else {
      const line = B.map((b, i) => (i ? 'L' : 'M') + X(i - n + 1).toFixed(1) + ' ' + Y(b[4]).toFixed(1)).join('');
      add(sv('path', { d: line, fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
    }
    labels.forEach(([y, s]) => add(text(m.l + 6, y + 4, s, { style: 'paint-order:stroke;stroke:var(--card);stroke-width:4px;stroke-linejoin:round' })));
    add(sv('line', { x1: X(0), x2: X(0), y1: m.t - 4, y2: H - m.b, stroke: 'var(--muted)', 'stroke-dasharray': '3 4', opacity: .7 }));

    // the price right now
    const trail = sv('path', { fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2.2 }), pulse = sv('circle', { r: 5, fill: 'var(--ink)', class: 'f-pulse' }), dot = sv('circle', { r: 5, fill: 'var(--ink)', stroke: 'var(--card)', 'stroke-width': 2 }), tag = sv('g', {}, sv('rect', { x: W - m.r + 2, y: -10, width: 52, height: 20, rx: 5, fill: 'var(--ink)' }), text(W - m.r + 28, 4, '', { 'text-anchor': 'middle', style: 'fill:var(--card);font-weight:600' }));
    add(trail, pulse, dot, tag); marker = { trail, pulse, dot, tag }; geo = { X, Y, lo, hi };
    if (opts.tip) {
      const cross = sv('line', { y1: m.t, y2: H - m.b, stroke: 'var(--muted)', opacity: 0 }); add(cross);
      svg.addEventListener('pointermove', e => {
        const i = Math.floor((e.clientX - svg.getBoundingClientRect().left - m.l) / slot); if (i < 0 || i >= n) { cross.setAttribute('opacity', 0); return opts.leave(); }
        cross.setAttribute('x1', X(i - n + .5)); cross.setAttribute('x2', X(i - n + .5)); cross.setAttribute('opacity', .6); opts.tip(e, B[i], e20[i], e50[i]);
      });
      svg.addEventListener('pointerleave', () => { cross.setAttribute('opacity', 0); opts.leave(); });
    }
    box.replaceChildren(svg); move();
    if (!played && !calm.matches) { // open the forecast from left to right the first time it is seen
      new IntersectionObserver((es, o) => { if (!es.some(e => e.isIntersecting)) return; o.disconnect(); if (played) return; played = true; clip.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 1600, easing: 'cubic-bezier(.3, .7, .2, 1)' }); }, { threshold: .4 }).observe(svg);
      clip.style.transformOrigin = X(0) + 'px 0';
    }
  }

  function move() { // place the current price inside the forecast
    if (!geo || !g) return; const px = live ?? g.px, h = Math.max(0, Math.min(3, (Date.now() - g.ft) / HOUR)), x = geo.X(h), y = geo.Y(Math.max(geo.lo, Math.min(geo.hi, px)));
    marker.trail.setAttribute('d', `M${geo.X(0)} ${geo.Y(g.px)}L${x} ${y}`);
    for (const k of [marker.dot, marker.pulse]) { k.setAttribute('cx', x); k.setAttribute('cy', y); }
    for (const a of box.querySelectorAll('.f-axis')) a.setAttribute('opacity', Math.abs(a.getAttribute('y') - 4 - y) < 15 ? 0 : 1); // the price tag covers its neighbours
    marker.tag.setAttribute('transform', `translate(0 ${y})`); marker.tag.lastChild.textContent = money(px);
  }

  let timer; new ResizeObserver(() => { clearTimeout(timer); timer = setTimeout(() => { if (Math.abs(box.clientWidth - 2 * parseFloat(getComputedStyle(box).paddingLeft) - W) > 1) draw(); }, 120); }).observe(box);
  return { set(next) { g = next; draw(); }, price(px) { live = px; move(); }, redraw: draw };
}

// Time until the program makes its next forecast, at the next full hour
export const untilNext = () => { const s = Math.ceil((HOUR - Date.now() % HOUR) / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
