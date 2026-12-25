// Local preview: serves the folder, the API with the cache periods of the CDN, and the same forwards as vercel.json.
//   TRADER_ORIGIN=http://<server> node tools/dev-server.mjs      -> http://localhost:4321
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GET } from '../api/live.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.py': 'text/plain; charset=utf-8', '.md': 'text/plain; charset=utf-8' };
const FORWARD = [
  [/^\/arc-deals\/live\.json$/, 'https://raw.githubusercontent.com/aurevic279-a11y/arc-deals-feed/main/feed.json'],
  [/^\/source\/(rust-painter|arc-deals)\/([\w.-]+)$/, 'https://raw.githubusercontent.com/aurevic279-a11y/$1/main/$2'],
  [/^\/golem-age\/(.*)$/, 'https://aurevic279-a11y.github.io/golem-age-play/$1'],
];
const cache = new Map();

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/live') {
    let hit = cache.get(url.search);
    if (!hit || hit.until < Date.now()) {
      const r = await GET(new Request(url));
      const ttl = +(/max-age=(\d+)/.exec(r.headers.get('Vercel-CDN-Cache-Control') || '')?.[1] || 0);
      hit = { status: r.status, body: await r.text(), until: Date.now() + ttl * 1000 };
      cache.set(url.search, hit);
    }
    res.writeHead(hit.status, { 'Content-Type': 'application/json; charset=utf-8' });
    return res.end(hit.body);
  }
  for (const [from, to] of FORWARD) if (from.test(url.pathname)) {
    const r = await fetch(url.pathname.replace(from, to)); res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') });
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  let file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (url.pathname.endsWith('/')) file = path.join(file, 'index.html');
  if (!file.startsWith(ROOT + path.sep) || file.includes(`${path.sep}.git${path.sep}`)) { res.writeHead(403); return res.end(); }
  try { const data = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(data); }
  catch { res.writeHead(404); res.end('not found'); }
}).listen(process.env.PORT || 4321, 'localhost', () => console.log('http://localhost:' + (process.env.PORT || 4321)));
