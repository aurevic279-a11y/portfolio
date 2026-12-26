import { $ } from './util.js';
import { start as trader } from './trader.js';
import { start as arc } from './arc.js';
import { start as demos } from './demos.js';
import { dots, terminal } from './ambient.js';

const root = document.documentElement;

// ---------- language ----------
const buttons = document.querySelectorAll('.langs button'), images = document.querySelectorAll('img[data-en]');
images.forEach(i => { i.dataset.de = i.alt; });
function show(lang) {
  root.lang = lang;
  document.title = (lang === 'en' ? 'Project portfolio' : 'Projektportfolio') + ' – Maksym Kobzar';
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  images.forEach(i => { i.alt = i.dataset[lang]; });
  document.dispatchEvent(new Event('languagechange'));
  mark();
}
buttons.forEach(b => b.addEventListener('click', () => { show(b.dataset.lang); try { localStorage.setItem('lang', b.dataset.lang); } catch { /* private mode */ } }));

// ---------- entrance and table of contents ----------
const blocks = [...document.querySelectorAll('.project')], links = new Map(blocks.map(b => [b, document.querySelector(`.toc a[href="#${b.id}"]`)]));
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target); } }), { threshold: 0, rootMargin: '0px 0px -12% 0px' });
document.querySelectorAll('.project, .extra').forEach(b => seen.observe(b));

let current = null;
function mark() {
  const atEnd = innerHeight + scrollY >= root.scrollHeight - 4;
  const now = atEnd ? blocks.at(-1) : blocks.findLast(b => b.getBoundingClientRect().top < innerHeight * .4) || blocks[0], a = links.get(now);
  if (now !== current) {
    current = now; links.forEach(l => l.removeAttribute('aria-current')); a.setAttribute('aria-current', 'true');
    const bar = a.parentElement; if (bar.scrollWidth > bar.clientWidth) bar.scrollTo({ left: a.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2, behavior: 'smooth' }); // phone: the bar follows
    document.body.style.setProperty('--glow', getComputedStyle(now).getPropertyValue('--p'));
  }
  $('mark').style.transform = `translateY(${a.offsetTop + (a.offsetHeight - 24) / 2}px)`;
}
let queued = false;
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; mark(); }); } }, { passive: true });
addEventListener('resize', mark);

dots(); terminal(); trader(); arc(); demos();
show(root.lang);
