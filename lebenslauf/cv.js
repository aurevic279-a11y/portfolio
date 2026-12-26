// Draws the CV from cv.json. To update the CV, change only cv.json (see README.md).
import { $, el, german } from '../home/util.js';
import { dots } from '../home/ambient.js';

const root = document.documentElement;
const say = v => (v && typeof v === 'object' ? v[german() ? 'de' : 'en'] ?? v.de : v); // plain text or { de, en }
const pdfs = document.querySelectorAll('.pdf');
let cv = null, docs = {}; // docs: certificates by entry, made by dokumente.py

const words = items => el('p', {}, items.map(say).join(', '));
const papers = key => docs[key]?.length ? el('div', { class: 'cv-docs' }, docs[key].map(paper)) : null;
const step = x => el('article', { class: 'cv-step' }, el('time', {}, [say(x.from), say(x.to)].filter(Boolean).join(' – ')),
  el('div', {}, el('h3', {}, say(x.title)), x.place && el('p', { class: 'cv-place' }, say(x.place)), x.text && el('p', {}, say(x.text)), papers(x.docs)));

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
  $('more').hidden = !docs.weitere?.length; $('more-docs').replaceChildren(...(docs.weitere || []).map(paper));
  $('updated').textContent = new Date(cv.updated + 'T12:00').toLocaleDateString(german() ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ---------- certificates: a click shows the pages on this site ----------
const viewer = $('viewer'), sheets = $('v-pages');
function paper(d) {
  const b = el('button', { type: 'button', class: 'cv-doc' }, el('img', { src: 'dokumente/' + d.pages[0].src, alt: '', loading: 'lazy' }), el('span', {}, d.title, el('small', {}, german() ? 'Ansehen' : 'View')));
  b.addEventListener('click', () => open(d)); return b;
}
function open(d) {
  $('v-title').textContent = d.title; $('v-count').textContent = d.pages.length > 1 ? d.pages.length + (german() ? ' Seiten' : ' pages') : '';
  $('v-close').setAttribute('aria-label', german() ? 'Schließen' : 'Close'); zoom(false);
  sheets.replaceChildren(...d.pages.map((p, i) => el('img', { src: 'dokumente/' + p.src, width: p.w, height: p.h, alt: `${d.title}, ${german() ? 'Seite' : 'page'} ${i + 1}`, loading: i ? 'lazy' : 'eager' })));
  viewer.showModal(); sheets.scrollTo(0, 0); root.classList.add('viewing'); history.pushState({ viewer: true }, ''); // the back button of the phone closes the document
}
function zoom(on) { sheets.classList.toggle('large', on); $('v-zoom').setAttribute('aria-pressed', on); $('v-zoom').textContent = on ? (german() ? 'Kleiner' : 'Smaller') : (german() ? 'Größer' : 'Larger'); }
$('v-zoom').addEventListener('click', () => zoom(!sheets.classList.contains('large')));
$('v-close').addEventListener('click', () => viewer.close());
viewer.addEventListener('click', e => { if (e.target === viewer || e.target === sheets) viewer.close(); });
viewer.addEventListener('close', () => { root.classList.remove('viewing'); sheets.replaceChildren(); if (history.state?.viewer) history.back(); });
addEventListener('popstate', () => { if (viewer.open) viewer.close(); });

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
fetch('dokumente/index.json', { cache: 'no-cache' }).then(r => (r.ok ? r.json() : {})).then(d => { docs = d; draw(); mark(); }).catch(() => {}); // none uploaded yet: the CV works without
fetch('cv.json', { cache: 'no-cache' }).then(r => r.json()).then(d => { cv = d; draw(); mark(); }).catch(e => { console.error(e); $('summary').textContent = german() ? 'Der Lebenslauf konnte nicht geladen werden.' : 'The CV could not be loaded.'; });
