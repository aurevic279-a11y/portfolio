// Reads the feed that the ARC-Deals bot publishes to GitHub. No server of mine is contacted.
const REPO = 'aurevic279-a11y/arc-deals-feed';
const SOURCES = [
  { url: `https://api.github.com/repos/${REPO}/contents/feed.json`, headers: { Accept: 'application/vnd.github.raw+json' } }, // fresh, but 60 requests per hour and visitor
  { url: `https://raw.githubusercontent.com/${REPO}/main/feed.json` }, // fallback, up to 5 minutes old
];
const EVERY = 90_000; // 40 requests per hour, and only while the tab is visible

const KIND = { top: 'Buy now', good: 'Good', barter: 'Barter', order: 'Buyer pays more' };
const $ = id => document.getElementById(id);
const el = (tag, attrs, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) if (v != null) n.setAttribute(k, v);
  n.append(...kids.flat().filter(k => k != null && k !== false && k !== '')); // strings become text nodes, never HTML
  return n;
};
const sv = (tag, attrs, text) => {
  const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (text != null) n.textContent = text;
  return n;
};
const num = v => Math.round(v).toLocaleString('en-US');
const clock = t => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
const span = ms => { const m = Math.max(1, Math.round(ms / 60_000)); return m < 60 ? m + ' min' : m < 1440 ? Math.round(m / 60) + ' h' : Math.round(m / 1440) + ' d'; };
const dayKey = t => new Date(t).toLocaleDateString('en-CA');
const dayName = t => (dayKey(t) === dayKey(Date.now()) ? 'Today' : dayKey(t) === dayKey(Date.now() - 864e5) ? 'Yesterday' : new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));
const keyOf = d => d.at + d.id;

let data = null, online = false, known = null;
const view = { kind: '', text: '' };

