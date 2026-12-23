// GET /api/precursor/vault: same report as /api/precursor/session, but this
// path matches the Precursor Interstitial Rule. Reaching this code at all
// means the request carried a verified Precursor session (cf_clearance).
import { sessionReport } from './session';

export const onRequestGet: PagesFunction = async ({ request }) => sessionReport(request, true);
