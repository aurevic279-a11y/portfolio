// Live gold chart that shows the technical analysis step by step: price levels, trend lines, chart pattern,
// averages, momentum, and at the end the forecast. Everything drawn here was found by the program on the server.
import { el, sv, t, calm, whileVisible } from '../home/util.js';

const HOUR = 36e5, STEP = 4200, FIGURES = {
  double_top: ['Doppeltop', 'Double top', 'Der Preis ist zweimal am selben Hoch gescheitert.', 'The price failed twice at the same high.'],
  double_bottom: ['Doppelboden', 'Double bottom', 'Der Preis hat zweimal am selben Tief gedreht.', 'The price turned twice at the same low.'],
  head_shoulders: ['Kopf-Schulter', 'Head and shoulders', 'Ein hohes Hoch zwischen zwei niedrigeren: Der Anstieg verliert Kraft.', 'A high peak between two lower ones: the rise is losing strength.'],
  inverse_head_shoulders: ['Umgekehrte Kopf-Schulter', 'Inverse head and shoulders', 'Ein tiefes Tief zwischen zwei höheren: Der Fall verliert Kraft.', 'A deep low between two higher ones: the fall is losing strength.'],
  triangle: ['Dreieck', 'Triangle', 'Die Bewegungen werden immer kleiner, ein Ausbruch steht bevor.', 'The swings get smaller and smaller, a breakout is coming.'],
  wedge: ['Keil', 'Wedge', 'Hochs und Tiefs laufen aufeinander zu.', 'Highs and lows run towards each other.'],
  flag: ['Flagge', 'Flag', 'Nach einer starken Bewegung ruht sich der Preis kurz aus.', 'After a strong move the price takes a short rest.'],
};
const fmt = (v, d = 0) => v.toLocaleString(t('de-DE', 'en-US'), { minimumFractionDigits: d, maximumFractionDigits: d });
const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(Math.round(v)));

