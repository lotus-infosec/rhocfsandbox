// GET /api/config-probe/on | /api/config-probe/off: identical html with a demo email address.
// Zone-wide email obfuscation rewrites it; the SITE_config_email_obfuscation_off configuration
// rule turns obfuscation off for /off only. The function output is the same for both paths.

export const onRequest: PagesFunction = async ({ params }) => {
  const mode = String(params.mode);
  if (mode !== 'on' && mode !== 'off') return new Response('not found', { status: 404 });
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>config probe</title></head><body>
<p>contact: <a href="mailto:demo@rhocfsandbox.com">demo@rhocfsandbox.com</a></p>
</body></html>`;
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
};
