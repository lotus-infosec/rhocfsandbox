// /precursor/vault/
// When the Precursor Interstitial is solved, the browser re-submits the
// original URL as a POST. Static assets don't answer POST, so turn it into a
// 303 back to the same URL; GET falls through to the static page.

export const onRequestPost: PagesFunction = async ({ request }) => {
  // ?via=interstitial only tells the page how the visitor arrived (cosmetic).
  const url = new URL(request.url);
  url.searchParams.set('via', 'interstitial');
  return new Response(null, { status: 303, headers: { location: url.pathname + url.search, 'cache-control': 'no-store' } });
};

export const onRequestGet: PagesFunction = async ({ next }) => next();
