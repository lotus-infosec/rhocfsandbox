// GET /api/zaraz-hits: last 10 rows recorded by the site-zaraz-sink worker (closed set: ts, event enum, via enum).

interface Env { DB_DEMOS: D1Database; }
const EVENTS = ['site_zaraz_demo', 'other'];
const VIAS = ['cloudflare edge (zaraz)', 'direct client'];

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const { results } = await env.DB_DEMOS.prepare('SELECT ts, event, via FROM zaraz_hits ORDER BY id DESC LIMIT 10').all<{ ts: string; event: string; via: string }>();
  const hits = results.filter((r) => EVENTS.includes(r.event) && VIAS.includes(r.via));
  return new Response(JSON.stringify({ count: hits.length, hits }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
};
