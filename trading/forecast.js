// Live gold chart with everything the program sees: price levels, trend lines, chart pattern, averages, momentum
// and the forecast. The slider moves "now" back in time and shows what was predicted then, on top of what happened.
import { el, sv, t, calm, whileVisible } from '../home/util.js';

const HOUR = 36e5, FIGURES = {
  double_top: ['Doppeltop', 'Double top', 'Der Preis ist zweimal am selben Hoch gescheitert.', 'The price failed twice at the same high.'],
  double_bottom: ['Doppelboden', 'Double bottom', 'Der Preis hat zweimal am selben Tief gedreht.', 'The price turned twice at the same low.'],
  head_shoulders: ['Kopf-Schulter', 'Head and shoulders', 'Ein hohes Hoch zwischen zwei niedrigeren: Der Anstieg verliert Kraft.', 'A high peak between two lower ones: the rise is losing strength.'],
  inverse_head_shoulders: ['Umgekehrte Kopf-Schulter', 'Inverse head and shoulders', 'Ein tiefes Tief zwischen zwei höheren: Der Fall verliert Kraft.', 'A deep low between two higher ones: the fall is losing strength.'],
  triangle: ['Dreieck', 'Triangle', 'Die Bewegungen werden immer kleiner, ein Ausbruch steht bevor.', 'The swings get smaller and smaller, a breakout is coming.'],
  wedge: ['Keil', 'Wedge', 'Hochs und Tiefs laufen aufeinander zu.', 'Highs and lows run towards each other.'],
  flag: ['Flagge', 'Flag', 'Nach einer starken Bewegung ruht sich der Preis kurz aus.', 'After a strong move the price takes a short rest.'],
};
const fmt = (v, d = 0) => v.toLocaleString(t('de-DE', 'en-US'), { minimumFractionDigits: d, maximumFractionDigits: d });
const usd = v => t(fmt(v) + ' $', '$' + fmt(v));
const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + fmt(Math.abs(Math.round(v)));
const when = ms => new Date(ms).toLocaleString(t('de-DE', 'en-GB'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const list = words => new Intl.ListFormat(t('de', 'en')).format(words);
const LAYERS = ['levels', 'trend', 'pattern', 'ema', 'momentum', 'result'];

function rsiOf(c) { // Wilder's RSI over 14 hours
  let up = 0, down = 0; const out = [null];
  for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1], u = Math.max(0, d), n = Math.max(0, -d); if (i <= 14) { up += u / 14; down += n / 14; } else { up = (up * 13 + u) / 14; down = (down * 13 + n) / 14; } out.push(i < 14 ? null : 100 - 100 / (1 + up / (down || 1e-9))); }
  return out;
}

