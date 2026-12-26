// Draws the CV from cv.json. To update the CV, change only cv.json (see README.md).
import { $, el, german } from '../home/util.js';
import { dots } from '../home/ambient.js';

const root = document.documentElement;
const say = v => (v && typeof v === 'object' ? v[german() ? 'de' : 'en'] ?? v.de : v); // plain text or { de, en }
const pdfs = document.querySelectorAll('.pdf');
let cv = null;

const words = items => el('p', {}, items.map(say).join(', '));
const step = x => el('article', { class: 'cv-step' }, el('time', {}, [say(x.from), say(x.to)].filter(Boolean).join(' – ')),
  el('div', {}, el('h3', {}, say(x.title)), x.place && el('p', { class: 'cv-place' }, say(x.place)), x.text && el('p', {}, say(x.text))));

function draw() {
  if (!cv) return;
  const file = name => `${name}?v=${cv.updated}-${cv.version || 1}`, img = $('photo'); // the version makes browsers load a replaced file
  if (cv.photo && !img.src.endsWith(file(cv.photo))) img.src = file(cv.photo);
  for (const a of pdfs) { a.href = cv.pdf ? file(cv.pdf) : '#'; if (cv.pdf) { a.target = '_blank'; a.rel = 'noopener'; } }
  $('mail').textContent = cv.contact.email; $('mail').href = 'mailto:' + cv.contact.email; $('tel').textContent = cv.contact.phone; $('tel').href = 'tel:' + cv.contact.phone.replace(/[^+\d]/g, '');
  $('role').textContent = say(cv.role); $('summary').textContent = say(cv.summary);
  $('facts').replaceChildren(...cv.facts.map(f => el('div', {}, el('dt', {}, say(f.label)), el('dd', {}, say(f.value)))));
  $('career').replaceChildren(...cv.career.map(step)); $('education').replaceChildren(...cv.education.map(step));
  $('skills').replaceChildren(...cv.skills.map(s => el('div', { class: 'cv-skill' }, el('h3', {}, say(s.group)), words(s.items))));
  $('projects').replaceChildren(...cv.projects.map(p => el(p.link ? 'a' : 'div', { class: 'cv-card', href: p.link }, el('h3', {}, say(p.name), p.link && el('span', { class: 'arrow', 'aria-hidden': 'true' }, ' →')), el('time', {}, say(p.since)), el('p', {}, say(p.text)))));
  $('languages').replaceChildren(...cv.languages.map(l => el('div', { class: 'cv-lang' }, el('h3', {}, say(l.name)), el('p', {}, say(l.level)))));
  $('interests').replaceChildren(words(cv.interests));
  $('updated').textContent = new Date(cv.updated + 'T12:00').toLocaleDateString(german() ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

const buttons = document.querySelectorAll('.langs button');
function show(lang) {
  root.lang = lang; document.title = (lang === 'en' ? 'CV' : 'Lebenslauf') + ' – Maksym Kobzar';
  buttons.forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang)); draw(); mark();
}
buttons.forEach(b => b.addEventListener('click', () => { show(b.dataset.lang); try { localStorage.setItem('lang', b.dataset.lang); } catch { /* private mode */ } }));
// The button opens the PDF that belongs to the CV. As long as none is stored, this page itself is printed.
pdfs.forEach(a => a.addEventListener('click', e => { if (!cv?.pdf) { e.preventDefault(); print(); } }));

// ---------- entrance and table of contents ----------
const parts = [...document.querySelectorAll('main > section')], links = parts.map(p => document.querySelector(`.toc a[href="#${p.id}"]`));
const seen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
parts.forEach(p => seen.observe(p));
function mark() {
  const end = innerHeight + scrollY >= root.scrollHeight - 4, i = end ? parts.length - 1 : Math.max(0, parts.findLastIndex(p => p.getBoundingClientRect().top < innerHeight * .4)), a = links[i];
  links.forEach(l => l.removeAttribute('aria-current')); a.setAttribute('aria-current', 'true');
  $('mark').style.transform = `translateY(${a.offsetTop + (a.offsetHeight - 24) / 2}px)`;
  for (const line of document.querySelectorAll('.cv-path .line')) { const box = line.parentElement.getBoundingClientRect(); line.style.transform = `scaleY(${Math.max(0, Math.min(1, (innerHeight * .8 - box.top) / box.height))})`; } // the lines grow while you scroll
}
let queued = false;
addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; mark(); }); } }, { passive: true });
addEventListener('resize', mark);
addEventListener('beforeprint', () => parts.forEach(p => p.classList.add('seen')));

dots(); show(root.lang);
fetch('cv.json', { cache: 'no-cache' }).then(r => r.json()).then(d => { cv = d; draw(); mark(); }).catch(e => { console.error(e); $('summary').textContent = german() ? 'Der Lebenslauf konnte nicht geladen werden.' : 'The CV could not be loaded.'; });