// What the program found, one step after another. vote: 1 up, -1 down, 0 undecided
function analyse(g) {
  const s = g.sup[0], r = g.res[0], F = k => g.factors.find(f => f.k === k)?.v || 0, vote = (v, min = .8) => (v > min ? 1 : v < -min ? -1 : 0), fig = g.figs?.[0], name = fig && FIGURES[fig.k], L = g.lines || [], out = [];
  out.push({ id: 'levels', title: t('Preiszonen', 'Price levels'), vote: vote(F('levels')), text: [s && t(`Unterstützung bei ${fmt(s.p)}, dort hat der Preis ${s.touches}-mal gedreht.`, `Support at ${fmt(s.p)}, the price turned there ${s.touches} times.`), r && t(`Widerstand bei ${fmt(r.p)}, ${r.touches}-mal getestet.`, `Resistance at ${fmt(r.p)}, tested ${r.touches} times.`)].filter(Boolean).join(' ') });
  out.push({ id: 'trend', title: t('Trendlinien', 'Trend lines'), vote: vote(F('trendlines') + F('swings')), text: L.length ? t(`${L.length === 1 ? 'Eine Linie' : L.length + ' Linien'} gefunden, ${L.length > 1 && L.every(l => l.touch === L[0].touch) ? `jede ${L[0].touch}-mal berührt` : 'berührt ' + L.map(l => l.touch + '-mal').join(' und ')}. `, `${L.length === 1 ? 'One line' : L.length + ' lines'} found, ${L.length > 1 && L.every(l => l.touch === L[0].touch) ? `each touched ${L[0].touch} times` : 'touched ' + L.map(l => l.touch).join(' and ') + ' times'}. `) + (L.every(l => l.perH < 0) ? t('Sie fallen: Hochs und Tiefs werden niedriger.', 'They fall: highs and lows get lower.') : L.every(l => l.perH > 0) ? t('Sie steigen: Hochs und Tiefs werden höher.', 'They rise: highs and lows get higher.') : t('Sie laufen in verschiedene Richtungen.', 'They point in different directions.')) : t('Gerade gibt es keine Linie mit genug Berührungen.', 'Right now no line has enough touches.') });
  out.push({ id: 'pattern', title: t('Chartmuster', 'Chart pattern'), vote: fig ? fig.dir : 0, text: fig && name ? `${t(name[0], name[1])}: ${t(name[2], name[3])} ` + (fig.conf ? t(`Die Schwelle bei ${fmt(fig.neck)} ist durchbrochen, das spricht für ${fmt(fig.tgt)}.`, `The threshold at ${fmt(fig.neck)} is broken, which speaks for ${fmt(fig.tgt)}.`) : t(`Bestätigt wäre es erst bei ${fmt(fig.neck)}.`, `It only counts once the price passes ${fmt(fig.neck)}.`)) : t('Gerade ist kein bekanntes Muster zu sehen.', 'No known pattern is visible right now.') });
  const a = g.ema20.at(-1), b = g.ema50.at(-1); out.push({ id: 'ema', title: t('Durchschnitte', 'Averages'), vote: a > b ? 1 : -1, text: a > b ? t('Der Durchschnitt über 20 Stunden liegt über dem von 50 Stunden: Zuletzt ging es eher aufwärts.', 'The 20-hour average is above the 50-hour average: lately the price has been climbing.') : t('Der Durchschnitt über 20 Stunden liegt unter dem von 50 Stunden: Zuletzt ging es eher abwärts.', 'The 20-hour average is below the 50-hour average: lately the price has been falling.') });
  const up = g.macd.at(-1) > g.sig.at(-1); out.push({ id: 'momentum', title: t('Schwung', 'Momentum'), vote: up ? 1 : -1, text: t(`RSI ${g.rsi}: ${g.rsi > 70 ? 'überhitzt' : g.rsi < 30 ? 'stark gefallen' : 'weder überhitzt noch ausverkauft'}. Der MACD liegt ${up ? 'über' : 'unter'} seiner Signallinie, der Schwung ${up ? 'nimmt zu' : 'lässt nach'}.`, `RSI ${g.rsi}: ${g.rsi > 70 ? 'overheated' : g.rsi < 30 ? 'oversold' : 'neither overheated nor oversold'}. The MACD is ${up ? 'above' : 'below'} its signal line, momentum is ${up ? 'growing' : 'fading'}.`) });
  const T = g.call.byTf, c = g.call; out.push({ id: 'result', title: t('Prognose', 'Forecast'), vote: c.side, text: t(`Dieselbe Prüfung läuft auf vier Zeitebenen: 5 Min. ${sign(T[5])}, 1 Std. ${sign(T[60])}, 4 Std. ${sign(T[240])}, 1 Tag ${sign(T[1440])}. Die langen zählen mehr. Ergebnis: ${c.side > 0 ? 'eher steigend' : 'eher fallend'}, Ziel ${fmt(c.target)}.`, `The same check runs on four time frames: 5 min ${sign(T[5])}, 1 h ${sign(T[60])}, 4 h ${sign(T[240])}, 1 day ${sign(T[1440])}. The long ones count more. Result: rather ${c.side > 0 ? 'rising' : 'falling'}, target ${fmt(c.target)}.`) });
  return out;
}

function rsiLine(c) { // Wilder's RSI over 14 hours
  let up = 0, down = 0; const out = [];
  for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1], u = Math.max(0, d), n = Math.max(0, -d); if (i <= 14) { up += u / 14; down += n / 14; } else { up = (up * 13 + u) / 14; down = (down * 13 + n) / 14; } out.push(i < 14 ? null : 100 - 100 / (1 + up / (down || 1e-9))); }
  return [null, ...out];
}

