// GET /api/zt/service-check
// Gated by an Access application whose only policy is "Service Auth" with a
// single service token. Browsers and humans can't get in; a machine
// presenting CF-Access-Client-Id + CF-Access-Client-Secret can.
import { checkAccessJwt, json, publicClaims } from '../../../src/lib/zt-jwt';

export const onRequest: PagesFunction = async ({ request }) => {
  const c = await checkAccessJwt(request);
  if (!c.present) {
    return json({
      authenticated: false,
      reason: 'no Cf-Access-Jwt-Assertion header. if you are seeing this, the access app in front of this route is not active.',
    }, 401);
  }
  const claims = publicClaims(c.payload);
  const cn = typeof claims.common_name === 'string' ? claims.common_name : '';
  return json({
    authenticated: true,
    authenticated_as: 'service token (non-identity)',
    service_token_client_id: cn ? `${cn.slice(0, 8)}…${cn.slice(-12)}` : null,
    email: claims.email,
    jwt_type: claims.type,
    signature_valid: c.signatureValid,
    time_valid: c.timeValid,
    issued_at: claims.iat,
    expires_at: claims.exp,
    colo: request.headers.get('cf-ray')?.split('-')[1] ?? null,
  });
};
