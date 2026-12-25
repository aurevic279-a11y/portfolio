// Small live view of the paper trader: gold price, all strategies at a glance, latest trades.
import { API } from '../trading/api.js';
import { describe } from '../trading/strategies.js';
import { $, el, sv, t, num, money, percent, ago, bus, whileVisible, every } from './util.js';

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
  if (part === 'gold' && data.gold) gold();
  if (part === 'strategies' && data.strategies) { board(); trades(); }
  if (part === 'proof' && data.proof) $('t-hit').textContent = num(data.proof.hit / data.proof.n * 100) + t(' %', '%');
  status();
}

function price() {
  const p = data.price, box = $('t-price');
  box.replaceChildren(money(p.px, 2), el('small', { class: p.ch24 >= 0 ? 'up' : 'down' }, percent(p.ch24 * 100, 2)));
  if (shownPrice != null && shownPrice !== p.px) { box.classList.remove('tick'); void box.offsetWidth; box.classList.add('tick'); }
  shownPrice = p.px;
}

function gold() {
  const c = data.gold.bars.slice(-72).map(b => b[4]), W = 400, H = 100, lo = Math.min(...c), hi = Math.max(...c), X = i => i / (c.length - 1) * W, Y = v => 6 + (hi - v) / (hi - lo || 1) * (H - 12);
  const d = c.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
  $('t-gold').replaceChildren(
    sv('path', { d: d + `L${W} ${H}L0 ${H}Z`, fill: 'var(--p)', opacity: 0.12 }),
    sv('path', { d, fill: 'none', stroke: 'var(--p)', 'stroke-width': 2.2, 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke' }));
  $('t-gold').setAttribute('aria-label', t('Goldpreis der letzten 72 Stunden', 'Gold price over the last 72 hours'));
}

function board() {
  const s = data.strategies, L = [...s.list].sort((a, b) => b.ret - a.ret).slice(0, 5), box = $('t-board');
  $('t-days').textContent = t(`Die besten 5 von ${s.list.length} laufenden Strategien nach ${Math.floor((s.at - s.started) / 864e5)} Tagen`, `The best 5 of ${s.list.length} running strategies after ${Math.floor((s.at - s.started) / 864e5)} days`);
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
    const stops = [every(60_000, () => load('strategies')), every(60_000, () => load('gold')), every(5_000, () => load('price')), every(3_600_000, () => load('proof'))];
    return () => stops.forEach(s => s());
  });
  document.addEventListener('languagechange', () => Object.keys(data).forEach(draw));
}