// What the program saw at one moment, in words. vote: 1 speaks for rising, -1 for falling, 0 undecided
function explain(v) {
  const s = v.sup[0], r = v.res[0], L = v.lines, fig = v.figs[0], name = fig && FIGURES[fig.k], out = {}, slope = L.length ? L.reduce((a, l) => a + l.perH, 0) / L.length : 0;
  const times = z => (z.touches ? t(`, dort hat er ${z.touches}-mal gedreht`, `, it turned there ${z.touches} times`) : '');
  out.levels = { title: t('Preiszonen', 'Price levels'), vote: s && v.px - s.p < s.half * 1.5 ? 1 : r && r.p - v.px < r.half * 1.5 ? -1 : 0, text: [s && t(`Nach unten hält den Preis die Zone bei ${fmt(s.p)}${times(s)}.`, `Below, the zone at ${fmt(s.p)} holds the price${times(s)}.`), r && t(`Nach oben bremst die Zone bei ${fmt(r.p)}.`, `Above, the zone at ${fmt(r.p)} slows it down.`)].filter(Boolean).join(' ') };
  out.trend = { title: t('Trendlinien', 'Trend lines'), vote: slope > .04 ? 1 : slope < -.04 ? -1 : 0, text: L.length ? t(`${L.length === 1 ? 'Eine Linie' : L.length + ' Linien'}, berührt ${list(L.map(l => l.touch + '-mal'))}. `, `${L.length === 1 ? 'One line' : L.length + ' lines'}, touched ${list(L.map(l => String(l.touch)))} times. `) + (slope < -.04 ? t('Sie fallen: Hochs und Tiefs werden niedriger.', 'They fall: highs and lows get lower.') : slope > .04 ? t('Sie steigen: Hochs und Tiefs werden höher.', 'They rise: highs and lows get higher.') : t('Sie verlaufen fast waagerecht.', 'They run almost level.')) : t('Keine Linie mit genug Berührungen.', 'No line with enough touches.') };
  out.pattern = { title: t('Chartmuster', 'Chart pattern'), vote: name ? fig.dir : 0, text: name ? `${t(name[0], name[1])}: ${t(name[2], name[3])} ${fig.dir > 0 ? t('Das spricht für steigende Preise.', 'This speaks for rising prices.') : t('Das spricht für fallende Preise.', 'This speaks for falling prices.')}` : t('Gerade ist kein bekanntes Muster zu sehen.', 'No known pattern in sight.') };
  out.ema = { title: t('Durchschnitte', 'Averages'), vote: v.e20 > v.e50 ? 1 : -1, text: v.e20 > v.e50 ? t('Der Durchschnitt über 20 Stunden liegt über dem von 50 Stunden, zuletzt ging es also eher aufwärts.', 'The 20-hour average is above the 50-hour average, so lately the price has been climbing.') : t('Der Durchschnitt über 20 Stunden liegt unter dem von 50 Stunden, zuletzt ging es also eher abwärts.', 'The 20-hour average is below the 50-hour average, so lately the price has been falling.') };
  const up = v.macd > v.sig, rsi = Math.round(v.rsi); out.momentum = { title: t('Schwung', 'Momentum'), vote: up ? 1 : -1, text: t(`RSI ${rsi}: ${rsi > 70 ? 'überhitzt' : rsi < 30 ? 'stark gefallen' : 'weder überhitzt noch ausverkauft'}. Laut MACD ${up ? 'nimmt der Schwung zu' : 'lässt der Schwung nach'}.`, `RSI ${rsi}: ${rsi > 70 ? 'overheated' : rsi < 30 ? 'oversold' : 'neither overheated nor oversold'}. According to the MACD, momentum is ${up ? 'growing' : 'fading'}.`) };
  const T = v.call.byTf; out.result = { title: t('Prognose', 'Forecast'), vote: v.call.side, text: (T ? t(`Dieselbe Prüfung auf vier Zeitebenen: 5 Min. ${sign(T[5])}, 1 Std. ${sign(T[60])}, 4 Std. ${sign(T[240])}, 1 Tag ${sign(T[1440])}. Die langen zählen mehr. `, `The same check on four time frames: 5 min ${sign(T[5])}, 1 h ${sign(T[60])}, 4 h ${sign(T[240])}, 1 day ${sign(T[1440])}. The long ones count more. `) : '') + t(`Ergebnis: ${v.call.side > 0 ? 'eher steigend' : 'eher fallend'}, Ziel ${fmt(v.call.target)}.`, `Result: rather ${v.call.side > 0 ? 'rising' : 'falling'}, target ${fmt(v.call.target)}.`) };
  return out;
}

