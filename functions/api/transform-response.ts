// GET /api/transform-response: plain json. The x-served-by response header is added
// by the SITE_transform_resp_header rule at the edge, not by this function.

export const onRequest: PagesFunction = async () => {
  const body = {
    ok: true,
    sets_x_served_by: false,
    note: 'check the response headers. x-served-by is added by a cloudflare response header transform rule.',
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
};
