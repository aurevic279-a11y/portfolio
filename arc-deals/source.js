// The feed that the ARC-Deals bot publishes. The site forwards this address to the bot's feed file.
export async function loadFeed() {
  try {
    const r = await fetch('/arc-deals/live.json', { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } catch (e) { console.warn('ARC feed:', e.message); return null; }
}
