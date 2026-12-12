// Euly calendar proxy: a Cloudflare Worker (free plan, no card) that Dan runs in his OWN account.
// Google's iCal feed sends no CORS headers, so a web page can't read it directly. This worker
// fetches only Google Calendar iCal addresses, only for Euly's own origins, and stores nothing.
// The secret address travels in the POST body (never in a URL or log line).
// Setup: Cloudflare dashboard > Workers & Pages > Create > Hello World > Edit code > paste this > Deploy.
const ORIGINS = ['https://sirmadao.github.io', 'http://localhost:5173', 'http://localhost:4173'];
const ALLOWED = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/]+\/[^/]+\/basic\.ics$/;

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') ?? '';
    const cors = ORIGINS.includes(origin)
      ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' }
      : null;
    if (!cors) return new Response('Forbidden', { status: 403 });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors });
    let url = '';
    try { url = String((await request.json()).url ?? ''); } catch { /* fall through */ }
    if (!ALLOWED.test(url)) return new Response('Not a Google Calendar iCal address', { status: 400, headers: cors });
    const r = await fetch(url, { headers: { Accept: 'text/calendar' }, cf: { cacheTtl: 0 } });
    return new Response(r.ok ? r.body : `Google answered ${r.status}`, {
      status: r.ok ? 200 : 502,
      headers: { ...cors, 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store' }
    });
  }
};
