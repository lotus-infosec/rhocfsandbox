// GET /api/transform-echo: reports whether the SITE_transform_req_header transform rule
// injected x-rho-transform before the request reached this function. The function never sets it.

export const onRequest: PagesFunction = async ({ request }) => {
  const injected = request.headers.get('x-rho-transform');
  const body = {
    'x-rho-transform': injected,
    injected_by_edge: injected !== null,
    note: 'this function only reads the header. the value comes from a cloudflare request header transform rule.',
    timestamp: new Date().toISOString(),
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
};
