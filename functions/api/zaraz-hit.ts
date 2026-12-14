// GET /api/zaraz-hit: called server-side by the Zaraz HTTP Request tool (SITE_zaraz_http_request)
// when a visitor runs zaraz.track('site_zaraz_demo') on /zaraz-tag/. Records a closed-set row only:
// timestamp, event (enum), and whether the call came from cloudflare's edge or directly from a client.
// No ip, user agent, or query values beyond the event enum are stored.

interface Env { DB_DEMOS: D1Database; }
const EVENTS = ['site_zaraz_demo'];

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url);
  const ev = url.searchParams.get('event') || '';
  const event = EVENTS.includes(ev) ? ev : 'other';
  const via = request.headers.has('cf-worker') ? 'cloudflare edge (zaraz)' : 'direct client';
  await env.DB_DEMOS.prepare('INSERT INTO zaraz_hits (ts, event, via) VALUES (?,?,?)')
    .bind(new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), event, via).run();
  await env.DB_DEMOS.prepare('DELETE FROM zaraz_hits WHERE id NOT IN (SELECT id FROM zaraz_hits ORDER BY id DESC LIMIT 50)').run();
  return new Response(JSON.stringify({ ok: true, event, via }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
};
