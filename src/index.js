import { Room } from './room.js';
export { Room };

const LETTERS = 'ABCDEFGHJKMNPRSTUVWXYZ';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => LETTERS[b % LETTERS.length]).join('');

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/api/new' && req.method === 'POST') {
      for (let i = 0; i < 6; i++) {
        const code = newCode();
        const r = await env.ROOM.get(env.ROOM.idFromName(code)).fetch('https://room/init?code=' + code + (url.searchParams.has('noai') ? '&noai' : ''));
        if (r.ok) return Response.json({ code });
      }
      return Response.json({ error: 'Try again' }, { status: 503 });
    }
    const m = url.pathname.match(/^\/ws\/([A-Z]{4})$/);
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
      const origin = req.headers.get('Origin');
      if (origin && origin !== url.origin && origin.replace(/^https?:\/\//, '') !== url.host) return new Response('Forbidden', { status: 403 });
      return env.ROOM.get(env.ROOM.idFromName(m[1])).fetch(req);
    }
    if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) return new Response('Not found', { status: 404 });
    return env.ASSETS.fetch(req);
  },
};
