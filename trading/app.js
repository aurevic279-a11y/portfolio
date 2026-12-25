import { describe, GROUPS } from './strategies.js';
import { API } from './api.js';
import { machine } from './machine.js';
import { replay } from './replay.js';
import { forecast, untilNext } from './forecast.js';

const EVERY = { strategies: 60_000, gold: 60_000, price: 5_000, proof: 3_600_000 };

// ---------- helpers ----------
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const fill = (node, attrs, kids) => {
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) node.setAttribute(k, v);
  node.append(...kids.flat().filter(k => k != null && k !== false)); // strings become text nodes, never HTML
  return node;
};
const el = (tag, attrs, ...kids) => fill(document.createElement(tag), attrs, kids);
const sv = (tag, attrs, ...kids) => fill(document.createElementNS(NS, tag), attrs, kids);
const num = (v, d = 0) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const usd = (v, d = 0) => (v < 0 ? '−$' : '$') + num(Math.abs(v), d);
const signed = (v, text) => (v > 0 ? '+' : v < 0 ? '−' : '') + text;
const pct = (v, d = 1) => signed(+(v * 100).toFixed(d), num(Math.abs(v * 100), d) + '%');
const tone = v => (v > 0 ? 'up' : v < 0 ? 'down' : '');
const date = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const stamp = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const ago = t => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  return s < 60 ? s + ' s ago' : s < 3600 ? Math.floor(s / 60) + ' min ago' : s < 86400 ? Math.floor(s / 3600) + ' h ago' : Math.floor(s / 86400) + ' d ago';
};
const ticks = (lo, hi, want) => {
  const raw = (hi - lo) / want, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 5, 10].find(m => m * p >= raw) * p, out = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
  return out;
};

const tip = $('tip');
function showTip(e, rows) {
  tip.replaceChildren(...rows); tip.hidden = false;
  const r = tip.getBoundingClientRect(), gap = 14;
  tip.style.left = Math.max(8, e.clientX + gap + r.width > innerWidth ? e.clientX - r.width - gap : e.clientX + gap) + 'px';
  tip.style.top = Math.max(8, e.clientY - r.height - gap) + 'px';
}
const hideTip = () => { tip.hidden = true; };

// ---------- data ----------
const data = {}, fromServer = {};
let failed = false;

async function load(part) {
  try {
    const r = await fetch(API + part);
    if (!r.ok) throw new Error(part + ' ' + r.status);
    data[part] = await r.json(); fromServer[part] = true; failed = false;
    render(part);
  } catch (e) { failed = true; console.warn(e); }
  status();
}

function status() {
  const box = $('live'), text = box.lastElementChild, at = Math.max(...['strategies', 'gold', 'price'].map(p => data[p]?.at || 0));
  const fresh = fromServer.strategies && !failed && Date.now() - at < 5 * 60_000;
  box.className = 'live ' + (fresh ? 'on' : at ? 'off' : '');
  text.textContent = fresh ? 'Live, ' + ago(at) : at ? 'Offline, data from ' + stamp(at) : 'Connecting…';
}

function render(part) {
  if (part === 'strategies') { tiles(); ranking(); cards(); trades(); }
  if (part === 'gold') gold();
  if (part === 'price') price();
  if (part === 'proof') proof();
}

// ---------- overview ----------
function tiles() {
  const s = data.strategies, L = s.list, win = L.filter(a => a.ret > 0).length;
  $('h-count').textContent = L.length;
  const tile = (label, value, note) => el('div', { class: 'tile' }, el('span', { class: 'label' }, label), el('strong', {}, value), el('small', {}, note));
  $('tiles').replaceChildren(
    tile('Strategies running', num(L.length), 'each with its own account'),
    tile('Best strategy', pct(Math.max(...L.map(a => a.ret))), `${win} strategies are in profit`),
    tile('Simulated trades', num(L.reduce((n, a) => n + a.n, 0)), `${num(L.reduce((n, a) => n + a.open, 0))} positions open now`),
    tile('Running for', num(Math.floor((s.at - s.started) / 864e5)) + ' days', 'since ' + date(s.started)),
  );
  $('rank-sub').textContent = `Each account started with ${usd(s.start)} of play money. One bar is one strategy.`;
  $('off-note').textContent = s.off ? `${s.off} more strategies were tested earlier. They ran into heavy losses and were switched off.` : '';
}

