// Small demonstrations for the other projects. Each one runs only while it is on screen.
import { $, el, sv, t, money, calm, loop, sharp, whileVisible } from './util.js';

// ---------- RefBacker: how much of a fee comes back ----------
function refbacker() {
  const input = $('r-fee'), show = () => { $('r-paid').textContent = money(+input.value); $('r-back').textContent = money(input.value * 0.15, 2); };
  input.addEventListener('input', show); document.addEventListener('languagechange', show); show();
  // two pages of the real site take turns
  const shots = [...document.querySelectorAll('.r-shot img')]; let i = 0;
  if (!calm.matches) whileVisible($('refbacker'), () => { const id = setInterval(() => { shots[i].classList.remove('on'); i = (i + 1) % shots.length; shots[i].classList.add('on'); }, 4200); return () => clearInterval(id); });
}

// ---------- GolemAge: the same base by day and by night ----------
function golemage() {
  const box = $('g-box'), input = box.querySelector('input'), set = v => box.style.setProperty('--x', v + '%');
  let touched = false;
  // the join code: five characters, like in the game
  const tiles = [...document.querySelectorAll('#g-code i')], ABC = 'abcdefghkmnpqrstuvwxyz23456789';
  const code = () => tiles.forEach((n, k) => setTimeout(() => { n.textContent = ABC[Math.floor(Math.random() * ABC.length)]; if (!calm.matches) n.animate([{ transform: 'rotateX(90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'ease-out' }); }, k * 90));
  code(); if (!calm.matches) whileVisible($('g-code'), () => { const id = setInterval(code, 3800); return () => clearInterval(id); });
  input.addEventListener('input', () => { touched = true; set(input.value); });
  whileVisible(box, () => {
    if (touched || calm.matches) return;
    let time = 0;
    return loop(dt => { if (touched) return; time += dt; const v = 50 + 32 * Math.sin(time / 2600); input.value = v; set(v); });
  });
}

// ---------- Blokopad: the computer plays ----------
function blokopad() {
  const W = 10, H = 17, S = 20, canvas = $('b-demo'), c = sharp(canvas, W * S, H * S);
  const SHAPES = [['1111'], ['11', '11'], ['010', '111'], ['011', '110'], ['110', '011'], ['100', '111'], ['001', '111']].map(s => s.map(r => [...r].map(Number)));
  const COLORS = ['#3bd4e0', '#f5d33a', '#b45cf0', '#4fd16b', '#f0525e', '#4d6ef5', '#f59f3a'];
  const turn = m => m[0].map((_, x) => m.map(r => r[x]).reverse());
  let grid, piece, flash = null, bag = [];
  const reset = () => { grid = Array.from({ length: H }, () => Array(W).fill(0)); };
  const hits = (m, x, y) => m.some((r, j) => r.some((v, i) => v && (x + i < 0 || x + i >= W || y + j >= H || (y + j >= 0 && grid[y + j][x + i]))));
  const rate = g => { // fewer holes, flat and low, full rows are good
    let holes = 0, high = 0, rough = 0, prev = null; const full = g.filter(r => r.every(Boolean)).length;
    for (let x = 0; x < W; x++) { let top = H; for (let y = 0; y < H; y++) if (g[y][x]) { if (top === H) top = y; } else if (top < H) holes++; const h = H - top; high += h; if (prev != null) rough += Math.abs(h - prev); prev = h; }
    return full * 7.6 - high * 5.1 / 10 - holes * 3.6 - rough * 1.8 / 10 * 1;
  };
  function next() {
    if (!bag.length) bag = [0, 1, 2, 3, 4, 5, 6].sort(() => Math.random() - .5);
    const k = bag.pop(); let best = null, m = SHAPES[k];
    for (let r = 0; r < 4; r++, m = turn(m)) for (let x = 0; x <= W - m[0].length; x++) {
      if (hits(m, x, 0)) continue; let y = 0; while (!hits(m, x, y + 1)) y++;
      const g = grid.map(l => [...l]); m.forEach((l, j) => l.forEach((v, i) => { if (v) g[y + j][x + i] = 1; }));
      const s = rate(g); if (!best || s > best.s) best = { s, m, x, y };
    }
    if (!best) { reset(); return next(); }
    piece = { k, m: SHAPES[k], target: best, x: 3, y: -1, wait: 260 };
  }
  const cell = (x, y, color, a = 1) => { c.globalAlpha = a; c.fillStyle = color; c.beginPath(); c.roundRect(x * S + 1, y * S + 1, S - 2, S - 2, 3); c.fill(); c.globalAlpha = a * .25; c.fillStyle = '#fff'; c.fillRect(x * S + 3, y * S + 2, S - 6, 2); c.globalAlpha = 1; };
  function paint() {
    c.fillStyle = '#0d1120'; c.fillRect(0, 0, W * S, H * S); c.strokeStyle = '#1a2036'; c.lineWidth = 1; c.beginPath();
    for (let x = 1; x < W; x++) { c.moveTo(x * S, 0); c.lineTo(x * S, H * S); } for (let y = 1; y < H; y++) { c.moveTo(0, y * S); c.lineTo(W * S, y * S); } c.stroke();
    grid.forEach((r, y) => r.forEach((v, x) => v && cell(x, y, COLORS[v - 1], flash?.rows.includes(y) ? Math.max(0, flash.t / 260) : 1)));
    if (piece) { const { m, x, y } = piece.target; m.forEach((r, j) => r.forEach((v, i) => { if (v) { c.strokeStyle = COLORS[piece.k]; c.globalAlpha = .45; c.strokeRect((x + i) * S + 2.5, (y + j) * S + 2.5, S - 5, S - 5); c.globalAlpha = 1; } })); piece.m.forEach((r, j) => r.forEach((v, i) => v && cell(piece.x + i, piece.y + j, COLORS[piece.k]))); }
  }
  function frame(dt) {
    if (flash) { flash.t -= dt; if (flash.t <= 0) { grid = grid.filter((_, y) => !flash.rows.includes(y)); while (grid.length < H) grid.unshift(Array(W).fill(0)); flash = null; next(); } }
    else if (piece.wait > 0) piece.wait -= dt;
    else {
      const p = piece, g = p.target; p.m = g.m;
      p.x += Math.sign(g.x - p.x) * Math.min(Math.abs(g.x - p.x), dt * .018);
      p.y = Math.min(g.y, p.y + dt * (Math.abs(g.x - p.x) < .02 ? .034 : .005));
      if (p.y >= g.y) {
        g.m.forEach((r, j) => r.forEach((v, i) => { if (v) grid[g.y + j][g.x + i] = p.k + 1; }));
        const rows = grid.flatMap((r, y) => (r.every(Boolean) ? [y] : [])); piece = null;
        if (rows.length) flash = { rows, t: 260 }; else next();
      }
    }
    paint();
  }
  reset(); next(); paint();
  if (calm.matches) { for (let i = 0; i < 1500; i++) frame(40); return; }
  whileVisible(canvas, () => loop(frame));
}

// ---------- DailyFace: raw photos against aligned photos ----------
function dailyface() {
  const POSES = [[-30, 8, -9, 1], [26, -6, 8, 1.12], [4, 14, 3, .82], [-22, -8, 11, 1.05], [32, 10, -6, .9], [-8, -4, -12, 1.16], [16, 12, 6, .86], [-34, 2, 4, .98]], SHIRTS = ['#4279d8', '#43946f', '#d46d52', '#7a5fc9', '#d6a53f', '#50627a', '#4279d8', '#c4517e'];
  const face = shirt => sv('g', {}, sv('path', { d: 'M-46 92Q-44 50 0 50Q44 50 46 92Z', fill: shirt }), sv('rect', { x: -12, y: 32, width: 24, height: 26, rx: 11, fill: '#d9a07c' }), sv('ellipse', { cx: 0, cy: 6, rx: 33, ry: 38, fill: '#f2c4a0' }),
    sv('path', { d: 'M-35 2Q-40 -42 0 -42Q40 -42 35 2Q30 -20 4 -20Q-26 -18 -35 2Z', fill: '#4a312a' }), sv('circle', { cx: -13, cy: 0, r: 3.6, fill: '#2b2320' }), sv('circle', { cx: 13, cy: 0, r: 3.6, fill: '#2b2320' }), sv('path', { d: 'M-12 21Q0 32 12 21', fill: 'none', stroke: '#a8483f', 'stroke-width': 4, 'stroke-linecap': 'round' }));
  const room = () => sv('g', {}, sv('rect', { x: -300, y: -300, width: 600, height: 600, fill: '#dce2e8' }), sv('rect', { x: -300, y: 58, width: 600, height: 300, fill: '#bec7d0' }), sv('rect', { x: -88, y: -72, width: 44, height: 50, fill: '#9cc9ef', stroke: '#fff', 'stroke-width': 5 }), sv('path', { d: 'M-66 -72V-22M-88 -47H-44', stroke: '#fff', 'stroke-width': 3 }), sv('rect', { x: 50, y: -64, width: 40, height: 28, fill: '#f0cd86', stroke: '#fff', 'stroke-width': 4 }), sv('path', { d: 'M52 -38L64 -52L74 -42L80 -48L88 -38Z', fill: '#6fa27c' }));
  let i = 0;
  const show = () => {
    const [x, y, r, s] = POSES[i], pose = `translate(${x} ${y}) rotate(${r}) scale(${s})`, back = `scale(${1 / s}) rotate(${-r}) translate(${-x} ${-y})`;
    const scene = outer => sv('g', { transform: outer }, room(), sv('g', { transform: pose }, face(SHIRTS[i])));
    $('d-raw').replaceChildren(scene(''));
    $('d-fix').replaceChildren(scene(back), sv('line', { x1: -100, x2: 100, y1: 0, y2: 0, stroke: '#1fae78', 'stroke-width': 1.5, 'stroke-dasharray': '5 4' }), ...[-13, 13].map(cx => sv('circle', { cx, cy: 0, r: 5.5, fill: 'none', stroke: '#1fae78', 'stroke-width': 2 })));
    $('d-day').textContent = t('Tag ', 'Day ') + (i + 1);
  };
  show(); document.addEventListener('languagechange', show);
  if (!calm.matches) whileVisible($('d-fix'), () => { const id = setInterval(() => { i = (i + 1) % POSES.length; show(); }, 850); return () => clearInterval(id); });
}

// ---------- Rust Painter: the real stroke plan of the program, replayed ----------
async function rustpainter() {
  const plan = await fetch('home/fox.json').then(r => r.json()), canvas = $('p-demo'), k = 6; canvas.width = plan.w * k; canvas.height = plan.h * k;
  const c = canvas.getContext('2d'), dots = plan.strokes.map(([color, ...p]) => { // every stroke as a list of dots
    const out = [[p[0], p[1]]]; let [x, y] = p;
    for (let i = 2; i < p.length; i += 2) { const n = Math.max(Math.abs(p[i] - x), Math.abs(p[i + 1] - y)); for (let j = 1; j <= n; j++) out.push([x + Math.round((p[i] - x) * j / n), y + Math.round((p[i + 1] - y) * j / n)]); x = p[i]; y = p[i + 1]; }
    return { color: plan.colors[color], out };
  });
  const total = dots.reduce((n, d) => n + d.out.length, 0);
  let s = 0, d = 0, done = 0, rest = 0;
  const info = () => { $('p-info').textContent = t(`Strich ${Math.min(s + 1, dots.length)} von ${dots.length}`, `Stroke ${Math.min(s + 1, dots.length)} of ${dots.length}`); $('p-bar').style.transform = `scaleX(${done / total})`; };
  const put = n => { while (n-- > 0 && s < dots.length) { const q = dots[s]; c.fillStyle = q.color; c.fillRect(q.out[d][0] * k, q.out[d][1] * k, k, k); done++; if (++d >= q.out.length) { d = 0; s++; } } };
  document.addEventListener('languagechange', info);
  if (calm.matches) { put(total); info(); return; }
  let debt = 0;
  whileVisible(canvas, () => loop(dt => {
    if (s >= dots.length) { rest += dt; if (rest > 4000) { c.clearRect(0, 0, canvas.width, canvas.height); s = d = done = rest = 0; } return; }
    debt += dt * total / 15000; const n = Math.floor(debt); debt -= n; put(n); info();
  }));
}

export function start() { refbacker(); golemage(); blokopad(); dailyface(); rustpainter().catch(console.warn); }
