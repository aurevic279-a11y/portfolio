// Small live view of the paper trader: gold price, all strategies at a glance, latest trades.
import { API } from '../trading/api.js';
import { describe } from '../trading/strategies.js';
import { $, el, sv, t, num, money, percent, ago, whileVisible, every } from './util.js';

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
  draw(part);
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
  if (part === 'strategies' && data.strategies) { rank(); trades(); }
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

function rank() {
  const s = data.strategies, L = [...s.list].sort((a, b) => b.ret - a.ret), hi = Math.max(.1, L[0].ret), lo = Math.min(-.1, L.at(-1).ret), zero = hi / (hi - lo) * 100, wins = L.filter(a => a.ret > 0).length;
  $('t-wins').replaceChildren(t(`${wins} von ${L.length}`, `${wins} of ${L.length}`));
  $('t-days').textContent = t(`${num(L.reduce((n, a) => n + a.n, 0))} simulierte Trades in ${Math.floor((s.at - s.started) / 864e5)} Tagen`, `${num(L.reduce((n, a) => n + a.n, 0))} simulated trades in ${Math.floor((s.at - s.started) / 864e5)} days`);
  const box = $('t-rank'); box.style.setProperty('--zero', zero + '%');
  box.setAttribute('aria-label', t(`Ergebnisse aller Strategien von ${percent(hi * 100)} bis ${percent(lo * 100)}`, `Results of all strategies from ${percent(hi * 100)} to ${percent(lo * 100)}`));
  const bars = L.map((a, i) => el('i', { class: (a.ret > 0 ? 'win' : '') + (a.active ? '' : ' paused'), title: `${describe(a.id).name}: ${percent(a.ret * 100, 1)}`, '--h': `max(1px, ${(Math.abs(a.ret) / (hi - lo) * 100).toFixed(1)}%)`, '--i': i }));
  if (box.children.length === bars.length) bars.forEach((b, i) => { const o = box.children[i]; o.className = b.className; o.title = b.title; o.style.cssText = b.style.cssText; }); // update in place, so the entrance animation runs only once
  else box.replaceChildren(...bars);
}

function trades() {
  $('t-trades').replaceChildren(...data.strategies.trades.slice(0, 3).map(x => el('div', { class: 't-row' },
    el('span', {}, x.sym), el('span', {}, describe(x.id).name), el('b', { class: x.pnl >= 0 ? 'up' : 'down' }, (x.pnl >= 0 ? '+' : '−') + money(Math.abs(x.pnl), 2)), el('time', {}, ago(x.at)))));
}

export function start() {
  whileVisible($('trader'), () => {
    const stops = [every(60_000, () => load('strategies')), every(60_000, () => load('gold')), every(5_000, () => load('price'))];
    return () => stops.forEach(s => s());
  });
  document.addEventListener('languagechange', () => Object.keys(data).forEach(draw));
}
