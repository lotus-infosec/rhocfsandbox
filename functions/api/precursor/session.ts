// GET /api/precursor/session (no interstitial rule)
// GET /api/precursor/vault   (behind the SITE_precursor_vault interstitial rule)
// Reflects what the edge knows about this request's session. Cookie VALUES
// are never returned, only whether the cookie was sent.

export function sessionReport(request: Request, gated: boolean) {
  const cf = (request as any).cf || {};
  const bm = cf.botManagement || {};
  const cookie = request.headers.get('cookie') || '';
  const has = (name: string) => cookie.split(/;\s*/).some((c) => c.startsWith(name + '='));
  const url = new URL(request.url);
  return new Response(
    JSON.stringify(
      {
        ok: true,
        gated,
        path: url.pathname,
        botManagement: {
          score: bm.score ?? null,
          scoreSource: bm.scoreSource ?? null,
          verifiedBot: bm.verifiedBot ?? null,
          detectionIds: bm.detectionIds ?? null,
          ja4: bm.ja4 ?? null,
        },
        cookies: { cf_clearance: has('cf_clearance'), __cf_bm: has('__cf_bm') },
        colo: cf.colo || 'unknown',
        ray: request.headers.get('cf-ray') || 'unknown',
        timestamp: new Date().toISOString(),
      },
      null,
      2,
    ),
    { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } },
  );
}

export const onRequestGet: PagesFunction = async ({ request }) => sessionReport(request, false);
