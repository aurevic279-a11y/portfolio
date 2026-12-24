// Cached data endpoint of the paper trader (see trading-api/). On localhost the preview server answers itself.
export const API = (location.hostname === 'localhost' ? '' : 'https://paper-trading-live-psi.vercel.app') + '/api/live?part=';
