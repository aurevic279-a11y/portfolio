// Shows the source code of the projects on this site.
import { $, el } from '../home/util.js';

const PROJECTS = {
  'rust-painter': { name: 'Rust Painter', about: 'Python program that paints pictures by controlling the mouse. The planner is in build_plan, the repair pass in find_missed.', base: '/source/rust-painter/', files: ['RustPainter.py', 'README.md'] },
  'arc-deals': { name: 'ARC-Deals', about: 'Node.js bot without external packages. It reads the market, calculates real prices and reports good offers. The comments are in Russian.', base: '/source/arc-deals/', files: ['deals.js', 'README.md'] },
  'golem-age': { name: 'GolemAge', about: 'The game consists of 48 JavaScript modules. These are the most interesting ones; the comments are in Russian.', base: '/golem-age/js/', files: ['net.js', 'world.js', 'golems.js', 'logistics.js', 'power.js', 'research.js', 'factions.js', 'combat.js', 'sprites3d.js', 'save.js'] },
  blokopad: { name: 'Blokopad', about: 'The whole game is one HTML file, including the online duel.', base: '/blokopad/', files: ['index.html'] },
  dailyface: { name: 'DailyFace', about: 'Python and OpenCV. The alignment by the eyes is the function align in common.py.', base: '/dailyface/', files: ['common.py', 'daily_selfie.py', 'make_timelapse.py', 'i18n.py', 'tests/test_dailyface.py', 'README.md'] },
  portfolio: { name: 'This site', about: 'The live parts of this portfolio, written without a framework.', base: '/', files: ['home/arc.js', 'home/trader.js', 'home/demos.js', 'trading/forecast.js', 'trading/machine.js', 'trading/replay.js', 'api/live.js'] },
};
const WORDS = { js: 'async await break case catch class const continue default delete do else export extends false finally for from function if import in instanceof let new null of return static super switch this throw true try typeof undefined var void while yield', py: 'and as assert async await break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return self True try while with yield' };

const id = new URLSearchParams(location.search).get('p'), key = Object.hasOwn(PROJECTS, id) ? id : 'rust-painter', p = PROJECTS[key];
document.title = `${p.name}: source code`; $('title').textContent = p.name; $('about').textContent = p.about;
$('projects').replaceChildren(...Object.entries(PROJECTS).map(([k, x]) => el('a', { href: '?p=' + k, 'aria-current': k === key ? 'page' : null }, x.name)));

// A small highlighter: comments, texts, numbers and keywords. Everything is inserted as text, never as HTML.
function paint(text, type) {
  const py = type === 'py', words = new Set((WORDS[type] || '').split(' '));
  const re = py ? /("""[\s\S]*?"""|'''[\s\S]*?''')|(#[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\b(\d[\w.]*)\b|([A-Za-z_]\w*)/g : /(\/\*[\s\S]*?\*\/)|((?<!:)\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|\b(\d[\w.]*)\b|([A-Za-z_$][\w$]*)/g;
  const lines = [[]], put = (s, cls) => s.split('\n').forEach((part, i) => { if (i) lines.push([]); if (part) lines.at(-1).push(cls ? el('span', { class: cls }, part) : part); });
  if (!WORDS[type]) put(text); else {
    let last = 0;
    for (const m of text.matchAll(re)) { if (m.index > last) put(text.slice(last, m.index)); put(m[0], m[1] ? (py ? 's' : 'c') : m[2] ? 'c' : m[3] ? 's' : m[4] ? 'n' : words.has(m[0]) ? 'k' : null); last = m.index + m[0].length; }
    put(text.slice(last));
  }
  return lines.map((l, i) => el('div', { 'data-n': i + 1 }, l));
}

async function open(file) {
  for (const b of $('files').children) b.setAttribute('aria-pressed', b.dataset.f === file);
  $('info').textContent = 'Loading…';
  try {
    const r = await fetch(p.base + file); if (!r.ok) throw new Error('HTTP ' + r.status);
    const text = (await r.text()).replace(/\r/g, '').trimEnd(), type = { py: 'py', js: 'js', html: 'js' }[file.split('.').pop()];
    $('code').replaceChildren(...paint(text, type)); $('code').scrollTop = 0;
    $('info').textContent = `${file}, ${text.split('\n').length.toLocaleString('en-US')} lines`;
  } catch (e) { console.warn(e); $('code').replaceChildren(); $('info').textContent = `${file} could not be loaded. Please try again later.`; }
}
$('files').replaceChildren(...p.files.map(f => el('button', { type: 'button', 'data-f': f, 'aria-pressed': 'false' }, f)));
$('files').addEventListener('click', e => { const f = e.target.dataset.f; if (f) open(f); });
open(p.files[0]);
