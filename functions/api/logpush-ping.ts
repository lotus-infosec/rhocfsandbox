// GET /api/logpush-ping: a plain 200 that exists so the /logpush demo has a request to log.
export const onRequest: PagesFunction = async () =>
  new Response(JSON.stringify({ ok: true, note: 'this request will show up in the /logpush/ feed in about a minute.', ts: new Date().toISOString() }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
