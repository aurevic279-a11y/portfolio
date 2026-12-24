// English names and one-line explanations for the strategies. The API sends only ids and numbers.
export const GROUPS = {
  classic: 'Classic trend & reversal', scalp: 'Scalping', crowd: 'Crowd psychology & traps',
  news: 'News & events', regime: 'Market regime', neutral: 'Market-neutral',
};

const TEXT = {
  ema: ['EMA 20/50 trend', 'Waits until the price turns and settles into a direction, rides along, and leaves when the averages cross back.'],
  donchian: ['Donchian breakout 20/10', 'Buys a new 20-bar high, shorts a new 20-bar low, betting that the move continues.'],
  rsi: ['RSI mean reversion', 'In a sideways market: buys after a sharp drop, sells after a sharp rise, aims for the middle.'],
  rsi2: ['RSI-2 pullback', 'The coin is rising overall but dropped for a few hours: buys that discount and exits on the bounce.'],
  squeeze: ['Bollinger squeeze', 'After a long quiet phase the price often jumps. Enters in the direction of the jump.'],
  turtle: ['Turtle 55/20', 'The famous 1980s “Turtle” rules: buy the 55-bar high and hold as long as the trend lives.'],
  supertrend: ['Supertrend', 'A line follows below a rising and above a falling price. When it flips, the position flips.'],
  macd: ['MACD with the trend', 'Buys when momentum returns after a pullback. Stop and target are fixed in advance.'],
  volbreak: ['Volume breakout', 'The price leaves its daily range on twice the usual volume, a sign that the move is real.'],
  trend: ['Daily SMA 20 trend', 'The simplest rule: long above the 20-day average, short below it. Very few trades.'],
  carry: ['Funding carry', 'Holds a coin and shorts it at the same time. The price cancels out, the funding fee remains.'],
  sc_pump: ['Pump rider', 'Jumps on a sudden move with huge volume and is out again within 30 minutes.'],
  sc_fade: ['Overheat fade', 'After +20% in a day the coin runs out of breath: shorts the pullback, or buys the rebound after −20%.'],
  sc_bounce: ['Range-edge bounce', 'In a calm market the price overshoots its usual range. Bets on the return to the middle.'],
  sc_trend: ['Trend scalp', 'Buys small dips in a steady trend and stays until the trend breaks.'],
  sx_trap: ['Crowd trap', 'Many traders place stops just behind an obvious level. Waits for the false breakout that triggers them, then trades the reversal.'],
  sx_crowd: ['Against the crowd', 'The price falls while most traders keep buying: shorts. The price rises while most short: buys.'],
  sx_book: ['Order book', 'Buyers near the price outweigh sellers two to one with a large order below: steps in front of it.'],
  sx_vp: ['Volume profile', 'When the price returns into the zone with most of the day’s volume, it often reaches the busiest price. That is the target.'],
  sx_mm: ['Market-maker footprints', 'Huge volume without price movement means somebody is quietly absorbing orders. Trades in that direction.'],
  sx_curve: ['Regression channel', 'Fits a trend line by regression and buys when the price bounces off the lower edge of a rising channel.'],
  tr_equal: ['Equal highs', 'Several highs at the same price attract stops. Waits until they are swept, then trades the reversal with the trend.'],
  tr_trend: ['Trap with the trend', 'The crowd trap, but stricter: only in the direction of the larger trend and only on liquid coins.'],
  tr_liq: ['Liquidation cascade', 'A sharp move with rising open interest brings in new money and tends to continue. Trades along with it.'],
  tr_liq_1h: ['Liquidation cascade, strongest only', 'The cascade idea on hourly candles, limited to the strongest cases with six times the usual volume.'],
  ps_capit: ['Capitulation', 'After a panic crash on huge volume nobody is left to sell. Buys the first recovery candle, and the mirror image after a greedy spike.'],
  ps_funding: ['Greed pays', 'When one side pays extreme funding to keep its positions, a small move is enough to force it out.'],
  ps_extreme: ['Everyone in one boat', 'If almost everybody is long, nobody is left to buy. Trades the cascade once the nearest low breaks.'],
  ev_listing: ['New listings', 'Reads exchange announcements and buys a coin as soon as a big exchange announces its listing.'],
  ev_macro: ['US macro events', 'On inflation data or a Fed decision, waits for the first minute and follows Bitcoin’s move.'],
  ev_news: ['Coin news, rule-based', 'Scans headlines for strong words such as “hack”, “lawsuit” or “ETF” and trades the reaction. No AI.'],
  ev_ainews: ['Coin news + AI', 'A language model decides whether a fresh headline will really move the price.'],
  ev_world: ['World politics + AI', 'A language model judges tariffs, wars and central-bank news and trades Bitcoin accordingly.'],
  ev_postlist: ['Post-listing short', 'New coins often rise on hype and then fade. Waits until the hype cools and shorts the break.'],
  rg_trend: ['Trend phase only', 'Detects the market phase of 15 large coins every hour and trades only those in a clear trend.'],
  rg_grid: ['Grid in flat markets', 'A ladder of buy and sell orders inside a sideways range. Closes when a trend starts.'],
  fa_arb: ['Cross-exchange funding arbitrage', 'Shorts a coin where funding is high and buys it where funding is low. Earns the difference.'],
  xs_mom: ['Cross-coin momentum', 'Every 3 days: buys the 5 strongest of 30 coins and shorts the 5 weakest in equal amounts.'],
  smart_g1: ['Majority vote', '28 signals vote on 30 coins. Buys the 10 with the most votes for “up”, shorts the 10 with the most for “down”.'],
  smart_g2: ['Majority vote ×2', 'The same votes with double the position size, so roughly double the gains and the losses.'],
};
const VARIANT = { half: 'takes half profit early', safe: 'cautious version' };

export function describe(id) {
  const [, core, variant] = /^(.*?)(?:_(half|safe))?$/.exec(id);
  const text = TEXT[core] || TEXT[core.replace(/_?(15m|1h|4h|1d)$/, '')];
  return {
    name: text ? text[0] : 'New strategy',
    text: text ? text[1] : 'Recently added to the test. The description follows.',
    variant: VARIANT[variant] || null,
  };
}

export const FACTORS = {
  macro: 'Dollar, interest rates, news', crowd: 'Trader positioning', patterns: 'Chart patterns', swings: 'Highs and lows',
  direction: 'Direction over 5 and 30 days', levels: 'Support and resistance', trendlines: 'Trend lines',
  rsi: 'Overheating (RSI)', candle: 'Last candle', macd: 'MACD', ema: 'EMA 20/50 trend',
};
