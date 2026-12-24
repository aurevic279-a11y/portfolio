// The feed that the ARC-Deals bot publishes to GitHub. Returns null if it cannot be reached.
const REPO = 'aurevic279-a11y/arc-deals-feed';
const SOURCES = [
  { url: `https://api.github.com/repos/${REPO}/contents/feed.json`, headers: { Accept: 'application/vnd.github.raw+json' } }, // fresh, but 60 requests per hour and visitor
  { url: `https://raw.githubusercontent.com/${REPO}/main/feed.json` }, // fallback, up to 5 minutes old
];

export async function loadFeed() {
  for (const s of SOURCES) {
    try {
      const r = await fetch(s.url, { headers: s.headers, cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } catch (e) { console.warn(s.url, e.message); }
  }
  return null;
}
