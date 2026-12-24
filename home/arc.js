// The latest deals of the ARC-Deals bot; the list unfolds in place.
import { loadFeed } from '../arc-deals/source.js';
import { $, el, t, german, num, percent, ago, calm, whileVisible, every } from './util.js';

const SHORT = 4, LONG = 14;
let feed = null, online = false, open = false, known = null;
const key = d => d.at + d.id;
// "10× Steel Spring (~105 seeds)" comes in English from the bot
const pay = s => (german() ? s.replace(/(\d),(\d{3})/g, '$1.$2').replace(/seeds/g, 'Seeds') : s);

async function load() {
  const next = await loadFeed();
  online = !!next;
  if (next) feed = next;
  else if (!feed) feed = await fetch('arc-deals/snapshot.json').then(r => r.json()).catch(() => null);
  if (feed) draw(true);
}

function row(d, i, enter) {
  const order = d.kind === 'order';
  return el('div', { class: 'a-row' + (known && !known.has(key(d)) ? ' new' : enter ? ' in' : ''), '--i': Math.max(0, i) },
    el('time', { datetime: new Date(d.at).toISOString() }, ago(d.at)),
    el('div', {}, el('h3', {}, d.item), el('p', {}, order
      ? t(`Käufer zahlt ${pay(d.pay)}, üblich sind ${num(d.market)}`, `Buyer pays ${pay(d.pay)}, usual price ${num(d.market)}`)
      : t(`Kostet ${pay(d.pay)}, wert ${num(d.market)} Seeds`, `Costs ${pay(d.pay)}, worth ${num(d.market)} seeds`))),
    el('b', {}, percent(d.gain)));
}

function draw(refresh) {
  const box = $('a-list'), before = box.offsetHeight, had = box.children.length, L = feed.deals.slice(0, open ? LONG : SHORT);
  const fresh = online && Date.now() - feed.at < 40 * 60_000, s = feed.scan;
  $('a-live').replaceChildren(el('i', { class: 'dot' + (fresh ? '' : ' off') }), fresh ? 'Live' : t('Stand ', 'Data from ') + new Date(feed.at).toLocaleString(t('de-DE', 'en-GB'), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }));
  $('toc-arc').className = 'dot' + (fresh ? '' : ' off');
  $('a-scan').textContent = t(`Letzter Marktscan ${ago(s.at)}: ${num(s.sells + s.buys)} Angebote`, `Last market scan ${ago(s.at)}: ${num(s.sells + s.buys)} offers`);
  $('a-day').textContent = t(`${num(feed.checkedDay)} Angebote in 24 Stunden gelesen`, `${num(feed.checkedDay)} offers read in 24 hours`);
  box.replaceChildren(...L.map((d, i) => row(d, had && !refresh ? i - had : i, !had || (!refresh && i >= had))));
  const after = box.offsetHeight;
  if (had && before !== after && !calm.matches) box.animate([{ height: before + 'px' }, { height: after + 'px' }], { duration: 600, easing: 'cubic-bezier(.2, .75, .25, 1)' });
  known = new Set(feed.deals.map(key));
  const b = $('a-more'); b.hidden = false; b.setAttribute('aria-expanded', open);
  b.textContent = open ? t('Weniger anzeigen', 'Show fewer') : t('Mehr Funde anzeigen', 'Show more finds');
}

export function start() {
  whileVisible($('arc'), () => every(150_000, load)); // 24 requests per hour, GitHub allows 60
  $('a-more').addEventListener('click', () => { open = !open; draw(false); });
  document.addEventListener('languagechange', () => feed && draw(true));
}
