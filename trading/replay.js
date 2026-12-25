// Replays past gold forecasts: the price so far, the range the bot predicted, and where the price really went.
import { loop, sharp, calm, whileVisible } from '../home/util.js';

const T = { before: 900, cone: 800, after: 3000, hold: 2300 };
const ease = x => 1 - (1 - x) ** 3;

// items: [{ t, px, before: [closes], after: [closes], cone: { 6: [5], 12: [5], 24: [5] }, ok }]
// words: () => ({ now, later }), onChange(item, index, finished)
export function replay(canvas, items, { height, words, onChange }) {
  let W = 0, c, col, i = items.length - 1, time = 0, told = false;
  const size = () => {
    W = canvas.clientWidth; c = sharp(canvas, W, height);
    const s = getComputedStyle(canvas), v = n => s.getPropertyValue(n).trim();
    col = { ink: v('--ink'), muted: v('--muted'), line: v('--line'), card: v('--card'), range: v('--p') || v('--accent'), ok: v('--pos'), no: v('--neg') };
  };
  const go = k => { i = (k + items.length) % items.length; time = 0; told = false; onChange(items[i], i, false); };

  function draw() {
    const f = items[i], n = f.before.length, m = f.after.length, steps = [[0, [f.px, f.px, f.px, f.px, f.px]], ...[6, 12, 24].map(h => [h, f.cone[h]])];
    const all = [...f.before, ...f.after, f.cone[24][0], f.cone[24][4]], lo0 = Math.min(...all), hi0 = Math.max(...all), pad = (hi0 - lo0) * .08, lo = lo0 - pad, hi = hi0 + pad;
    const top = 22, bottom = 8, X = h => 8 + (h + n - 1) / (n - 1 + 24) * (W - 34), Y = p => top + (hi - p) / (hi - lo) * (height - top - bottom);
    const part = (from, len) => Math.max(0, Math.min(1, (time - from) / len)), a = ease(part(0, T.before)), b = ease(part(T.before, T.cone)), d = part(T.before + T.cone, T.after);
    c.clearRect(0, 0, W, height);
    // the moment of the forecast
    c.strokeStyle = col.line; c.lineWidth = 1; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(X(0), top - 6); c.lineTo(X(0), height); c.stroke(); c.setLineDash([]);
    c.fillStyle = col.muted; c.font = '12px "Segoe UI", system-ui, sans-serif'; const w = words(); c.textAlign = 'center'; c.fillText(w.now, X(0), 12); c.textAlign = 'right'; c.fillText(w.later, W - 4, 12);
    // predicted range, opening from left to right
    if (b > 0) {
      c.save(); c.beginPath(); c.rect(X(0), 0, (X(24) - X(0)) * b + 1, height); c.clip();
      for (const [l, u, o] of [[0, 4, .2], [1, 3, .22]]) { c.globalAlpha = o; c.fillStyle = col.range; c.beginPath(); steps.forEach(([h, q], k) => c[k ? 'lineTo' : 'moveTo'](X(h), Y(q[u]))); [...steps].reverse().forEach(([h, q]) => c.lineTo(X(h), Y(q[l]))); c.fill(); }
      c.globalAlpha = .9; c.strokeStyle = col.range; c.lineWidth = 1.5; for (const k of [0, 4]) { c.beginPath(); steps.forEach(([h, q], j) => c[j ? 'lineTo' : 'moveTo'](X(h), Y(q[k]))); c.stroke(); }
      c.restore(); c.globalAlpha = 1;
    }
    const line = (pts, share, color) => { // draws the first part of a line and returns its end
      const end = share * (pts.length - 1), k = Math.floor(end), r = end - k; let x = pts[0][0], y = pts[0][1];
      c.strokeStyle = color; c.lineWidth = 2.2; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x, y);
      for (let j = 1; j <= k; j++) { [x, y] = pts[j]; c.lineTo(x, y); }
      if (r > 0 && pts[k + 1]) { x += (pts[k + 1][0] - x) * r; y += (pts[k + 1][1] - y) * r; c.lineTo(x, y); }
      c.stroke(); return [x, y];
    };
    let tip = line(f.before.map((p, k) => [X(k - n + 1), Y(p)]), a, col.muted), dot = col.muted;
    if (d > 0) { const done = d >= 1; dot = done ? (f.ok ? col.ok : col.no) : col.ink; tip = line([[X(0), Y(f.px)], ...f.after.map((p, k) => [X((k + 1) * 24 / m), Y(p)])], d, done ? dot : col.ink); }
    c.fillStyle = dot; c.beginPath(); c.arc(tip[0], tip[1], 4.5, 0, 7); c.fill();
    if (d >= 1) { const ring = part(T.before + T.cone + T.after, 700); c.globalAlpha = 1 - ring; c.strokeStyle = dot; c.lineWidth = 2.5; c.beginPath(); c.arc(tip[0], tip[1], 5 + ring * 18, 0, 7); c.stroke(); c.globalAlpha = 1; if (!told) { told = true; onChange(f, i, true); } }
  }

  new ResizeObserver(() => { if (canvas.clientWidth !== W) { size(); draw(); } }).observe(canvas);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { size(); draw(); });
  size(); go(items.length - 1);
  if (calm.matches) { time = 1e6; draw(); }
  else whileVisible(canvas, () => loop(dt => { time += dt; if (time > T.before + T.cone + T.after + T.hold) go(i - 1); draw(); }));
  return { show: k => { go(k); if (calm.matches) time = 1e6; draw(); }, redraw: () => { onChange(items[i], i, told); draw(); } };
}
