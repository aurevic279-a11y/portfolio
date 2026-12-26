// Checks cv.json before publishing:  node lebenslauf/check.mjs
import { existsSync, readFileSync, statSync } from 'node:fs';
const text = readFileSync(new URL('./cv.json', import.meta.url), 'utf8'), errors = [];
let cv; try { cv = JSON.parse(text); } catch (e) { console.error('cv.json ist kein gültiges JSON: ' + e.message); process.exit(1); }
const need = (ok, what) => { if (!ok) errors.push(what); }, filled = v => typeof v === 'string' ? v.trim() : v && v.de && v.en;
need(/^\d{4}-\d{2}-\d{2}$/.test(cv.updated), 'updated: Datum als JJJJ-MM-TT');
for (const k of ['role', 'summary']) need(filled(cv[k]), k + ': Text oder { de, en } fehlt');
for (const k of ['facts', 'career', 'education', 'skills', 'projects', 'languages', 'interests']) need(Array.isArray(cv[k]) && cv[k].length, k + ': Liste fehlt oder ist leer');
for (const k of ['career', 'education']) for (const [i, x] of (cv[k] || []).entries()) need(x.from && filled(x.title), `${k}[${i}]: from oder title fehlt`);
(function walk(v, where) { if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`)); else if (v && typeof v === 'object') { if ('de' in v || 'en' in v) need(v.de && v.en, where + ': de und en angeben'); for (const k in v) walk(v[k], where ? where + '.' + k : k); } })(cv, '');
// Photo and PDF
const here = f => new URL('./' + f, import.meta.url), size = f => statSync(here(f)).size / 1024;
need(cv.photo && existsSync(here(cv.photo)), 'photo: Datei fehlt'); if (cv.photo && existsSync(here(cv.photo))) need(size(cv.photo) < 400, 'photo: größer als 400 KB, bitte mit update.py einsetzen');
if (cv.pdf) { const ok = existsSync(here(cv.pdf)); need(ok, 'pdf: Datei fehlt'); if (ok) { need(readFileSync(here(cv.pdf)).subarray(0, 5).toString() === '%PDF-', 'pdf: keine PDF-Datei'); need(size(cv.pdf) < 5000, 'pdf: größer als 5 MB'); } } else console.log('Hinweis: Es ist noch kein PDF hinterlegt, der Knopf druckt die Seite selbst.');
need(/^[\w.+-]+@[\w-]+\.\w+$/.test(cv.contact?.email) && /^\+[\d ]{9,}$/.test(cv.contact?.phone), 'contact: email und phone (+49 …) angeben');
// The page is public: phone and e-mail only in "contact" (the owner wants them there), no other private data
for (const [re, what] of [[/[\w.+-]+@[\w-]+\.\w+/, 'E-Mail-Adresse'], [/\+?\d[\d\s/-]{8,}\d/, 'Telefonnummer'], [/\b\d{5}\s+[A-ZÄÖÜ]/, 'Postadresse'], [/\b\d{1,2}\.\d{1,2}\.\d{4}\b/, 'genaues Datum (Geburtsdatum?)'], [/tron|blockchain/i, 'TRON/Blockchain']]) need(!re.test(JSON.stringify({ ...cv, updated: '', contact: '' })), 'Private Angabe gefunden: ' + what);
if (errors.length) { console.error('Nicht veröffentlichen:\n- ' + errors.join('\n- ')); process.exit(1); }
console.log('cv.json ist in Ordnung.');
