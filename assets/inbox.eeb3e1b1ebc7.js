import { site } from './sealed-wish.eeb3e1b1ebc7.js';

const directory = 'https://raw.githubusercontent.com/AnshSharma100/a-flower-for-diya/receiver-address/receiver.json';
const contents = 'https://api.github.com/repos/AnshSharma100/a-flower-for-diya/contents/receiver.json?ref=receiver-address';
let address;
let lastSuccess = 0;

async function discover(source) {
  const url = new URL(source);
  url.searchParams.set('v', String(Math.floor(Date.now() / 15000)));
  const headers = source === contents ? { Accept: 'application/vnd.github.raw+json' } : {};
  const response = await fetch(url, {
    headers, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) return;
  const next = (await response.json()).url;
  if (/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(next)) return next;
}

export async function inbox(path, options = {}) {
  const tried = new Set();
  async function request(host) {
    if (!host || tried.has(host)) return;
    tried.add(host);
    try {
      const response = await fetch(host + path, {
        ...options, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error',
        signal: AbortSignal.timeout(options.method === 'POST' ? 120000 : 30000)
      });
      if (response.ok) {
        const type = response.headers.get('content-type') || '';
        if (!type.startsWith('application/json') && !type.startsWith('application/octet-stream')) return;
        address = host;
        lastSuccess = Date.now();
        return response;
      }
      // Only the receiver can reject a wish. A proxy error should keep it in the guest's outbox.
      if ([400, 413, 415].includes(response.status) && response.headers.get('content-type')?.includes('application/json')) {
        const body = await response.json();
        if (typeof body.error === 'string') throw Object.assign(new Error(body.error), { permanent: true });
      }
    } catch (error) {
      if (error.permanent) throw error;
    }
  }
  if (address && Date.now() - lastSuccess < 180000) {
    const response = await request(address);
    if (response) return response;
  }
  // A restarted tunnel can reach the GitHub API before its new address reaches the raw-file CDN.
  for (const source of [directory, contents, new URL('receiver.json', site)]) {
    const host = await discover(source).catch(() => undefined);
    const response = await request(host);
    if (response) return response;
  }
  throw new Error('The birthday inbox is temporarily offline.');
}