function ranking() {
  const box = $('rank'), W = box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft) * 2, H = 270, m = { l: 48, r: 6, t: 8, b: 8 };
  const L = [...data.strategies.list].sort((a, b) => b.ret - a.ret);
  const hi = Math.max(0.2, L[0].ret) * 1.06, lo = Math.min(-0.2, L.at(-1).ret) * 1.06;
  const Y = v => m.t + (hi - v) / (hi - lo) * (H - m.t - m.b), slot = (W - m.l - m.r) / L.length, w = Math.max(1.5, slot - 2);
  const svg = sv('svg', { height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Returns of ${L.length} strategies from ${pct(L[0].ret)} to ${pct(L.at(-1).ret)}. All values are in the table below.` });
  for (const t of ticks(lo, hi, 4)) svg.append(sv('line', { x1: m.l, x2: W - m.r, y1: Y(t), y2: Y(t), stroke: `var(--${Math.abs(t) < 1e-9 ? 'muted' : 'grid'})` }), sv('text', { x: m.l - 8, y: Y(t) + 4, 'text-anchor': 'end' }, pct(t, 0)));
  const bars = L.map((a, i) => {
    const x = m.l + i * slot + (slot - w) / 2, y0 = Y(0), y1 = Y(a.ret), h = Math.max(1, Math.abs(y1 - y0)), r = Math.min(3, w / 2, h), d = Math.sign(y1 - y0) || 1, e = y0 + d * h;
    return sv('path', { d: `M${x} ${y0}V${e - d * r}Q${x} ${e} ${x + r} ${e}H${x + w - r}Q${x + w} ${e} ${x + w} ${e - d * r}V${y0}Z`, fill: `var(--${a.ret >= 0 ? 'pos' : 'neg'})` });
  });
  svg.append(...bars);
  let on = null;
  const leave = () => { if (on != null) bars[on].removeAttribute('stroke'); on = null; hideTip(); };
  svg.addEventListener('pointermove', e => {
    const i = Math.floor((e.clientX - svg.getBoundingClientRect().left - m.l) / slot);
    if (i < 0 || i >= L.length) return leave();
    if (on !== i) { if (on != null) bars[on].removeAttribute('stroke'); on = i; bars[i].setAttribute('stroke', 'var(--ink)'); }
    const a = L[i], t = describe(a.id);
    showTip(e, [el('b', {}, pct(a.ret)), t.name, el('span', {}, [a.tf, t.variant, `${a.n} trades`].filter(Boolean).join(' · '))]);
  });
  svg.addEventListener('pointerleave', leave);
  hideTip(); box.replaceChildren(svg);
}

// ---------- strategy cards ----------
const view = { filter: 'all', group: '', all: false };
const FIRST = 9;

function spark(curve, base, label) {
  const W = 300, H = 46, lo = Math.min(...curve, base), hi = Math.max(...curve, base), X = i => i / Math.max(1, curve.length - 1) * W, Y = v => 3 + (hi - v) / (hi - lo || 1) * (H - 6);
  return sv('svg', { class: 'spark', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': label },
    sv('line', { x1: 0, x2: W, y1: Y(base), y2: Y(base), stroke: 'var(--line)', 'vector-effect': 'non-scaling-stroke' }),
    sv('path', { d: curve.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(''), fill: 'none', stroke: `var(--${curve.at(-1) >= base ? 'pos' : 'neg'})`, 'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
}
const label = id => { const t = describe(id); return t.name + (t.variant ? `, ${t.variant}` : ''); };
const stat = (k, v) => el('div', {}, el('dt', {}, k), el('dd', {}, v));

function cards() {
  const s = data.strategies, L = [...s.list].sort((a, b) => b.eq - a.eq)
    .filter(a => (!view.group || a.group === view.group) && (view.filter === 'all' || a.ret > 0));
  $('cards').replaceChildren(...(L.length ? (view.all ? L : L.slice(0, FIRST)).map(a => {
    const t = describe(a.id);
    return el('article', { class: 'card' }, el('h3', {}, t.name),
      el('div', { class: 'chips' }, [a.tf && a.tf + ' candles', t.variant].filter(Boolean).map(c => el('span', { class: 'chip' }, c)), el('span', { class: 'chip' }, GROUPS[a.group])),
      el('p', {}, t.text),
      el('div', { class: 'nums' }, el('strong', {}, usd(a.eq)), el('span', { class: tone(a.ret) }, pct(a.ret))),
      a.curve.length > 1 ? spark(a.curve, s.start, `Account from ${usd(a.curve[0])} to ${usd(a.curve.at(-1))}`) : null,
      el('dl', { class: 'stats' }, stat('Trades', num(a.n)), stat('Won', a.win == null ? '–' : Math.round(a.win * 100) + '%'), stat('Worst dip', a.dd ? pct(-a.dd, 0) : '0%')));
  }) : [el('p', { class: 'sub' }, 'No strategy matches this filter.')]));
  $('more').hidden = L.length <= FIRST;
  $('more').textContent = view.all ? 'Show fewer' : `Show all ${L.length}`;
  $('table').replaceChildren(el('tr', {}, ...['Strategy', 'Candles', 'Account', 'Return', 'Trades', 'Won', 'Worst dip', 'Fees paid'].map(h => el('th', {}, h))),
    ...L.map(a => { return el('tr', {}, el('td', {}, label(a.id)), el('td', {}, a.tf || '–'), el('td', {}, usd(a.eq, 2)), el('td', { class: tone(a.ret) }, pct(a.ret)), el('td', {}, num(a.n)), el('td', {}, a.win == null ? '–' : Math.round(a.win * 100) + '%'), el('td', {}, a.dd ? pct(-a.dd) : '0%'), el('td', {}, usd(a.fees, 2))); }));
}

function trades() {
  $('trades').replaceChildren(el('tr', {}, ...['Coin', 'Strategy', 'Direction', 'Closed by', 'Result', 'When'].map((h, i) => el('th', { class: i < 4 ? 'l' : null }, h))),
    ...data.strategies.trades.map(t => el('tr', {}, el('td', {}, t.sym), el('td', { class: 'l' }, label(t.id)), el('td', { class: 'l' }, t.side > 0 ? 'long' : t.side < 0 ? 'short' : 'hedged'), el('td', { class: 'l' }, t.exit), el('td', { class: tone(t.pnl) }, signed(t.pnl, usd(Math.abs(t.pnl), 2))), el('td', {}, ago(t.at)))));
}

// ---------- gold ----------
function price() {
  const p = data.price;
  $('g-px').textContent = usd(p.px, 2);
  $('g-ch').textContent = pct(p.ch24, 2) + ' in 24 h'; $('g-ch').className = tone(p.ch24);
  $('g-range').textContent = `24 h low ${usd(p.lo24, 2)}, high ${usd(p.hi24, 2)}`;
  goldChart.view?.price(p.px);
}

function gold() {
  const g = data.gold, c = g.call, down = c.side < 0;
  $('g-call').className = 'call ' + (down ? 'is-down' : 'is-up');
  $('g-call').replaceChildren(el('span', { class: 'label' }, 'Where gold is heading'), el('b', {}, (down ? '↘ Rather falling' : '↗ Rather rising') + (c.weak ? ', weak signal' : '')), `Target ${usd(c.target)}. If ${usd(c.invalid)} comes first, the forecast was wrong.`);
  goldChart();
  (gold.machine ||= machine($('machine'))).show(g);
  const share = x => Math.round(x * 100) + '%', year = t => new Date(t).getFullYear();
  $('p-levels').textContent = share(g.levels.hit / g.levels.n);
  $('p-levels-n').textContent = `${num(g.levels.hit)} of ${num(g.levels.n)} touches since ${year(g.levels.from)}`;
  $('p-dir').textContent = share(g.direction.rate);
  $('p-dir-n').textContent = `${num(g.direction.n)} forecasts since ${year(g.direction.from)}, guessing gives ${share(g.direction.chance)}`;
}

function proof() {
  const p = data.proof;
  $('p-range').textContent = Math.round(p.hit / p.n * 100) + '%';
  $('p-range-n').textContent = `${num(p.hit)} of ${num(p.n)} 24-hour forecasts since ${date(p.from)}`;
  $('p-days').setAttribute('aria-label', 'Share of correct forecasts on each of the last 30 days');
  $('p-days').replaceChildren(...p.days.map(d => { const i = el('i', { title: `${date(d.t)}: ${d.hit} of ${d.n}` }); i.style.height = d.hit / d.n * 100 + '%'; return i; }));
  if (!p.replay?.length || proof.done) return; proof.done = true;
  const buttons = p.replay.map((f, i) => el('button', { type: 'button', class: f.ok ? 'hit' : 'miss' }, el('i', {}, f.ok ? '✓' : '✗'), new Date(f.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })));
  const show = replay($('r-canvas'), p.replay, {
    height: innerWidth < 640 ? 240 : 320, words: () => ({ now: 'Forecast', later: '24 h later' }),
    onChange: (f, i, finished) => {
      buttons.forEach((b, k) => b.setAttribute('aria-pressed', k === i));
      $('r-date').textContent = `Forecast of ${date(f.t)}: $${num(f.cone[24][0])} to $${num(f.cone[24][4])}`;
      $('r-state').className = finished ? (f.ok ? 'up' : 'down') : ''; $('r-state').textContent = finished ? (f.ok ? '✓ Came true: ' : '✗ Missed: ') + usd(f.after.at(-1)) : 'Waiting for the result…';
    },
  });
  buttons.forEach((b, i) => b.addEventListener('click', () => show.show(i)));
  $('r-days').replaceChildren(...buttons);
}

function goldChart() {
  goldChart.view ||= forecast($('g-chart'), {
    candles: true, height: W => (W < 520 ? 320 : 430), past: W => (W < 520 ? 24 : 60),
    words: () => ({ target: 'Target', hours: h => `+${h} h`, label: g => `Gold price and forecast: ${g.call.side > 0 ? 'rather rising' : 'rather falling'}, target ${usd(g.call.target)}` }),
    tip: (e, b, a20, a50) => showTip(e, [el('b', {}, usd(b[4], 2)), el('span', {}, stamp(b[0])), el('span', {}, `Open ${num(b[1], 2)}, high ${num(b[2], 2)}, low ${num(b[3], 2)}`), el('span', {}, `EMA 20 ${num(a20, 2)}, EMA 50 ${num(a50, 2)}`)]),
    leave: hideTip,
  });
  goldChart.view.set(data.gold); if (data.price) goldChart.view.price(data.price.px);
}

// ---------- start ----------
for (const [k, n] of Object.entries(GROUPS)) $('group').append(el('option', { value: k }, n));
$('filter').addEventListener('click', e => {
  const f = e.target.dataset.f; if (!f) return;
  view.filter = f; view.all = false;
  for (const b of $('filter').children) b.setAttribute('aria-pressed', b.dataset.f === f);
  if (data.strategies) cards();
});
$('group').addEventListener('change', e => { view.group = e.target.value; view.all = false; if (data.strategies) cards(); });
$('more').addEventListener('click', () => { view.all = !view.all; cards(); if (!view.all) $('strategies').scrollIntoView(); });
let resize; addEventListener('resize', () => { clearTimeout(resize); resize = setTimeout(() => { if (data.strategies) ranking(); }, 150); });
addEventListener('scroll', hideTip, { passive: true });

// Only ask for data while the tab is visible; catch up as soon as it is opened again.
const last = {};
function tick() {
  if (document.hidden) return;
  for (const part of Object.keys(EVERY)) if (Date.now() - (last[part] || 0) >= EVERY[part]) { last[part] = Date.now(); load(part); }
}
tick(); setInterval(() => { tick(); if (!document.hidden) { status(); $('g-next').textContent = untilNext(); } }, 1000);
document.addEventListener('visibilitychange', tick);

// If the server cannot be reached, show the last saved state, clearly marked with its date.
fetch('snapshot.json').then(r => r.json()).then(s => { for (const part of Object.keys(s)) if (!data[part]) { data[part] = s[part]; render(part); } status(); }).catch(() => {});
