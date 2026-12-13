// Shared Cloudflare Access JWT helpers for the /zt demos.
// Reads the Cf-Access-Jwt-Assertion header that Access injects on requests it
// has authorized, then re-verifies it against the team's public keys.

interface Jwk { kid: string; kty: string; n: string; e: string }

let jwksCache: { url: string; at: number; keys: Jwk[] } | null = null;

export function b64urlToBytes(s: string): Uint8Array {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  s += '='.repeat((4 - (s.length % 4)) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64urlJson<T = Record<string, unknown>>(s: string): T {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(s))) as T;
}

async function keysFor(iss: string): Promise<Jwk[]> {
  const url = `${iss.replace(/\/$/, '')}/cdn-cgi/access/certs`;
  if (jwksCache && jwksCache.url === url && Date.now() - jwksCache.at < 600_000) return jwksCache.keys;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`jwks fetch failed: ${res.status}`);
  const keys = ((await res.json()) as { keys: Jwk[] }).keys;
  jwksCache = { url, at: Date.now(), keys };
  return keys;
}

export interface AccessCheck {
  present: boolean;
  signatureValid?: boolean;
  timeValid?: boolean;
  error?: string;
  header?: Record<string, unknown>;
  payload?: Record<string, unknown>;
}

export async function checkAccessJwt(request: Request): Promise<AccessCheck> {
  const jwt = request.headers.get('cf-access-jwt-assertion');
  if (!jwt) return { present: false };
  const parts = jwt.split('.');
  if (parts.length !== 3) return { present: true, error: 'malformed jwt' };
  const [h, p, s] = parts;
  let header: { alg: string; kid: string };
  let payload: Record<string, unknown>;
  try {
    header = b64urlJson(h);
    payload = b64urlJson(p);
  } catch {
    return { present: true, error: 'jwt decode failed' };
  }
  const now = Math.floor(Date.now() / 1000);
  const nbf = typeof payload.nbf === 'number' ? payload.nbf : null;
  const exp = typeof payload.exp === 'number' ? payload.exp : null;
  const timeValid = (nbf === null || now >= nbf) && (exp === null || now < exp);
  try {
    const iss = typeof payload.iss === 'string' ? payload.iss : '';
    if (!iss) throw new Error('missing iss');
    if (header.alg !== 'RS256') throw new Error(`unsupported alg ${header.alg}`);
    const jwk = (await keysFor(iss)).find((k) => k.kid === header.kid);
    if (!jwk) throw new Error('kid not in team jwks');
    const key = await crypto.subtle.importKey(
      'jwk',
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true } as JsonWebKey,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const signatureValid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      b64urlToBytes(s),
      new TextEncoder().encode(`${h}.${p}`),
    );
    return { present: true, signatureValid, timeValid, header, payload };
  } catch (err) {
    return { present: true, signatureValid: false, timeValid, header, payload, error: err instanceof Error ? err.message : String(err) };
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

// Strip values that don't belong on a public page (team domain is visible to
// anyone who hits a gate anyway, but we keep the response tidy).
export function publicClaims(payload: Record<string, unknown> = {}) {
  const pick = (k: string) => (payload[k] === undefined ? null : payload[k]);
  return {
    email: pick('email'),
    common_name: pick('common_name'),
    sub: pick('sub'),
    type: pick('type'),
    country: pick('country'),
    identity_nonce: pick('identity_nonce'),
    policy_id: pick('policy_id'),
    iat: pick('iat'),
    nbf: pick('nbf'),
    exp: pick('exp'),
  };
}