async function load() {
  for (const s of SOURCES) {
    try {
      const r = await fetch(s.url, { headers: s.headers, cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const next = await r.json();
      online = true;
      if (!data || next.at > data.at) { data = next; render(); }
      return status();
    } catch (e) { console.warn(s.url, e.message); }
  }
  online = false; status();
}

function status() {
  if (!data) return;
  const fresh = online && Date.now() - data.at < 40 * 60_000; // the bot reports about every 10 minutes
  $('live').className = 'live ' + (fresh ? 'on' : 'off');
  $('live').lastElementChild.textContent = fresh ? `Live, scanned ${span(Date.now() - data.scan.at)} ago`
    : 'Offline, data from ' + new Date(data.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function render() { tiles(); list(); days(); }

function tiles() {
  const s = data.scan, day = data.deals.filter(d => d.at > data.at - 864e5), best = [...data.deals.filter(d => d.at > data.at - 7 * 864e5)].sort((a, b) => b.profit - a.profit)[0];
  const tile = (label, value, note) => el('div', { class: 'tile' }, el('span', { class: 'label' }, label), el('strong', {}, value), el('small', {}, note));
  $('tiles').replaceChildren(
    tile('Last market scan', clock(s.at), `${num(s.sells + s.buys)} offers read`),
    tile('Offers read in 24 hours', num(data.checkedDay), `in ${data.scansDay} full scans`),
    tile('Deals found in 24 hours', num(day.length), 'after all filters'),
    best ? tile('Best deal this week', `+${num(best.profit)} seeds`, best.item) : tile('Best deal this week', '–', 'nothing found yet'),
  );
}

function row(d) {
  const order = d.kind === 'order', isNew = known && !known.has(keyOf(d));
  const state = d.gone ? el('span', { class: 'state' }, `Gone after ${span(d.gone - d.at)}`) : d.open ? el('span', { class: 'state open' }, 'Still available') : null;
  const facts = [
    d.perDay && `${num(d.perDay)} sold per day`,
    d.hours && `resells in about ${d.hours < 48 ? d.hours + ' h' : Math.round(d.hours / 24) + ' days'}`,
    d.trend > 0 ? 'price rising' : d.trend < 0 && 'price falling',
    d.buyer && 'buyer already waiting',
    d.owned === true ? 'item is in my stash' : null,
    d.condition && 'buyer has extra conditions',
  ].filter(Boolean).join(' · ');
  return el('article', { class: 'deal' + (d.gone ? ' gone' : '') + (isNew ? ' new' : '') },
    el('time', { datetime: new Date(d.at).toISOString() }, clock(d.at)),
    el('div', {},
      el('h3', {}, el('span', { class: 'kind ' + d.kind }, KIND[d.kind]), el('a', { href: 'https://metaforge.app/arc-raiders/market?item_id=' + encodeURIComponent(d.id), target: '_blank', rel: 'noopener noreferrer' }, d.item), ' ',
        el('small', {}, [d.qty > 1 && `× ${d.qty}`, d.rarity].filter(Boolean).join(' · '))),
      el('p', {}, order ? 'Buyer pays ' : 'Costs ', el('b', {}, d.pay), order ? ', usual price ' : ', worth ', el('b', {}, `${num(d.market)} seeds`)),
      el('p', { class: 'meta' }, facts),
      el('p', { class: 'meta' }, [`${order ? 'Buyer' : 'Seller'} ${d.who || 'unknown'}`, d.rating != null && `${Math.round(d.rating)}% positive (${num(d.ratings)})`].filter(Boolean).join(', '), state && ' · ', state)),
    el('div', { class: 'gain' }, el('strong', {}, `+${num(d.gain)}%`), el('span', {}, `+${num(d.profit)} seeds`)));
}

function list() {
  const text = view.text.trim().toLowerCase(), L = data.deals.filter(d => (!view.kind || d.kind === view.kind) && (!text || d.item.toLowerCase().includes(text)));
  const out = [], perDay = {};
  for (const d of L) perDay[dayKey(d.at)] = (perDay[dayKey(d.at)] || 0) + 1;
  let last = '';
  for (const d of L) {
    const k = dayKey(d.at);
    if (k !== last) { out.push(el('div', { class: 'day' }, el('span', {}, dayName(d.at)), el('span', {}, `${perDay[k]} ${perDay[k] === 1 ? 'deal' : 'deals'}`))); last = k; }
    out.push(row(d));
  }
  const box = $('feed'), top = box.scrollTop, height = box.scrollHeight;
  box.replaceChildren(...(out.length ? out : [el('p', { class: 'empty' }, 'No deal matches this search.')]));
  if (top > 0) box.scrollTop = top + (known ? box.scrollHeight - height : 0); // new deals on top must not move what you are reading
  $('count').textContent = `${L.length} ${L.length === 1 ? 'deal' : 'deals'}`;
  known = new Set(data.deals.map(keyOf));
}

function days() {
  // The oldest day in the feed is cut off, so it is left out.
  const box = $('days'), W = box.clientWidth - 24, H = 170, n = W < 520 ? 7 : 12, count = {};
  for (const d of data.deals) count[dayKey(d.at)] = (count[dayKey(d.at)] || 0) + 1;
  const first = data.deals.length ? dayKey(data.deals.at(-1).at) : '', L = [];
  for (let i = n - 1; i >= 0; i--) { const t = data.at - i * 864e5, k = dayKey(t); if (k > first) L.push({ t, v: count[k] || 0, today: i === 0 }); }
  const max = Math.max(1, ...L.map(d => d.v)), slot = W / Math.max(1, L.length), w = Math.min(56, slot - 8), base = H - 28;
  const svg = sv('svg', { height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Deals per day: ' + L.map(d => `${dayName(d.t)} ${d.v}`).join(', ') });
  svg.append(sv('line', { x1: 0, x2: W, y1: base, y2: base, stroke: 'var(--line)' }));
  L.forEach((d, i) => {
    const h = d.v / max * (base - 26), x = i * slot + (slot - w) / 2, r = Math.min(4, h);
    if (h > 0) svg.append(sv('path', { d: `M${x} ${base}V${base - h + r}Q${x} ${base - h} ${x + r} ${base - h}H${x + w - r}Q${x + w} ${base - h} ${x + w} ${base - h + r}V${base}Z`, fill: 'var(--accent)', opacity: d.today ? 0.5 : 1 }));
    svg.append(sv('text', { x: x + w / 2, y: base - h - 8, 'text-anchor': 'middle', class: 'n' }, d.v), sv('text', { x: x + w / 2, y: H - 8, 'text-anchor': 'middle' }, d.today ? 'Today' : new Date(d.t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })));
  });
  box.replaceChildren(svg);
}

$('filter').addEventListener('click', e => {
  if (e.target.dataset.f == null) return;
  view.kind = e.target.dataset.f;
  for (const b of $('filter').children) b.setAttribute('aria-pressed', b === e.target);
  $('feed').scrollTop = 0; if (data) list();
});
$('search').addEventListener('input', e => { view.text = e.target.value; $('feed').scrollTop = 0; if (data) list(); });
let resize; addEventListener('resize', () => { clearTimeout(resize); resize = setTimeout(() => data && days(), 150); });

let last = 0;
function tick() {
  if (document.hidden) return;
  if (Date.now() - last >= EVERY) { last = Date.now(); load(); }
  status();
}
// Until the feed answers, show the last saved state, marked with its date.
fetch('snapshot.json').then(r => r.json()).then(s => { if (!data) { data = s; render(); status(); } }).catch(() => {}).finally(tick);
setInterval(tick, 5000);
document.addEventListener('visibilitychange', tick);
