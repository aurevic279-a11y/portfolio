// Read-only data endpoint for the paper-trading page.
//
// The trading server is a tiny free-tier VM (1 GB RAM) and its raw state is ~850 KB of JSON.
// This function fetches that once, keeps only what the page shows (a few KB)
// and lets the CDN cache the answer. However many people watch the page, each CDN region asks
// the server at most once per cache period.
//
// GET /api/live?part=strategies | gold | price

const TTL = { strategies: 60, gold: 60, price: 5 }; // seconds in the CDN cache
const SOURCE = { strategies: '/api/state', gold: '/api/gold', price: '/api/gold-live' };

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
    list: all.map(({ a, group }) => ({
      id: a.id, group, tf: /^\d+[mhd]$/.test(a.tf) ? a.tf : a.tf === '5 мин' ? '5m' : a.tf === '1 час' ? '1h' : null,
      active: !a.paused, since: a.since, lev: a.leverage,
      eq: round(a.equity), ret: round(a.ret, 4), dd: round(a.maxDD, 4),
      n: a.trades, win: round(a.winrate, 3), open: a.positions.length, liq: a.liqs, fees: round(a.fees),
      curve: thin(a.equityHist || [], 40).map(p => Math.round(p[1])),
    })),
    trades: all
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
const BARS = 120;

export function trimGold(g) {
  const v = g.view, m = v.modes.ta;
  const tail = a => a.slice(-BARS).map(x => round(x));
  const level = l => ({ p: l.p, half: l.half, str: l.str, touches: l.touches });
  const bot = (a, mode) => ({
    eq: round(a.equity), ret: round(a.ret, 4), dd: round(a.maxDD, 4), n: a.trades, win: round(a.winrate, 3),
    since: a.since, score: mode.score,
    pos: a.positions.map(p => ({ side: p.side, entry: round(p.entry), stop: round(p.stop), tp: round(p.tp) })),
    curve: thin(a.equityHist || [], 60).map(p => Math.round(p[1])),
  });
  const hits = f => ({ rate: f.main, chance: f.base, err: f.err, n: f.n });
  return {
    at: g.updated, ok: g.status === 'работает', px: v.px,
    bars: v.bars.slice(-BARS).map(b => b.map(x => round(x))), ema20: tail(v.e20), ema50: tail(v.e50),
    sup: v.sup.filter(l => l.p < v.px).slice(0, 3).map(level), res: v.res.filter(l => l.p > v.px).slice(0, 3).map(level),
    range: v.cone, // price corridor in 6/12/24/48 hours: [p10, p25, p50, p75, p90]
    call: { side: m.sc.side, total: m.sc.total, target: m.sc.tgt, invalid: m.sc.inv, byTf: m.sc.dirs, weak: !!m.sc.weak },
    factors: m.reasons.filter(r => FACTORS[r.name]).map(r => ({ k: FACTORS[r.name], v: r.v })),
    hit: { all: hits(g.fc.ta.all), d90: hits(g.fc.ta.d90), from: g.fc.from },
    bots: { ta: bot(g.acc.ta, v.modes.ta), plus: bot(g.acc.plus, v.modes.plus) },
  };
}

export function trimPrice(p) {
  if (!Number.isFinite(p.px)) throw new Error('no price');
  return { at: p.t, px: p.px, ch24: p.ch24, hi24: p.hi24, lo24: p.lo24, bots: { ta: round(p.acc.ta.eq), plus: round(p.acc.plus.eq) } };
}

const TRIM = { strategies: trimStrategies, gold: trimGold, price: trimPrice };

const json = (body, status, cache) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', ...cache },
});

export async function GET(request) {
  const part = new URL(request.url, 'http://localhost').searchParams.get('part');
  if (!Object.hasOwn(TTL, part)) return json({ error: 'unknown part' }, 400, { 'Cache-Control': 'no-store' });
  try {
    const res = await fetch(process.env.TRADER_ORIGIN + SOURCE[part], { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error('server answered ' + res.status);
    const ttl = TTL[part];
    return json(TRIM[part](await res.json()), 200, {
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Vercel-CDN-Cache-Control': `max-age=${ttl}, stale-while-revalidate=${ttl * 2}, stale-if-error=86400`,
    });
  } catch (e) {
    console.error(part, e);
    // Errors are cached briefly too, so a server that is down is not hammered with retries.
    return json({ error: 'source unavailable' }, 502, { 'Cache-Control': 'no-store', 'Vercel-CDN-Cache-Control': 'max-age=10' });
  }
}
