// Read-only data endpoint for the paper-trading page.
//
// The trading server is a tiny free-tier VM (1 GB RAM) and its raw state is ~850 KB of JSON.
// This function fetches that once, keeps only what the page shows (a few KB)
// and lets the CDN cache the answer. However many people watch the page, each CDN region asks
// the server at most once per cache period.
//
// GET /api/live?part=strategies | gold | price | proof | history

const TTL = { strategies: 60, gold: 60, price: 5, proof: 3600, history: 1800 }; // seconds in the CDN cache
const SOURCE = { strategies: '/api/state', gold: '/api/gold', price: '/api/gold-live', proof: '/api/gold-arch', history: '/api/gold-arch' };

const round = (v, d = 2) => (Number.isFinite(v) ? +v.toFixed(d) : null);

// Keep the shape of a curve with far fewer points (first and last point always stay).
export function thin(points, max) {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]);
}

const EXIT = { 'стоп': 'stop', 'подтянутый стоп': 'trailing stop', 'цель': 'target', 'сигнал': 'signal', 'время': 'time limit', 'ликвидация': 'liquidation', 'половина на 1R': 'half closed' };

const GROUPS = { accounts: 'classic', events: 'news', regime: 'regime', farb: 'neutral', xs: 'neutral', smart: 'neutral' };
const KINDS = { scalp: 'scalp', smart: 'crowd', trap: 'crowd', psy: 'crowd' };

export function trimStrategies(s) {
  const all = [];
  const take = (list, group) => { for (const a of list || []) all.push({ a, group: group(a) }); };
  take(s.accounts, a => (a.id === 'carry' ? 'neutral' : 'classic'));
  take(s.scalp?.accounts, a => KINDS[a.kind] || 'scalp');
  for (const key of ['events', 'regime', 'farb', 'xs', 'smart']) take(s[key]?.accounts, () => GROUPS[key]);

  return {
    at: s.now || Date.now(),
    started: s.started,
    ok: s.status === 'работает',
    start: s.config.startBalance,
    off: all.filter(({ a }) => a.paused).length, // tested earlier and switched off; only their number is published
    list: all.filter(({ a }) => !a.paused).map(({ a, group }) => ({
      id: a.id, group, tf: /^\d+[mhd]$/.test(a.tf) ? a.tf : a.tf === '5 мин' ? '5m' : a.tf === '1 час' ? '1h' : null,
      since: a.since, lev: a.leverage,
      eq: round(a.equity), ret: round(a.ret, 4), dd: round(a.maxDD, 4),
      n: a.trades, win: round(a.winrate, 3), open: a.positions.length, liq: a.liqs, fees: round(a.fees),
      curve: thin(a.equityHist || [], 40).map(p => Math.round(p[1])),
    })),
    trades: all
      .filter(({ a }) => !a.paused)
      .flatMap(({ a }) => (a.recent || []).map(t => ({
        id: a.id, sym: t.sym.split(' ')[0].replace(/USDT$/, ''), side: t.side, pnl: round(t.pnl), at: t.closeTime, exit: EXIT[t.reason] || 'rule',
      })))
      .sort((x, y) => y.at - x.at)
      .slice(0, 12),
  };
}

const FACTORS = {
  'Фундаментал': 'macro', 'Психология': 'crowd', 'Фигуры': 'patterns', 'Структура волн': 'swings',
  'Направление за 5 и 30 дней': 'direction', 'Ближайшие уровни': 'levels', 'Линии тренда': 'trendlines',
  'Перегрев (RSI)': 'rsi', 'Последняя свеча': 'candle', 'MACD': 'macd', 'Тренд EMA 20/50': 'ema',
};
const FIGURES = {
  'Двойная вершина': 'double_top', 'Двойное дно': 'double_bottom', 'Голова и плечи': 'head_shoulders', 'Перевёрнутая голова и плечи': 'inverse_head_shoulders',
  'Восходящий треугольник': 'triangle', 'Нисходящий треугольник': 'triangle', 'Симметричный треугольник': 'triangle', 'Восходящий клин': 'wedge', 'Нисходящий клин': 'wedge', 'Бычий флаг': 'flag', 'Медвежий флаг': 'flag',
};
const BARS = 320;

// Trend lines and chart patterns, for the live chart and for earlier forecasts
const line = l => ({ t1: l.t1, pts: l.pts || [], now: l.now, perH: round(l.perH, 5), touch: l.touch });
const figure = f => ({ k: FIGURES[f.name], dir: f.dir, pts: f.pts, edges: f.lines });