// box: chart; ui: { chips, slider, details? } elements to fill; opts: { height(W), past(W), ahead(W), tip(event, bar, ema20, ema50), leave() }
export function forecast(box, ui, opts) {
  let g = null, history = [], live = null, W = 0, at = null, geo = null, marker = null, rsi = [], intro = false, playing = null; // at: time of the forecast on show, null = live
  const off = new Set(), id = 'g' + Math.random().toString(36).slice(2, 7);

  // ---------- controls ----------
  const chips = Object.fromEntries(LAYERS.map(k => { const b = el('button', { type: 'button', class: 'c-' + k, 'aria-pressed': 'true' }); b.addEventListener('click', () => { off.has(k) ? off.delete(k) : off.add(k); b.setAttribute('aria-pressed', !off.has(k)); classes(); }); b.addEventListener('pointerenter', () => { box.dataset.focus = k; }); b.addEventListener('pointerleave', () => { delete box.dataset.focus; }); return [k, b]; }));
  ui.chips.classList.add('ta-chips'); ui.chips.replaceChildren(...Object.values(chips));
  const range = el('input', { type: 'range', step: 'any', class: 'ta-range' }), play = el('button', { type: 'button', class: 'ta-play' }), back = el('button', { type: 'button', class: 'ta-back' }), says = el('p', { class: 'ta-says', role: 'status' });
  ui.slider.classList.add('ta-slider'); ui.slider.replaceChildren(range, el('div', { class: 'ta-line' }, play, says, back));
  const room = w => Math.round(opts.past(w) * .16); // hours of chart that stay visible before the earliest forecast
  const moments = () => { const from = g.ft - (opts.past(W) - room(W)) * HOUR; return history.filter(r => r.t >= from && r.t < g.ft - HOUR); };
  const go = time => { at = time; draw(); };
  const near = hours => { if (hours > -2) return null; const time = g.ft + hours * HOUR, M = moments(); return M.length ? M.reduce((a, r) => (Math.abs(r.t - time) < Math.abs(a.t - time) ? r : a)).t : null; };
  const stop = () => { clearInterval(playing); playing = null; labels(); };
  range.addEventListener('input', () => { stop(); const n = near(+range.value); if (n !== at) go(n); });
  range.addEventListener('change', sync);
  range.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!d) return; e.preventDefault(); stop(); const M = [...moments().map(r => r.t), null], i = M.indexOf(at) + d; if (i >= 0 && i < M.length) go(M[i]); });
  back.addEventListener('click', () => { stop(); go(null); });
  play.addEventListener('click', () => {
    if (playing) return stop(); const M = [...moments().map(r => r.t), null]; let i = 0; go(M[0]);
    playing = setInterval(() => { go(M[++i]); if (i >= M.length - 1) stop(); }, 700); labels();
  });
  function sync() { if (g) range.value = at == null ? 0 : (at - g.ft) / HOUR; }

  // ---------- the moment on show ----------
  const live_ = () => ({ t: g.ft, px: g.px, sup: g.sup, res: g.res, lines: g.lines, figs: g.figs, cone: g.range, call: g.call });
  function moment() {
    const v = at == null ? live_() : history.find(r => r.t === at) || live_(), i = Math.min(g.bars.length, g.bars.findIndex(b => b[0] >= v.t) < 0 ? g.bars.length : g.bars.findIndex(b => b[0] >= v.t));
    return { ...v, i, e20: g.ema20[i - 1], e50: g.ema50[i - 1], macd: g.macd[i - 1], sig: g.sig[i - 1], rsi: at == null ? g.rsi : rsi[i - 1] };
  }
  function classes() { for (const k of LAYERS) for (const n of box.querySelectorAll('.ta-' + k)) n.classList.toggle('hide', off.has(k)); }
  function labels(v = moment(), E = explain(v)) {
    const arrow = n => (n > 0 ? '↗' : n < 0 ? '↘' : '→');
    for (const k of LAYERS) { chips[k].replaceChildren(el('i', { 'aria-hidden': 'true' }), el('span', { class: E[k].vote > 0 ? 'up' : E[k].vote < 0 ? 'down' : '', 'aria-hidden': 'true' }, arrow(E[k].vote)), E[k].title); chips[k].title = E[k].text; }
    if (ui.details) ui.details.replaceChildren(...LAYERS.map(k => el('div', { class: 'c-' + k }, el('h4', {}, el('i', { 'aria-hidden': 'true' }), E[k].title, el('span', { class: E[k].vote > 0 ? 'up' : E[k].vote < 0 ? 'down' : '' }, arrow(E[k].vote))), el('p', {}, E[k].text))));
    const end = g.bars[v.i + 23]; says.className = 'ta-says';
    if (at == null) says.textContent = moments().length ? t('Zieh den Regler zurück und sieh dir frühere Prognosen an.', 'Drag the slider back to see earlier forecasts.') : '';
    else {
      const q = v.cone[24], ok = end && end[4] >= q[0] && end[4] <= q[4];
      says.textContent = t(`Prognose vom ${when(v.t)}: ${fmt(q[0])} bis ${usd(q[4])}. `, `Forecast of ${when(v.t)}: ${usd(q[0])} to ${fmt(q[4])}. `) + (end ? t(`24 Stunden später: ${usd(end[4])}, ${ok ? 'in der Spanne ✓' : 'daneben ✗'}`, `24 hours later: ${usd(end[4])}, ${ok ? 'inside the range ✓' : 'missed ✗'}`) : t('Die 24 Stunden laufen noch.', 'The 24 hours are still running.'));
      if (end) says.classList.add(ok ? 'up' : 'down');
    }
    play.hidden = moments().length < 3; play.textContent = playing ? t('⏸ Anhalten', '⏸ Pause') : t('▶ Abspielen', '▶ Play'); back.hidden = at == null; back.textContent = t('Zurück zu jetzt', 'Back to now'); range.setAttribute('aria-label', t('Zeitpunkt der Prognose', 'Time of the forecast')); range.setAttribute('aria-valuetext', at == null ? t('jetzt', 'now') : when(v.t)); range.disabled = !moments().length;
  }

  // ---------- drawing ----------
  function draw() {
    if (!g) return; const style = getComputedStyle(box); W = box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight); if (W <= 0) return;
    const v = moment(), E = explain(v), H = opts.height(W), PAST = opts.past(W), AHEAD = opts.ahead(W), sub = Math.round(H * .16), m = { l: 4, r: 58, t: 24, b: 24 }, bottom = H - m.b - sub - 12, right = W - m.r, first = g.bars.length - PAST;
    const X = h => m.l + (h + PAST) / (PAST + AHEAD) * (right - m.l), hour = time => (time - g.ft) / HOUR, h0 = hour(v.t), x0 = X(h0), xNow = X(0); // hours count from the live forecast
    const at24 = cone => { const pts = [[0, Array(5).fill(cone.px)], ...[6, 12, 24, 48].filter(k => cone[k]).map(k => [k, cone[k]])]; return pts; };
    const cone = at24({ ...v.cone, px: v.px }), liveCone = g.range[24], shown = g.bars.slice(first), goals = moments().map(r => r.call.target); let lo = Math.min(...shown.map(b => b[3]), liveCone[0], g.call.target, ...goals), hi = Math.max(...shown.map(b => b[2]), liveCone[4], g.call.target, ...goals); // one scale for all moments, so the chart stays still while sliding
    const pad = (hi - lo) * .06; lo -= pad; hi += pad;
    const Y = p => m.t + (hi - p) / (hi - lo) * (bottom - m.t), up = v.call.side > 0, col = up ? 'var(--pos)' : 'var(--neg)', halo = 'paint-order:stroke;stroke:var(--card);stroke-width:4px;stroke-linejoin:round', text = (x, y, s, a = {}) => sv('text', { x, y, ...a }, s);
    const svg = sv('svg', { height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': LAYERS.map(k => E[k].text).join(' ') }), add = (...k) => svg.append(...k), L = Object.fromEntries(LAYERS.map(k => [k, sv('g', { class: `ta ta-${k}${off.has(k) ? ' hide' : ''}` })]));
    add(sv('defs', {}, sv('clipPath', { id: id + 'c' }, sv('rect', { x: m.l, y: m.t, width: right - m.l, height: bottom - m.t })), sv('clipPath', { id: id + 'f' }, sv('rect', { x: x0, y: m.t, width: Math.max(0, right - x0), height: bottom - m.t })), sv('marker', { id: id + 'a', viewBox: '0 0 10 10', refX: 7, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, sv('path', { d: 'M0 0L10 5L0 10Z', fill: col }))));
    for (const k of ['levels', 'trend', 'pattern', 'ema']) L[k].setAttribute('clip-path', `url(#${id}c)`);

    // grid, prices and days
    const r5 = (hi - lo) / 5, p10 = 10 ** Math.floor(Math.log10(r5)), inc = [1, 2, 5, 10].find(k => k * p10 >= r5) * p10;
    for (let p = Math.ceil(lo / inc) * inc; p < hi; p += inc) add(sv('line', { x1: m.l, x2: right, y1: Y(p), y2: Y(p), stroke: 'var(--grid, var(--line))', opacity: .7 }), text(right + 8, Y(p) + 4, fmt(p), { class: 'f-axis' }));
    let last = -99; for (let h = -PAST; h <= AHEAD; h++) { const d = new Date(g.ft + h * HOUR); if (d.getHours() === 0 && X(h) - last > 58 && X(h) < right - 14) { last = X(h); add(sv('line', { x1: X(h), x2: X(h), y1: m.t, y2: bottom, stroke: 'var(--grid, var(--line))', opacity: .5 }), text(X(h), H - 6, d.toLocaleDateString(t('de-DE', 'en-GB'), { day: 'numeric', month: 'short' }), { 'text-anchor': 'middle' })); } }

    // price levels run on into the future
    const taken = [], names = sv('g', { class: `ta ta-levels${off.has('levels') ? ' hide' : ''}` });
    for (const [z, res] of [...v.sup.slice(0, 2).map(z => [z, 0]), ...v.res.slice(0, 2).map(z => [z, 1])]) {
      const a = Math.max(m.t, Y(z.p + z.half)), b = Math.min(bottom, Y(z.p - z.half)); if (b <= a) continue;
      L.levels.append(sv('rect', { x: m.l, width: right - m.l, y: a, height: Math.max(3, b - a), fill: 'var(--ta-level)', opacity: .15 }), sv('line', { x1: m.l, x2: right, y1: Y(z.p), y2: Y(z.p), stroke: 'var(--ta-level)', 'stroke-width': 1, opacity: .6 }));
      if (taken.every(y => Math.abs(y - Y(z.p)) > 15)) { taken.push(Y(z.p)); names.append(text(m.l + 5, Y(z.p) + 4, (W < 420 ? '' : (res ? t('Widerstand', 'Resistance') : t('Unterstützung', 'Support')) + ' ') + fmt(z.p), { style: halo })); }
    }
    // the range and the expected path
    const reach = Math.min(AHEAD - h0, 48), hull = cone.filter(q => q[0] <= reach); const next = cone.find(q => q[0] > reach), prev = hull.at(-1); if (next) { const k = (reach - prev[0]) / (next[0] - prev[0]); hull.push([reach, prev[1].map((p, i) => p + (next[1][i] - p) * k)]); }
    const poly = (a, b) => 'M' + hull.map(q => `${X(h0 + q[0])} ${Y(q[1][b])}`).join('L') + 'L' + [...hull].reverse().map(q => `${X(h0 + q[0])} ${Y(q[1][a])}`).join('L') + 'Z', edge = k => 'M' + hull.map(q => `${X(h0 + q[0])} ${Y(q[1][k])}`).join('L');
    const area = sv('g', { 'clip-path': `url(#${id}f)` }, sv('path', { d: poly(0, 4), fill: 'var(--accent)', opacity: .14 }), sv('path', { d: poly(1, 3), fill: 'var(--accent)', opacity: .16 }), ...[0, 4].map(k => sv('path', { d: edge(k), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 1.2, opacity: .7 })));

    // candles
    const slot = X(1) - X(0), every = slot >= 4 ? 1 : slot >= 2 ? 2 : 4, bw = Math.max(1.4, Math.min(8, slot * every - 1.4)), candles = sv('g', { class: 'ta-candles' });
    for (let i = first; i < g.bars.length; i += every) { const c = g.bars.slice(i, i + every), o = c[0][1], h = Math.max(...c.map(b => b[2])), l = Math.min(...c.map(b => b[3])), e = c.at(-1)[4], x = X(i - g.bars.length + c.length / 2), k = `var(--${e >= o ? 'pos' : 'neg'})`; candles.append(sv('line', { x1: x, x2: x, y1: Y(h), y2: Y(l), stroke: k }), sv('rect', { x: x - bw / 2, width: bw, y: Y(Math.max(o, e)), height: Math.max(1, Math.abs(Y(o) - Y(e))), fill: k })); }

    // trend lines: solid up to the moment of the forecast, dashed beyond it
    for (const l of v.lines) {
      const price = h => l.now + l.perH * (h - h0), from = Math.max(-PAST, hour(l.t1)), seg = (a, b, more) => sv('line', { x1: X(a), y1: Y(price(a)), x2: X(b), y2: Y(price(b)), stroke: 'var(--ta-line)', 'stroke-width': 2, ...more });
      L.trend.append(seg(from, h0, { pathLength: 1, class: 'draw' }), seg(h0, AHEAD, { 'stroke-dasharray': '6 5', opacity: .75 }));
      for (const [time, p] of l.pts) if (hour(time) > -PAST) L.trend.append(sv('circle', { cx: X(hour(time) + .5), cy: Y(p), r: 5.5, fill: 'none', stroke: 'var(--ta-line)', 'stroke-width': 2, class: 'pop' }));
    }
    // chart pattern
    const f = v.figs[0], n = f && FIGURES[f.k]; if (n && f.pts.some(p => hour(p[0]) > -PAST)) {
      const P = [...f.pts].sort((a, b) => a[0] - b[0]), xy = P.map(([time, p]) => [X(Math.max(-PAST, hour(time) + .5)), Y(p)]), two = f.k === 'double_bottom' || f.k === 'double_top', draws = [];
      if (f.edges) for (const [t1, p1, t2, p2] of f.edges) draws.push([[X(hour(t1)), Y(p1)], [X(hour(t2)), Y(p2)]]);
      else if (two) { const neck = Y(P[1][1]), wide = Math.max(12, (xy[2][0] - xy[0][0]) * .45); draws.push([[xy[0][0] - wide, neck], ...xy, [Math.min(x0, xy[2][0] + wide), neck]]); L.pattern.append(sv('line', { x1: xy[0][0] - wide, x2: right, y1: neck, y2: neck, stroke: 'var(--ta-figure)', 'stroke-width': 1.5, 'stroke-dasharray': '5 5', opacity: .8 })); }
      else draws.push(xy);
      for (const d of draws) L.pattern.append(sv('path', { d: 'M' + d.map(p => p.join(' ')).join('L'), fill: 'none', stroke: 'var(--ta-figure)', 'stroke-width': 2.6, 'stroke-linejoin': 'round', pathLength: 1, class: 'draw' }));
      const ys = xy.map(p => p[1]), mid = Math.max(m.l + 56, Math.min(right - 56, (Math.min(...xy.map(p => p[0])) + Math.max(...xy.map(p => p[0]))) / 2)); L.pattern.append(text(mid, f.dir > 0 ? Math.min(bottom - 5, Math.max(...ys) + 20) : Math.max(m.t + 12, Math.min(...ys) - 10), t(n[0], n[1]), { 'text-anchor': 'middle', class: 'strong', style: `fill:var(--ta-figure);${halo}` }));
    }
    // averages up to the moment of the forecast
    for (const [e, k] of [[g.ema20, 'e20'], [g.ema50, 'e50']]) L.ema.append(sv('path', { d: e.slice(first, v.i).map((p, i) => (i ? 'L' : 'M') + X(i + .5 - PAST).toFixed(1) + ' ' + Y(p).toFixed(1)).join(''), fill: 'none', stroke: `var(--${k})`, 'stroke-width': 1.9, 'stroke-linejoin': 'round', pathLength: 1, class: 'draw' }));
    // momentum
    const s0 = bottom + 12, sy = p => s0 + (100 - p) / 100 * sub; add(sv('rect', { x: m.l, y: s0, width: right - m.l, height: sub, fill: 'var(--muted)', opacity: .07, rx: 4 }));
    L.momentum.append(sv('rect', { x: m.l, y: sy(70), width: right - m.l, height: sy(30) - sy(70), fill: 'var(--ta-rsi)', opacity: .11 }), sv('path', { d: rsi.slice(first, v.i).map((p, i, a) => (p == null ? '' : (a[i - 1] == null ? 'M' : 'L') + X(i + .5 - PAST).toFixed(1) + ' ' + sy(p).toFixed(1))).join(''), fill: 'none', stroke: 'var(--ta-rsi)', 'stroke-width': 1.8, pathLength: 1, class: 'draw' }), text(right + 8, sy(v.rsi) + 4, 'RSI ' + Math.round(v.rsi), { style: 'fill:var(--ta-rsi)', class: 'strong small' }));

    // path to the target
    const P = v.call.main.map(([h, p]) => [X(h0 + h), Y(p)]); let d = `M${P[0].join(' ')}`;
    for (let i = 1; i < P.length; i++) { const [x1, y1] = P[i - 1], [x2, y2] = P[i], mx = (x1 + x2) / 2, tail = i === P.length - 1; d += `C${mx} ${y1} ${tail ? x2 - (x2 - x1) * .3 : mx} ${tail ? y2 - (y2 - y1) * .5 : y2} ${x2} ${y2}`; }
    const [tx, ty] = P.at(-1); L.result.append(area, sv('path', { d, fill: 'none', stroke: 'var(--card)', 'stroke-width': 7, opacity: .7, 'stroke-linecap': 'round' }), sv('path', { d, class: 'f-path', fill: 'none', stroke: col, 'stroke-width': 2.8, 'stroke-dasharray': '7 7', 'marker-end': `url(#${id}a)` }));
    if (!calm.matches && at == null) { const run = sv('circle', { r: 4.5, fill: col }); run.append(sv('animateMotion', { path: d, dur: '3.6s', repeatCount: 'indefinite', keyPoints: '0;1;1', keyTimes: '0;.8;1', calcMode: 'spline', keySplines: '.4 0 .3 1;0 0 1 1' })); L.result.append(run); }
    L.result.append(sv('circle', { cx: tx, cy: ty, r: 9, fill: 'none', stroke: col, 'stroke-width': 2, class: 'f-ring' }), text(Math.max(m.l + 46, Math.min(tx, right - 40)), ty + (up ? -16 : 26), `${t('Ziel', 'Target')} ${fmt(v.call.target)}`, { 'text-anchor': 'middle', class: 'strong', style: `fill:${col};${halo}` }));
    // where the price really was 24 hours later
    const end = at != null && g.bars[v.i + 23]; if (end) { const ok = end[4] >= v.cone[24][0] && end[4] <= v.cone[24][4], c = `var(--${ok ? 'pos' : 'neg'})`, x = X(h0 + 24), y = Y(end[4]); L.result.append(sv('line', { x1: x, x2: x, y1: Y(v.cone[24][4]), y2: Y(v.cone[24][0]), stroke: c, 'stroke-width': 1.5, 'stroke-dasharray': '3 3' }), sv('circle', { cx: x, cy: y, r: 10, fill: 'var(--card)', stroke: c, 'stroke-width': 2.5 }), text(x, y + 4.5, ok ? '✓' : '✗', { 'text-anchor': 'middle', style: `fill:${c};font-weight:700` })); }

    add(L.levels, candles, L.ema, L.trend, L.pattern, names, L.momentum, L.result);
    // the movable moment
    const label = at == null ? t('jetzt', 'now') : when(v.t), wide = label.length * 6.6 + 34, bx = Math.max(m.l, Math.min(x0 - wide / 2, W - wide)), grip = sv('g', { class: 'ta-grip' }, sv('line', { x1: x0, x2: x0, y1: m.t - 4, y2: s0 + sub, stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '3 4' }), sv('rect', { x: bx, y: 0, width: wide, height: 21, rx: 7, fill: 'var(--ink)' }), text(bx + wide / 2, 15, `‹ ${label} ›`, { 'text-anchor': 'middle', style: 'fill:var(--card);font-weight:600' }), sv('rect', { x: x0 - 14, y: 0, width: 28, height: s0 + sub, fill: 'transparent' })); add(grip);
    // the price of this minute
    const trail = sv('path', { fill: 'none', stroke: 'var(--ink)', 'stroke-width': 2.2 }), pulse = sv('circle', { r: 5, fill: 'var(--ink)', class: 'f-pulse' }), dot = sv('circle', { r: 5, fill: 'var(--ink)', stroke: 'var(--card)', 'stroke-width': 2 }), tag = sv('g', {}, sv('rect', { x: right + 2, y: -10, width: 54, height: 20, rx: 5, fill: 'var(--ink)' }), text(right + 29, 4, '', { 'text-anchor': 'middle', style: 'fill:var(--card);font-weight:600' }));
    add(trail, pulse, dot, tag); marker = { trail, pulse, dot, tag }; geo = { X, Y, lo, hi, PAST, left: m.l, slot, first, every, right };
    if (intro) svg.classList.add('intro');
    const cross = sv('line', { y1: m.t, y2: s0 + sub, stroke: 'var(--muted)', opacity: 0 }); add(cross); geo.cross = cross;
    box.replaceChildren(svg); range.min = -(PAST - room(W)); range.max = 0; range.style.marginLeft = X(-(PAST - room(W))) - 9 + parseFloat(style.paddingLeft) - (ui.slider.dataset.inset || 0) + 'px'; range.style.width = xNow - X(-(PAST - room(W))) + 18 + 'px';
    sync(); labels(v, E); move();
  }
  function move() { // place the current price inside the live forecast
    if (!geo || !g) return; const px = live ?? g.px, h = Math.max(0, Math.min(3, (Date.now() - g.ft) / HOUR)), x = geo.X(h), y = geo.Y(Math.max(geo.lo, Math.min(geo.hi, px)));
    marker.trail.setAttribute('d', `M${geo.X(0)} ${geo.Y(g.px)}L${x} ${y}`); for (const k of [marker.dot, marker.pulse]) { k.setAttribute('cx', x); k.setAttribute('cy', y); }
    for (const a of box.querySelectorAll('.f-axis')) a.setAttribute('opacity', Math.abs(a.getAttribute('y') - 4 - y) < 15 ? 0 : 1); // the price tag covers its neighbours
    marker.tag.setAttribute('transform', `translate(0 ${y})`); marker.tag.lastChild.textContent = fmt(px);
  }

  // ---------- dragging the line in the chart ----------
  const hoursAt = e => (e.clientX - box.firstChild.getBoundingClientRect().left - geo.left) / geo.slot - geo.PAST; let drag = false;
  box.addEventListener('pointerdown', e => { if (!geo || !moments().length || !e.target.closest('svg')) return; if (Math.abs(geo.X(at == null ? 0 : (at - g.ft) / HOUR) - geo.X(hoursAt(e))) > 26) return; drag = true; stop(); box.setPointerCapture(e.pointerId); e.preventDefault(); });
  box.addEventListener('pointermove', e => {
    if (!geo) return; const h = hoursAt(e);
    if (drag) { const n = near(Math.max(-(geo.PAST - room(W)), Math.min(0, h))); if (n !== at) go(n); return; }
    if (!opts.tip) return; const i = Math.floor(h + g.bars.length); if (h < -geo.PAST || i >= g.bars.length || i < geo.first) { geo.cross.setAttribute('opacity', 0); return opts.leave(); }
    const x = geo.X(i + .5 - g.bars.length); geo.cross.setAttribute('x1', x); geo.cross.setAttribute('x2', x); geo.cross.setAttribute('opacity', .6); opts.tip(e, g.bars[i], g.ema20[i], g.ema50[i]);
  });
  for (const k of ['pointerup', 'pointercancel']) box.addEventListener(k, () => { drag = false; });
  box.addEventListener('pointerleave', () => { geo?.cross.setAttribute('opacity', 0); opts.leave?.(); });

  if (!calm.matches) { let done = false; whileVisible(box, () => { if (done || !g) return; done = true; intro = true; draw(); setTimeout(() => { intro = false; box.firstChild?.classList.remove('intro'); }, 3200); }); }
  let wait; new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => { if (Math.abs(box.clientWidth - W) > 60 || !geo) draw(); else { const s = getComputedStyle(box); if (Math.abs(box.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - W) > 1) draw(); } }, 120); }).observe(box);
  return { set(next) { g = next; rsi = rsiOf(g.bars.map(b => b[4])); draw(); }, past(list) { history = list; if (g) draw(); }, price(px) { live = px; move(); } };
}

// Time until the program makes its next forecast, at the next full hour
export const untilNext = () => { const s = Math.ceil((HOUR - Date.now() % HOUR) / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
