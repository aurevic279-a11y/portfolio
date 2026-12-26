// ARC-Deals: seeds fall through the bot's three filters; whatever gets through opens one of its real finds.
import { loadFeed } from '../arc-deals/source.js';
import { $, el, t, german, num, percent, ago, calm, bus, loop, sharp, whileVisible, every } from './util.js';

const RARITY = { Common: '#8b98a8', Uncommon: '#3aa655', Rare: '#3f86f5', Epic: '#b45cf0', Legendary: '#e0a11b', Amplified: '#e8553b' };
const ROWS = 12, SPOTS = 8;
let feed = null, online = false, open = false, known = null, spot = -1;
const key = d => d.at + d.id;
// "10× Steel Spring (~105 seeds)" comes in English from the bot
const pay = s => (german() ? s.replace(/(\d),(\d{3})/g, '$1.$2').replace(/seeds/g, 'Seeds') : s);

async function load() {
  const next = await loadFeed();
  online = !!next;
  if (next) feed = next;
  else if (!feed) feed = await fetch('arc-deals/snapshot.json').then(r => r.json()).catch(() => null);
  if (!feed) return;
  draw(); if (spot < 0) nextSpot();
  bus.dispatchEvent(new CustomEvent('arc', { detail: feed }));
}

function draw() {
  const fresh = online && Date.now() - feed.at < 40 * 60_000, s = feed.scan;
  $('a-live').replaceChildren(el('i', { class: 'dot' + (fresh ? '' : ' off') }), fresh ? 'Live' : t('Stand ', 'Data from ') + new Date(feed.at).toLocaleString(t('de-DE', 'en-GB'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
  $('toc-arc').className = 'dot' + (fresh ? '' : ' off');
  const day = feed.deals.filter(d => d.at > feed.at - 864e5).length;
  $('a-in').textContent = t(`${num(feed.checkedDay)} Angebote in 24 Stunden`, `${num(feed.checkedDay)} offers in 24 hours`);
  $('a-out').textContent = t(`${day} gute Funde`, `${day} good finds`);
  $('a-scan').textContent = t(`Letzter Marktscan ${ago(s.at)}`, `Last market scan ${ago(s.at)}`);
  list();
}

// ---------- the find in the spotlight ----------
function nextSpot() {
  if (!feed) return;
  spot = (spot + 1) % Math.min(SPOTS, feed.deals.length);
  const d = feed.deals[spot], order = d.kind === 'order', low = Math.min(d.cost, d.market), high = Math.max(d.cost, d.market);
  const bar = (label, text, v, cls) => el('div', { class: 'a-bar ' + cls }, el('span', {}, label), el('i', { '--w': (v / high * 100).toFixed(1) + '%' }), el('b', {}, text));
  const card = el('div', { class: 'a-card', '--r': RARITY[d.rarity] || RARITY.Common },
    el('p', { class: 'a-rare' }, [d.rarity, ago(d.at)].filter(Boolean).join(' · ')), el('h3', {}, d.item),
    bar(order ? t('Üblich', 'Usual') : t('Kostet', 'Costs'), num(low), low, 'low'),
    bar(order ? t('Käufer zahlt', 'Buyer pays') : t('Wert', 'Worth'), num(high), high, 'high'),
    el('p', { class: 'a-gain' }, el('strong', {}, `+${num(d.profit)} Seeds`), el('span', {}, percent(d.gain))),
    el('p', { class: 'cap' }, [d.perDay && t(`${num(d.perDay)} Verkäufe am Tag`, `${num(d.perDay)} sales a day`), d.buyer && t('Käufer wartet schon', 'buyer already waiting')].filter(Boolean).join(' · ')));
  $('a-spot').replaceChildren(card);
  $('a-dots').replaceChildren(...Array.from({ length: Math.min(SPOTS, feed.deals.length) }, (_, i) => el('i', { class: i === spot ? 'on' : '' })));
}

// ---------- the list ----------
function row(d, i) {
  const order = d.kind === 'order';
  return el('div', { class: 'a-row' + (known && !known.has(key(d)) ? ' new' : ''), '--i': i },
    el('time', { datetime: new Date(d.at).toISOString() }, ago(d.at)),
    el('div', {}, el('h3', {}, d.item), el('p', {}, order
      ? t(`Käufer zahlt ${pay(d.pay)}, üblich sind ${num(d.market)}`, `Buyer pays ${pay(d.pay)}, usual price ${num(d.market)}`)
      : t(`Kostet ${pay(d.pay)}, wert ${num(d.market)} Seeds`, `Costs ${pay(d.pay)}, worth ${num(d.market)} seeds`))),
    el('b', {}, percent(d.gain)));
}
function list() {
  if (open) $('a-list').replaceChildren(...feed.deals.slice(0, ROWS).map(row));
  known = new Set(feed.deals.map(key));
  $('a-more').setAttribute('aria-expanded', open);
  $('a-more').textContent = open ? t('Liste schließen', 'Close the list') : t(`Die letzten ${ROWS} Funde als Liste`, `The last ${ROWS} finds as a list`);
}
function toggle() {
  if (!feed) return;
  const box = $('a-list'), before = box.offsetHeight; open = !open; list();
  const after = open ? box.scrollHeight : 0;
  if (!open && calm.matches) box.replaceChildren();
  if (calm.matches) return;
  const a = box.animate([{ height: before + 'px' }, { height: after + 'px' }], { duration: 600, easing: 'cubic-bezier(.2, .75, .25, 1)' });
  if (!open) a.onfinish = () => { if (!open) box.replaceChildren(); };
}

// ---------- the sieve ----------
function sieve() {
  const canvas = $('a-sieve'), phone = matchMedia('(max-width: 700px)').matches, H = phone ? 206 : 310, GATES = phone ? [50, 102, 154] : [84, 158, 232];
  canvas.style.height = H + 'px'; document.querySelectorAll('.a-gates li').forEach((li, i) => { li.style.top = GATES[i] - 14 + 'px'; });
  let W = 0, c, seeds = [], rings = [], debt = 0, pass = 900, colors;
  const size = () => { W = canvas.clientWidth; c = sharp(canvas, W, H); const s = getComputedStyle(canvas); colors = { p: s.getPropertyValue('--p'), line: s.getPropertyValue('--line'), muted: s.getPropertyValue('--muted') }; };
  const seed = win => ({ x: 14 + Math.random() * (W - 28), y: -8, v: win ? 74 : 60 + Math.random() * 42, a: 1, r: Math.random() * 6, spin: (Math.random() - .5) * 3, out: false, win, stop: win ? 9 : Math.random() < .56 ? 0 : Math.random() < .68 ? 1 : 2, hue: ['#a98a5b', '#8e9a5e', '#b8a878', '#8a7a68'][Math.floor(Math.random() * 4)] });
  function frame(dt) {
    debt += dt * .022; while (debt > 1) { debt--; seeds.push(seed(false)); }
    if ((pass -= dt) < 0) { pass = 5200; seeds.push(seed(true)); }
    c.clearRect(0, 0, W, H);
    c.strokeStyle = colors.muted; c.lineWidth = 2;
    for (const y of GATES) { c.globalAlpha = .55; c.setLineDash([7, 7]); c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); } c.setLineDash([]);
    seeds = seeds.filter(s => {
      const gate = GATES[s.stop], sec = dt / 1000;
      if (!s.out && gate && s.y + s.v * sec >= gate - 6) { // rejected: bounces off the sieve once, then drifts away and fades
        s.out = true; s.y = gate - 6; s.vx = (Math.random() < .5 ? -1 : 1) * (16 + Math.random() * 30); s.vy = -34 - Math.random() * 22; s.spin *= 1.6;
      }
      if (s.out) {
        s.vy += 120 * sec; s.x += s.vx * sec; s.y = Math.min(gate - 6, s.y + s.vy * sec); if (s.y === gate - 6 && s.vy > 0) { s.vy = 0; s.spin *= .9; }
        s.a -= sec / .85;
      } else s.y += s.v * sec * (s.win ? 1.15 : 1);
      s.r += s.spin * dt / 1000;
      if (s.win && s.y > H - 14) { rings.push({ x: s.x, t: 0 }); nextSpot(); return false; }
      if (s.a <= 0) return false;
      c.save(); c.translate(s.x, s.y); c.rotate(s.r); c.globalAlpha = Math.max(0, s.a) * (s.win ? 1 : .8);
      if (s.win) { c.shadowColor = colors.p; c.shadowBlur = 18; }
      c.fillStyle = s.win ? colors.p : s.hue; c.beginPath(); const k = s.win ? 1.7 : 1; c.moveTo(0, -6 * k); c.quadraticCurveTo(5 * k, -1 * k, 0, 6 * k); c.quadraticCurveTo(-5 * k, -1 * k, 0, -6 * k); c.fill(); c.restore();
      return true;
    });
    rings = rings.filter(r => { r.t += dt / 700; if (r.t > 1) return false; c.globalAlpha = 1 - r.t; c.strokeStyle = colors.p; c.lineWidth = 3; c.beginPath(); c.arc(r.x, H - 10, 6 + r.t * 46, 0, 7); c.stroke(); return true; });
    c.globalAlpha = 1;
  }
  new ResizeObserver(() => { if (canvas.clientWidth !== W) size(); }).observe(canvas);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', size); size();
  if (calm.matches) { for (let i = 0; i < 90; i++) frame(50); setInterval(nextSpot, 7000); return; }
  whileVisible(canvas, () => loop(frame));
}

export function start() {
  load(); // also feeds the terminal on the right
  whileVisible($('arc'), () => { const id = setInterval(load, 120_000); return () => clearInterval(id); });
  $('a-more').addEventListener('click', toggle);
  document.addEventListener('languagechange', () => { if (feed) { draw(); spot--; nextSpot(); } });
  sieve();
}