export function trimGold(g) {
  const v = g.view, m = v.modes.ta;
  const tail = a => a.slice(-BARS).map(x => round(x));
  const level = l => ({ p: l.p, half: l.half, str: l.str, touches: l.touches });
  const f = g.ctx.fund, strongest = g.bt.lv[5];
  return {
    at: g.updated, ok: g.status === 'работает', px: v.px, ft: v.ft, // ft: full hour the forecast starts from
    bars: v.bars.slice(-BARS).map(b => b.map(x => round(x))), ema20: tail(v.e20), ema50: tail(v.e50), macd: tail(v.macd), sig: tail(v.sig), rsi: v.rsi,
    lines: v.lines.map(line), figs: v.figs.filter(f => FIGURES[f.name]).map(figure),
    sup: v.sup.filter(l => l.p < v.px).slice(0, 3).map(level), res: v.res.filter(l => l.p > v.px).slice(0, 3).map(level),
    range: v.cone, // price corridor in 6/12/24/48 hours: [p10, p25, p50, p75, p90]
    call: { side: m.sc.side, total: m.sc.total, target: m.sc.tgt, invalid: m.sc.inv, byTf: m.sc.dirs, weak: !!m.sc.weak, main: m.sc.main }, // main: expected path as [hours, price]
    factors: m.reasons.filter(r => FACTORS[r.name]).map(r => ({ k: FACTORS[r.name], v: r.v })),
    macro: { real: round(f.real), rate: round(f.ff), eur: round(f.eur, 4), eur20: round(f.eur20, 4), cpi: round(f.cpi, 4), news: round(g.ctx.news?.score) }, // US real yield, Fed rate, EUR/USD, inflation, news mood
    crowd: { long: round(g.ctx.psy.crowd, 3) },
    // Results of the tests on past data
    levels: { hit: strongest[1], n: strongest[0], from: g.bt.from }, // strongest support and resistance levels that held
    direction: { rate: g.fc.ta.all.main, chance: g.fc.ta.all.base, n: g.fc.ta.all.n, from: g.fc.from },
  };
}

export function trimPrice(p) {
  if (!Number.isFinite(p.px)) throw new Error('no price');
  return { at: p.t, px: p.px, ch24: p.ch24, hi24: p.hi24, lo24: p.lo24 };
}

// How often the price stayed inside the range that was predicted 24 hours earlier
export function trimProof({ list }) {
  const done = list.filter(x => typeof x.o?.in24 === 'boolean');
  const days = new Map(); // all forecasts of a day (one every 4 hours) count
  for (const x of done) { const k = new Date(x.t).toISOString().slice(0, 10), d = days.get(k) || { t: x.t, hit: 0, n: 0 }; d.n++; d.hit += x.o.in24; days.set(k, d); }
  return {
    at: Date.now(), from: done[0].t, hit: done.filter(x => x.o.in24).length, n: done.length,
    days: [...days.values()].slice(-30),
  };
}

// The forecasts of the last days with everything the program saw at that time. Three requests at once, to go easy on the server.
export async function trimHistory({ list }, get) {
  const todo = list.slice(-36).map(x => x.t), out = [];
  const zone = z => ({ p: z.p, half: z.half });
  await Promise.all([1, 2, 3].map(async () => {
    for (let t; (t = todo.shift()); ) {
      const { rec: r } = await get('/api/gold-arch?t=' + t), m = r.m.ta, goal = (m.main || []).findIndex(q => q[1] === m.tgt);
      if (r.cone && m.main) out.push({ t, px: r.px, sup: r.sup.slice(0, 2).map(zone), res: r.res.slice(0, 2).map(zone), lines: r.lines.map(line), figs: r.figs.filter(f => FIGURES[f.name]).map(figure), cone: r.cone, call: { side: m.side, target: m.tgt, byTf: m.dirs, main: goal > 0 ? m.main.slice(0, goal + 1) : m.main } });
    }
  }));
  return { at: Date.now(), list: out.sort((a, b) => a.t - b.t) };
}

const TRIM = { strategies: trimStrategies, gold: trimGold, price: trimPrice, proof: trimProof, history: trimHistory };

const json = (body, status, cache) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', ...cache },
});

export async function GET(request) {
  const part = new URL(request.url, 'http://localhost').searchParams.get('part');
  if (!Object.hasOwn(TTL, part)) return json({ error: 'unknown part' }, 400, { 'Cache-Control': 'no-store' });
  try {
    const get = async path => {
      const res = await fetch(process.env.TRADER_ORIGIN + path, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error('server answered ' + res.status);
      return res.json();
    };
    const ttl = TTL[part];
    return json(await TRIM[part](await get(SOURCE[part]), get), 200, {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vercel-CDN-Cache-Control': `max-age=${ttl}, stale-while-revalidate=${ttl * 2}, stale-if-error=86400`,
    });
  } catch (e) {
    console.error(part, e);
    // Errors are cached briefly too, so a server that is down is not hammered with retries.
    return json({ error: 'source unavailable' }, 502, { 'Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'max-age=10' });
  }
}
