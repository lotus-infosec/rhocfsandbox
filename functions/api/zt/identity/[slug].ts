// GET /api/zt/identity/<slug>
// Each /zt Access demo puts its own /api/zt/identity/<slug> path inside the
// same Access application as its /zt/<slug>/enter page, so Access injects a
// fresh Cf-Access-Jwt-Assertion header here. We verify it and echo identity.
import { checkAccessJwt, json, publicClaims } from '../../../../src/lib/zt-jwt';

export const onRequest: PagesFunction = async ({ request, params }) => {
  const slug = String(params.slug || '');
  const c = await checkAccessJwt(request);
  if (!c.present) {
    return json({ demo: slug, authenticated: false, reason: 'no access jwt on this request' });
  }
  return json({
    demo: slug,
    authenticated: true,
    signature_valid: c.signatureValid,
    time_valid: c.timeValid,
    error: c.error ?? null,
    kid: c.header?.kid ?? null,
    ...publicClaims(c.payload),
    edge_country: request.headers.get('cf-ipcountry'),
    colo: request.headers.get('cf-ray')?.split('-')[1] ?? null,
  });
};
