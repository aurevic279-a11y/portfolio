// What fills the sides on wide screens: a quiet field of dots, and a terminal that types what the bots really did.
import { describe } from '../trading/strategies.js';
import { $, el, t, num, money, bus, loop, sharp, calm } from './util.js';

const wide = matchMedia('(min-width: 1021px)');

export function dots() {
  const canvas = $('field'), main = document.querySelector('main'), GAP = 30;
  let W = 0, H = 0, c, stop = null, time = 0, rest = 0, color = '#1fae95', look = 0;
  const mouse = { x: -999, y: -999, on: 0 };
  const size = () => { W = innerWidth; H = innerHeight; c = sharp(canvas, W, H); if (calm.matches || !stop) paint(); };
  function paint() {
    const m = main.getBoundingClientRect();
    c.clearRect(0, 0, W, H); c.fillStyle = color;
    for (let x = GAP / 2; x < W; x += GAP) {
      if (x > m.left + 6 && x < m.right - 6) continue; // hidden behind the projects
      for (let y = GAP / 2; y < H; y += GAP) {
        const wave = Math.sin(x * .011 + time * .7) + Math.sin(y * .013 - time * .5) + Math.sin((x + y) * .007 + time * .35);
        const d = Math.hypot(x - mouse.x, y - mouse.y), near = Math.max(0, 1 - d / 170) * mouse.on, v = Math.max(0, wave / 3) * .7 + near;
        c.globalAlpha = .1 + Math.min(.75, v * .55); c.beginPath(); c.arc(x + near * (x - mouse.x) * .12, y + near * (y - mouse.y) * .12, 1 + v * 1.7, 0, 7); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
  const frame = dt => {
    rest += dt; if (rest < 32) return; // 30 pictures per second are enough here
    time += rest / 1000; look += rest; rest = 0;
    if (look > 120) { look = 0; color = getComputedStyle(document.body).getPropertyValue('--glow') || color; }
    paint();
  };
  const update = () => { const run = wide.matches && !document.hidden && !calm.matches; if (run && !stop) stop = loop(frame); if (!run && stop) { stop(); stop = null; } };
  addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = 1; }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse.on = 0; });
  addEventListener('resize', size); document.addEventListener('visibilitychange', update); wide.addEventListener('change', update);
  size(); update();
}

export function terminal() {
  const box = $('term'), seen = new Set(), queue = [], heard = new Set(); let typing = false, begun = false;
  const clock = at => new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const add = list => { for (const e of list.sort((a, b) => a.at - b.at)) if (!seen.has(e.key)) { seen.add(e.key); queue.push(e); } };
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const begin = () => { if (!begun) { begun = true; queue.sort((a, b) => a.at - b.at); } run(); };
  const from = name => { heard.add(name); if (begun || heard.size === 3) begin(); }; // the first lines wait until all three bots have answered

  async function run() {
    if (typing) return; typing = true;
    while (queue.length) {
      const e = queue.shift(), text = el('span', {}), line = el('p', {}, el('time', {}, clock(e.at)), el('b', { class: e.who }, e.who === 'arc' ? 'arc-deals' : e.who === 'gold' ? t('goldprognose', 'gold-forecast') : 'paper-trader'), text);
      box.append(line); while (box.children.length > 40) box.firstChild.remove();
      const full = e.text();
      if (calm.matches || document.hidden) text.textContent = full;
      else for (let i = 1; i <= full.length; i++) { text.textContent = full.slice(0, i); box.scrollTop = box.scrollHeight; await wait(14); }
      box.scrollTop = box.scrollHeight;
      await wait(calm.matches ? 0 : 420);
    }
    typing = false;
  }
  bus.addEventListener('trader', e => {
    const s = e.detail; $('n-trades').textContent = num(s.list.reduce((n, a) => n + a.n, 0));
    add(s.trades.slice(0, 7).map(x => ({ at: x.at, who: 'trader', key: x.at + x.id + x.sym, text: () => t(`${x.sym} geschlossen, ${x.pnl >= 0 ? '+' : '−'}${money(Math.abs(x.pnl), 2)} (${describe(x.id).name})`, `closed ${x.sym}, ${x.pnl >= 0 ? '+' : '−'}${money(Math.abs(x.pnl), 2)} (${describe(x.id).name})`) })));
    from('trader');
  });
  bus.addEventListener('arc', e => {
    const f = e.detail; $('n-offers').textContent = num(f.checkedDay);
    add([...f.deals.slice(0, 5).map(d => ({ at: d.at, who: 'arc', key: d.at + d.id, text: () => t(`Fund: ${d.item}, +${num(d.profit)} Seeds`, `found ${d.item}, +${num(d.profit)} seeds`) })),
      { at: f.scan.at, who: 'arc', key: 'scan' + f.scan.at, text: () => t(`Markt gelesen: ${num(f.scan.sells + f.scan.buys)} Angebote`, `market read: ${num(f.scan.sells + f.scan.buys)} offers`) }]);
    from('arc');
  });
  bus.addEventListener('gold', e => {
    const g = e.detail, side = g.call.side;
    add([{ at: g.bars.at(-1)[0] + 36e5, who: 'gold', key: 'g' + g.bars.at(-1)[0], text: () => t(`${side > 0 ? 'eher steigend' : side < 0 ? 'eher fallend' : 'keine klare Richtung'}, Spanne für 24 Stunden ${num(g.range[24][0])} bis ${num(g.range[24][4])} $`, `${side > 0 ? 'more likely up' : side < 0 ? 'more likely down' : 'no clear direction'}, 24-hour range $${num(g.range[24][0])} to $${num(g.range[24][4])}`) }]);
    from('gold');
  });
  setTimeout(begin, 5000); // do not wait forever for a bot that does not answer
}
