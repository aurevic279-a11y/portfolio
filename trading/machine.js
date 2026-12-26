// "How a forecast is made": what the bot reads, how it judges it, and what comes out. Every number is live.
import { el, sv, loop, sharp, calm, whileVisible } from '../home/util.js';

const n = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const sign = v => (v > 0 ? '+' : v < 0 ? '−' : '') + n(Math.abs(v));
const word = v => (v > 3 ? 'up' : v < -3 ? 'down' : '');
const STEP = 850;

export function machine(box) {
  const canvas = el('canvas', { 'aria-hidden': 'true' }), read = el('div', { class: 'm-col' }), judge = el('div', { class: 'm-col m-mid' }), out = el('div', { class: 'm-col m-mid' });
  box.replaceChildren(canvas, read, judge, out);
  let links = [], c, W = 0, H = 0, colors;

  const card = (title, ...body) => el('div', { class: 'm-card' }, el('h4', {}, title), ...body);
  const facts = list => el('dl', {}, list.filter(Boolean).map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
  function gauge(title, share, text) { // half circle with a needle, share from -1 to 1
    const needle = sv('line', { x1: 60, y1: 58, x2: 60, y2: 16, stroke: 'var(--ink)', 'stroke-width': 3, 'stroke-linecap': 'round', class: 'needle' });
    needle.style.setProperty('--turn', Math.max(-1, Math.min(1, share)) * 78 + 'deg');
    return card(title, sv('svg', { viewBox: '0 0 120 66', class: 'gauge', 'aria-hidden': 'true' },
      sv('path', { d: 'M10 58A50 50 0 0 1 42 11', fill: 'none', stroke: 'var(--neg)', 'stroke-width': 8, 'stroke-linecap': 'round' }), sv('path', { d: 'M51 9A50 50 0 0 1 69 9', fill: 'none', stroke: 'var(--muted)', 'stroke-width': 8, opacity: .5 }),
      sv('path', { d: 'M78 11A50 50 0 0 1 110 58', fill: 'none', stroke: 'var(--pos)', 'stroke-width': 8, 'stroke-linecap': 'round' }), needle, sv('circle', { cx: 60, cy: 58, r: 5, fill: 'var(--ink)' })), el('p', { class: 'm-say' }, text));
  }

  function show(g) {
    const m = g.macro, r = g.range[24], tf = g.call.byTf, back = g.factors.filter(f => f.k === 'macro' || f.k === 'crowd').reduce((s, f) => s + f.v, 0), side = g.call.side;
    const usd = m.eur && m.eur20 ? (m.eur < m.eur20 ? 'rising' : 'falling') : null;
    const charts = card('Four charts at once', el('div', { class: 'm-tf' }, [['5', '5 min'], ['60', '1 hour'], ['240', '4 hours'], ['1440', '1 day']].map(([k, name]) => el('span', { class: word(tf[k] ?? 0) }, el('b', {}, sign(Math.round(tf[k] ?? 0))), name))), el('p', {}, 'Trend, highs and lows, averages, chart patterns, trend lines, RSI and MACD.'));
    const levels = card('Price levels', facts([g.res[0] && ['Next resistance', '$' + n(g.res[0].p)], g.sup[0] && ['Next support', '$' + n(g.sup[0].p)]]));
    const moves = card('Usual movement', el('p', {}, 'How far gold normally moves at this time of the week, and how lively it is right now.'));
    const rates = card('Interest rates and inflation', facts([m.rate != null && ['US central bank rate', n(m.rate, 2) + '%'], m.real != null && ['Real yield', n(m.real, 2) + '%'], m.cpi != null && ['US inflation', n(m.cpi * 100, 1) + '%']]));
    const mood = card('Dollar, news and mood', facts([usd && ['US dollar', usd], m.news != null && ['Gold news', m.news > .1 ? 'positive' : m.news < -.1 ? 'negative' : 'neutral'], g.crowd.long != null && ['Traders betting on a rise', n(g.crowd.long * 100) + '%']]));
    const tech = gauge('Technical analysis', g.call.total / 60, g.call.total > 3 ? 'points up' : g.call.total < -3 ? 'points down' : 'undecided');
    const fund = gauge('Fundamental analysis', back / 25, back > 1.5 ? 'good for gold' : back < -1.5 ? 'bad for gold' : 'neutral');
    const agree = Math.abs(back) <= 1.5 ? 'The fundamentals stay neutral.' : Math.sign(back) === side ? 'The fundamentals agree.' : 'The fundamentals disagree, so be careful.';
    const result = el('div', { class: 'm-card m-out' }, el('h4', {}, 'Forecast for the next 24 hours'), el('p', { class: 'm-range' }, `$${n(r[0])} to $${n(r[4])}`),
      el('p', { class: 'm-dir ' + (side > 0 ? 'up' : 'down') }, `${side > 0 ? 'More likely up' : 'More likely down'}${g.call.weak ? ', weak signal' : ''}`), el('p', {}, agree), el('p', { class: 'm-next' }, 'Checked again every hour'));
    read.replaceChildren(charts, levels, moves, rates, mood); judge.replaceChildren(tech, fund); out.replaceChildren(result);
    links = [[charts, tech, g.call.total], [levels, tech, 0], [moves, result, 0], [rates, fund, back], [mood, fund, back], [tech, result, g.call.total], [fund, result, back]];
    size(); if (calm.matches || !running) light(99);
  }

  const size = () => { W = box.clientWidth; H = box.clientHeight; c = sharp(canvas, W, H); const s = getComputedStyle(box), v = k => s.getPropertyValue(k).trim(); colors = { up: v('--pos'), down: v('--neg'), flat: v('--accent'), line: v('--line') }; paths(); };
  let curves = [];
  function paths() {
    const o = box.getBoundingClientRect();
    curves = links.map(([a, b, v]) => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), x1 = p.right - o.left, y1 = p.top + p.height / 2 - o.top, x2 = q.left - o.left, y2 = q.top + q.height / 2 - o.top; return { a, b, x1, y1, x2, y2, mid: (x1 + x2) / 2, color: v > 0 ? colors.up : v < 0 ? colors.down : colors.flat }; });
  }
  const at = (k, t) => { const u = 1 - t; return [u ** 3 * k.x1 + 3 * u * u * t * k.mid + 3 * u * t * t * k.mid + t ** 3 * k.x2, u ** 3 * k.y1 + 3 * u * u * t * k.y1 + 3 * u * t * t * k.y2 + t ** 3 * k.y2]; };
  // light the cards one after another: five sources, two judgements, one forecast
  const order = () => [...read.children, ...judge.children, ...out.children];
  function light(step) { order().forEach((k, i) => k.classList.toggle('on', i <= step)); }

  let time = 0, step = -1, running = false;
  function frame(dt) {
    time += dt; const s = Math.floor(time / STEP), total = 8 + 6; // then rest for a while with everything lit
    if (s !== step) { step = s; if (s >= total) { time = 0; step = -1; light(-1); } else light(s); }
    if (!c) return; c.clearRect(0, 0, W, H); if (box.clientWidth < 760) return;
    for (const [i, k] of curves.entries()) {
      const lit = k.a.classList.contains('on');
      c.globalAlpha = lit ? .55 : .25; c.strokeStyle = lit ? k.color : colors.line; c.lineWidth = 1.5; c.beginPath(); c.moveTo(k.x1, k.y1); c.bezierCurveTo(k.mid, k.y1, k.mid, k.y2, k.x2, k.y2); c.stroke();
      if (!lit) continue; c.fillStyle = k.color; c.globalAlpha = 1;
      for (let j = 0; j < 4; j++) { const [x, y] = at(k, (time / 1700 + j / 4 + i * .13) % 1); c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
  }
  new ResizeObserver(() => { if (links.length) size(); }).observe(box);
  if (!calm.matches) { running = true; whileVisible(box, () => loop(frame)); }
  return { show };
}