// opts: { height(W), hours(W), tip(event, bar, ema20, ema50), leave() }; steps: element for the buttons and the explanation
export function forecast(box, steps, opts) {
  let g = null, live = null, W = 0, geo = null, marker = null, layers = {}, S = [], at = 0, timer = 0, hold = false;
  const bar = el('div', { class: 'ta-steps', role: 'group', 'aria-label': 'Analysis' }), say = el('p', { class: 'ta-say', 'aria-live': 'off' }); steps.replaceChildren(bar, say);

  function draw() {
    if (!g) return;
    W = box.clientWidth - 2 * parseFloat(getComputedStyle(box).paddingLeft); if (W <= 0) return;
    const H = opts.height(W), hours = Math.min(g.bars.length, opts.hours(W)), sub = Math.round(H * .17), m = { l: 6, r: 56, t: 16, b: 24 }, bottom = H - m.b - sub - 14, off = g.bars.length - hours, raw = g.bars.slice(off);
    const c = g.call, main = c.main || [[0, g.px], [24, c.target]], end = main.at(-1), AHEAD = end[0] <= 23 ? 24 : 48, cone = [[0, Array(5).fill(g.px)], ...[6, 12, 24, 48].filter(h => h <= AHEAD && g.range[h]).map(h => [h, g.range[h]])];
    // the past and the next day have different time scales, otherwise the forecast would be a sliver
    const x0 = m.l + (W - m.l - m.r) * .68, X = h => (h <= 0 ? x0 + h / hours * (x0 - m.l) : x0 + h / AHEAD * (W - m.r - x0)), hourOf = time => (time - g.ft) / HOUR;
    const all = [...raw.flatMap(b => [b[2], b[3]]), ...cone.flatMap(q => [q[1][0], q[1][4]]), c.target]; let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * .05; lo -= pad; hi += pad;
    const Y = p => m.t + (hi - p) / (hi - lo) * (bottom - m.t), col = c.side > 0 ? 'var(--pos)' : 'var(--neg)', text = (x, y, s, a = {}) => sv('text', { x, y, ...a }, s), halo = 'paint-order:stroke;stroke:var(--card);stroke-width:4px;stroke-linejoin:round';
    const svg = sv('svg', { height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': S.map(s => s.text).join(' ') }), add = (...k) => svg.append(...k);
    layers = Object.fromEntries(S.map(s => [s.id, sv('g', { class: 'ta ta-' + s.id })]));

    // grid and axes
    const r5 = (hi - lo) / 5, p10 = 10 ** Math.floor(Math.log10(r5)), inc = [1, 2, 5, 10].find(k => k * p10 >= r5) * p10;
    for (let v = Math.ceil(lo / inc) * inc; v < hi; v += inc) add(sv('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), stroke: 'var(--grid, var(--line))', opacity: .7 }), text(W - m.r + 8, Y(v) + 4, fmt(v), { class: 'f-axis' }));
    let free = X(AHEAD) + 60; for (const h of [1, .75, .5, .25].map(k => k * AHEAD)) if (free - X(h) >= 58) { free = X(h) - (h === AHEAD ? 28 : 0); add(text(X(h), H - 6, t(`+${h} Std.`, `+${h} h`), { 'text-anchor': h === AHEAD ? 'end' : 'middle' })); }
    let day = '', last = -99; raw.forEach((b, i) => { const d = new Date(b[0]), k = d.toDateString(), x = X(i - hours); if (day && k !== day && x - last > 62 && x < x0 - 40) { last = x; add(text(x, H - 6, d.toLocaleDateString(t('de-DE', 'en-GB'), { day: 'numeric', month: 'short' }))); } day = k; });

    // 1 price levels
    const G = layers, taken = [];
    for (const z of [...g.sup.slice(0, 2).map(z => ({ ...z, k: t('Unterstützung', 'Support') })), ...g.res.slice(0, 2).map(z => ({ ...z, k: t('Widerstand', 'Resistance') }))]) {
      const a = Math.max(m.t, Y(z.p + z.half)), b = Math.min(bottom, Y(z.p - z.half)); if (b <= a) continue;
      G.levels.append(sv('rect', { x: m.l, width: x0 - m.l, y: a, height: Math.max(3, b - a), fill: 'var(--accent)', opacity: .16, class: 'wipe' }));
      if (taken.every(y => Math.abs(y - Y(z.p)) > 16)) { taken.push(Y(z.p)); G.levels.append(text(m.l + 6, Y(z.p) + 4, `${z.k} ${fmt(z.p)}`, { style: halo, class: 'mark' })); }
    }

    // candles, joined to 2, 3, 4 or 6 hours when there is little room
    const every = [1, 2, 3, 4, 6].find(k => (x0 - m.l) / (hours / k) >= 5) || 6, B = []; raw.forEach((b, i) => { const k = Math.floor(i / every); if (!B[k]) B[k] = { i, n: 1, t: b[0], o: b[1], h: b[2], l: b[3], c: b[4] }; else { const q = B[k]; q.n++; q.h = Math.max(q.h, b[2]); q.l = Math.min(q.l, b[3]); q.c = b[4]; } });
    const bw = Math.max(1.5, Math.min(8, (x0 - m.l) / B.length - 1.6)), candles = sv('g', { class: 'ta-candles' });
    for (const q of B) { const x = X(q.i + q.n / 2 - hours), k = `var(--${q.c >= q.o ? 'pos' : 'neg'})`; candles.append(sv('line', { x1: x, x2: x, y1: Y(q.h), y2: Y(q.l), stroke: k }), sv('rect', { x: x - bw / 2, width: bw, y: Y(Math.max(q.o, q.c)), height: Math.max(1, Math.abs(Y(q.o) - Y(q.c))), fill: k })); }

    // 2 trend lines with their touches
    const inside = sv('clipPath', { id: 'tacut' + box.id }, sv('rect', { x: m.l, y: m.t, width: x0 - m.l, height: bottom - m.t })); add(sv('defs', {}, inside)); G.trend.setAttribute('clip-path', `url(#tacut${box.id})`);
    for (const l of g.lines || []) {
      const from = Math.max(hourOf(l.t1), -hours), price = h => l.now + l.perH * h;
      G.trend.append(sv('line', { x1: X(from), y1: Y(price(from)), x2: x0, y2: Y(price(0)), stroke: 'var(--ta-line)', 'stroke-width': 2.4, pathLength: 1, class: 'draw' }));
      l.pts.forEach(([time, p], i) => { const h = hourOf(time) + .5; if (h > -hours) G.trend.append(sv('circle', { cx: X(h), cy: Y(p), r: 6, fill: 'none', stroke: 'var(--ta-line)', 'stroke-width': 2.4, class: 'pop', style: `--k:${i}` })); });
    }
    // 3 chart pattern
    const f = g.figs?.[0]; if (f && f.pts.some(p => hourOf(p[0]) > -hours)) {
      const P = [...f.pts].sort((a, b) => a[0] - b[0]).map(([time, p]) => [X(Math.max(-hours, hourOf(time) + .5)), Y(p)]), two = f.k === 'double_bottom' || f.k === 'double_top', dir = f.dir, first = P[0], lastP = P.at(-1), wide = Math.max(14, (lastP[0] - first[0]) * .5);
      const path = two ? [[first[0] - wide, Y(f.neck)], ...P, [Math.min(x0, lastP[0] + wide), Y(f.neck)]] : P;
      G.pattern.append(sv('path', { d: 'M' + path.map(p => p.join(' ')).join('L'), fill: 'none', stroke: 'var(--ta-figure)', 'stroke-width': 3, 'stroke-linejoin': 'round', pathLength: 1, class: 'draw' }));
      if (f.neck) G.pattern.append(sv('line', { x1: path[0][0], x2: x0, y1: Y(f.neck), y2: Y(f.neck), stroke: 'var(--ta-figure)', 'stroke-width': 1.6, 'stroke-dasharray': '5 5', class: 'mark' }));
      const n = FIGURES[f.k], low = dir > 0, tx = Math.max(m.l + 60, Math.min(x0 - 60, (first[0] + lastP[0]) / 2)), ty = low ? Math.min(bottom - 4, Math.max(...P.map(p => p[1])) + 22) : Math.max(m.t + 10, Math.min(...P.map(p => p[1])) - 12);
      if (n) G.pattern.append(text(tx, ty, t(n[0], n[1]), { 'text-anchor': 'middle', class: 'mark strong', style: `fill:var(--ta-figure);${halo}` }));
    }
    // 4 averages and their crossings
    for (const [e, k] of [[g.ema20, 'e20'], [g.ema50, 'e50']]) G.ema.append(sv('path', { d: e.slice(off).map((v, i) => (i ? 'L' : 'M') + X(i + .5 - hours).toFixed(1) + ' ' + Y(Math.max(lo, Math.min(hi, v))).toFixed(1)).join(''), fill: 'none', stroke: `var(--${k})`, 'stroke-width': 2.4, 'stroke-linejoin': 'round', pathLength: 1, class: 'draw' }));
    for (let i = off + 1; i < g.bars.length; i++) { const a = g.ema20[i - 1] - g.ema50[i - 1], b = g.ema20[i] - g.ema50[i]; if (Math.sign(a) !== Math.sign(b)) G.ema.append(sv('circle', { cx: X(i + .5 - g.bars.length), cy: Y(g.ema20[i]), r: 5.5, fill: 'var(--card)', stroke: b > 0 ? 'var(--pos)' : 'var(--neg)', 'stroke-width': 2.6, class: 'pop' })); }
    // 5 momentum: RSI in its own strip
    const s0 = bottom + 14, sy = v => s0 + (100 - v) / 100 * sub, rsi = rsiLine(g.bars.map(b => b[4])).slice(off);
    add(sv('rect', { x: m.l, y: s0, width: x0 - m.l, height: sub, fill: 'var(--muted)', opacity: .07, rx: 4 }));
    G.momentum.append(sv('rect', { x: m.l, y: sy(70), width: x0 - m.l, height: sy(30) - sy(70), fill: 'var(--ta-rsi)', opacity: .12 }), sv('path', { d: rsi.map((v, i) => (v == null ? '' : `${rsi[i - 1] == null ? 'M' : 'L'}${X(i + .5 - hours).toFixed(1)} ${sy(v).toFixed(1)}`)).join(''), fill: 'none', stroke: 'var(--ta-rsi)', 'stroke-width': 2, pathLength: 1, class: 'draw' }));
    add(text(m.l + 6, s0 + 13, 'RSI', { style: halo })); G.momentum.append(text(x0 + 8, sy(g.rsi) + 4, 'RSI ' + g.rsi, { class: 'mark strong', style: 'fill:var(--ta-rsi)' }));

    // 6 forecast
    const poly = (a, b) => 'M' + cone.map(q => `${X(q[0])} ${Y(q[1][b])}`).join('L') + 'L' + [...cone].reverse().map(q => `${X(q[0])} ${Y(q[1][a])}`).join('L') + 'Z', P = main.map(([h, p]) => [X(h), Y(p)]); let d = `M${P[0].join(' ')}`;
    for (let i = 1; i < P.length; i++) { const [x1, y1] = P[i - 1], [x2, y2] = P[i], mx = (x1 + x2) / 2, tail = i === P.length - 1; d += `C${mx} ${y1} ${tail ? x2 - (x2 - x1) * .3 : mx} ${tail ? y2 - (y2 - y1) * .5 : y2} ${x2} ${y2}`; }
    const aid = 'taarrow' + box.id, tx = X(end[0]), ty = Y(end[1]); add(sv('defs', {}, sv('marker', { id: aid, viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, sv('path', { d: 'M0 0L10 5L0 10Z', fill: col }))));
    G.result.append(sv('path', { d: poly(0, 4), fill: 'var(--accent)', opacity: .13 }), sv('path', { d: poly(1, 3), fill: 'var(--accent)', opacity: .16 }), sv('path', { d, fill: 'none', stroke: col, 'stroke-width': 9, opacity: .14, 'stroke-linecap': 'round' }), sv('path', { d, class: 'f-path', fill: 'none', stroke: col, 'stroke-width': 2.8, 'stroke-dasharray': '7 7', 'marker-end': `url(#${aid})` }));
    if (!calm.matches) { const run = sv('circle', { r: 4.5, fill: col }); run.append(sv('animateMotion', { path: d, dur: '3.6s', repeatCount: 'indefinite', keyPoints: '0;1;1', keyTimes: '0;.8;1', calcMode: 'spline', keySplines: '.4 0 .3 1;0 0 1 1' })); G.result.append(run); }
    G.result.append(sv('circle', { cx: tx, cy: ty, r: 9, fill: 'none', stroke: col, 'stroke-width': 2, class: 'f-ring' }), text(Math.max(x0 + 44, Math.min(tx, W - m.r - 46)), ty + (c.side > 0 ? -18 : 28), `${t('Ziel', 'Target')} ${fmt(end[1])}`, { 'text-anchor': 'middle', class: 'strong', style: `fill:${col};${halo}` }));

    add(G.levels, candles, G.ema, G.trend, G.pattern, G.momentum, G.result, sv('line', { x1: x0, x2: x0, y1: m.t - 4, y2: s0 + sub, stroke: 'var(--muted)', 'stroke-dasharray': '3 4', opacity: .7 }), text(x0, 11, t('jetzt', 'now'), { 'text-anchor': 'middle' }));
    // the price of this minute
    const trail = sv('path', { fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2.2 }), pulse = sv('circle', { r: 5, fill: 'var(--ink)', class: 'f-pulse' }), dot = sv('circle', { r: 5, fill: 'var(--ink)', stroke: 'var(--card)', 'stroke-width': 2 }), tag = sv('g', {}, sv('rect', { x: W - m.r + 2, y: -10, width: 52, height: 20, rx: 5, fill: 'var(--ink)' }), text(W - m.r + 28, 4, '', { 'text-anchor': 'middle', style: 'fill:var(--card);font-weight:600' }));
    add(trail, pulse, dot, tag); marker = { trail, pulse, dot, tag }; geo = { X, Y, lo, hi };
    if (opts.tip) {
      const cross = sv('line', { y1: m.t, y2: s0 + sub, stroke: 'var(--muted)', opacity: 0 }); add(cross);
      svg.addEventListener('pointermove', e => { const h = (e.clientX - svg.getBoundingClientRect().left - x0) / (x0 - m.l) * hours, q = B.findLast(q => q.i - hours <= h); if (h > 0 || !q) { cross.setAttribute('opacity', 0); return opts.leave(); } const x = X(q.i + q.n / 2 - hours); cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('opacity', .6); opts.tip(e, [q.t, q.o, q.h, q.l, q.c], g.ema20[off + q.i], g.ema50[off + q.i]); });
      svg.addEventListener('pointerleave', () => { cross.setAttribute('opacity', 0); opts.leave(); });
    }
    box.replaceChildren(svg); move(); show(false);
  }

  function show(fresh = true) { // light the current step, keep the earlier ones faintly visible
    S.forEach((s, i) => layers[s.id]?.setAttribute('class', `ta ta-${s.id} ${i < at ? 'done' : i === at ? 'now' + (fresh && !calm.matches ? ' play' : '') : 'off'}`));
    [...bar.children].forEach((b, i) => { b.setAttribute('aria-pressed', i === at); b.classList.toggle('run', i === at && !hold && !calm.matches); });
    say.textContent = S[at]?.text || '';
  }
  function buttons() {
    const arrow = v => (v > 0 ? '↗' : v < 0 ? '↘' : '→');
    bar.replaceChildren(...S.map((s, i) => { const b = el('button', { type: 'button', class: s.vote > 0 ? 'up' : s.vote < 0 ? 'down' : '' }, el('i', { 'aria-hidden': 'true' }, arrow(s.vote)), s.title); b.addEventListener('click', () => { at = i; timer = 0; hold = true; show(); }); return b; }));
  }
  function move() { // place the current price inside the forecast
    if (!geo || !g) return; const px = live ?? g.px, h = Math.max(0, Math.min(3, (Date.now() - g.ft) / HOUR)), x = geo.X(h), y = geo.Y(Math.max(geo.lo, Math.min(geo.hi, px)));
    marker.trail.setAttribute('d', `M${geo.X(0)} ${geo.Y(g.px)}L${x} ${y}`); for (const k of [marker.dot, marker.pulse]) { k.setAttribute('cx', x); k.setAttribute('cy', y); }
    for (const a of box.querySelectorAll('.f-axis')) a.setAttribute('opacity', Math.abs(a.getAttribute('y') - 4 - y) < 15 ? 0 : 1); // the price tag covers its neighbours
    marker.tag.setAttribute('transform', `translate(0 ${y})`); marker.tag.lastChild.textContent = fmt(px);
  }

  if (calm.matches) at = 5;
  else whileVisible(box, () => { const id = setInterval(() => { timer += 200; if (!g || timer < (hold ? 14_000 : at === S.length - 1 ? STEP * 2 : STEP)) return; timer = 0; hold = false; at = (at + 1) % S.length; show(); }, 200); return () => clearInterval(id); });
  let wait; new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => { if (Math.abs(box.clientWidth - 2 * parseFloat(getComputedStyle(box).paddingLeft) - W) > 1) draw(); }, 120); }).observe(box);
  return { set(next) { g = next; S = analyse(g); buttons(); draw(); }, price(px) { live = px; move(); } };
}

// Time until the program makes its next forecast, at the next full hour
export const untilNext = () => { const s = Math.ceil((HOUR - Date.now() % HOUR) / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
