// POST /api/precursor/reset
// Expires this browser's cf_clearance cookie so the next visit to the vault
// has no verified session and gets the Precursor Interstitial again. Only
// touches the caller's own cookie. Precursor will mint a new one on the next
// page that runs its script.

export const onRequestPost: PagesFunction = async () => {
  const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
  // cloudflare sets cf_clearance as a partitioned (CHIPS) cookie, which can only
  // be deleted by a Set-Cookie that also says Partitioned. the second header
  // covers browsers that don't partition.
  const base = 'cf_clearance=; Domain=rhocfsandbox.com; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=None';
  h.append('set-cookie', `${base}; Partitioned`);
  h.append('set-cookie', base);
  return new Response(JSON.stringify({ ok: true, cleared: 'cf_clearance' }), { headers: h });
};
