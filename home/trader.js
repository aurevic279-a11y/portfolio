// Small live view of the paper trader: gold price, all strategies at a glance, latest trades.
import { API } from '../trading/api.js';
import { describe } from '../trading/strategies.js';
import { forecast, untilNext } from '../trading/forecast.js';
import { $, el, sv, t, num, money, percent, ago, bus, whileVisible, every } from './util.js';

const phone = matchMedia('(max-width: 700px)');
const data = {}, live = {};
let shownPrice = null, saved = null;

async function load(part) {
  try {
    const r = await fetch(API + part);
    if (!r.ok) throw new Error(part + ' ' + r.status);
    data[part] = await r.json(); live[part] = true;
  } catch (e) {
    console.warn(e); live[part] = false;
    if (!data[part]) { saved ||= fetch('trading/snapshot.json').then(r => r.json()); data[part] = (await saved)[part]; }
  }
  draw(part); bus.dispatchEvent(new CustomEvent(part === 'strategies' ? 'trader' : part, { detail: data[part] }));
}

function status() {
  const at = data.price?.at || data.strategies?.at; if (!at) return;
  const on = live.price && live.strategies;
  $('t-live').replaceChildren(el('i', { class: 'dot' + (on ? '' : ' off') }), on ? 'Live' : t('Stand ', 'Data from ') + new Date(at).toLocaleString(t('de-DE', 'en-GB'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
  $('toc-trader').className = 'dot' + (on ? '' : ' off');
}

function draw(part) {
  if (part === 'price' && data.price) price();
  if (part === 'strategies' && data.strategies) { board(); trades(); }
  if (part === 'gold' && data.gold) gold();
  if (part === 'proof' && data.proof) proof();
  if (part === 'history' && data.history) view?.past(data.history.list);
  status();
}

function price() {
  const p = data.price, box = $('t-price');
  box.replaceChildren(money(p.px, 2), el('small', { class: p.ch24 >= 0 ? 'up' : 'down' }, percent(p.ch24 * 100, 2)));
  if (shownPrice != null && shownPrice !== p.px) { box.classList.remove('tick'); void box.offsetWidth; box.classList.add('tick'); }
  shownPrice = p.px; view?.price(p.px);
}

// Where gold is heading, live
let view = null;
function gold() {
  const g = data.gold, c = g.call, up = c.side > 0;
  view ||= forecast($('t-gold'), { chips: $('t-chips'), slider: $('t-slider') }, { height: () => (phone.matches ? 310 : 370), past: W => (W < 420 ? 52 : 96), ahead: W => (W < 420 ? 26 : 32) });
  view.set(g); if (data.history) view.past(data.history.list); if (data.price) view.price(data.price.px);
  $('t-say').className = up ? 'up' : 'down';
  $('t-say').textContent = (up ? '↗ ' + t('Eher steigend', 'More likely up') : '↘ ' + t('Eher fallend', 'More likely down')) + (c.weak ? t(', schwaches Signal', ', weak signal') : '');
}
function proof() { const p = data.proof; $('t-hit').textContent = num(p.hit / p.n * 100) + t(' %', '%'); }

function board() {
  const top = phone.matches ? 5 : 10, s = data.strategies, L = [...s.list].sort((a, b) => b.ret - a.ret).slice(0, top), box = $('t-board');
  $('t-days').textContent = t(`Die besten ${top} von ${s.list.length} laufenden Strategien nach ${Math.floor((s.at - s.started) / 864e5)} Tagen`, `The best ${top} of ${s.list.length} running strategies after ${Math.floor((s.at - s.started) / 864e5)} days`);
  $('t-off').textContent = t(`${s.off} weitere habe ich früher getestet. Sie machten hohe Verluste und sind abgeschaltet.`, `I tested ${s.off} more earlier. They made heavy losses and are switched off.`);
  box.replaceChildren(...L.map((a, i) => {
    const c = a.curve, lo = Math.min(...c, s.start), hi = Math.max(...c, s.start), d = c.map((v, k) => (k ? 'L' : 'M') + (k / (c.length - 1) * 120).toFixed(1) + ' ' + (3 + (hi - v) / (hi - lo || 1) * 24).toFixed(1)).join('');
    return el('div', { class: 't-line', '--i': i }, el('span', {}, describe(a.id).name), sv('svg', { viewBox: '0 0 120 30', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, sv('path', { d, fill: 'none', stroke: 'var(--p)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' })), el('b', { class: 'up' }, percent(a.ret * 100, 1)));
  }));
}

function trades() {
  $('t-trades').replaceChildren(...data.strategies.trades.slice(0, 3).map(x => el('div', { class: 't-row' },
    el('span', {}, x.sym), el('span', {}, describe(x.id).name), el('b', { class: x.pnl >= 0 ? 'up' : 'down' }, (x.pnl >= 0 ? '+' : '−') + money(Math.abs(x.pnl), 2)), el('time', {}, ago(x.at)))));
}

export function start() {
  whileVisible($('trader'), () => {
    const stops = [every(60_000, () => load('strategies')), every(60_000, () => load('gold')), every(5_000, () => load('price')), every(3_600_000, () => load('proof')), every(1_800_000, () => load('history')), every(1000, () => { $('t-next').textContent = untilNext(); })];
    return () => stops.forEach(s => s());
  });
  document.addEventListener('languagechange', () => Object.keys(data).forEach(draw));
}
