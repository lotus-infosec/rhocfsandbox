// POST /api/precursor/reset
// Expires this browser's cf_clearance cookie so the next visit to the vault
// has no verified session and gets the Precursor Interstitial again. Only
// touches the caller's own cookie. Precursor will mint a new one on the next
// page that runs its script.

export const onRequestPost: PagesFunction = async () => {
  const h = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });
  h.append('set-cookie', 'cf_clearance=; Domain=rhocfsandbox.com; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=None');
  return new Response(JSON.stringify({ ok: true, cleared: 'cf_clearance' }), { headers: h });
};
