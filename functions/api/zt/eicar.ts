// GET /api/zt/eicar
// Serves the industry-standard EICAR antivirus test string as a download.
// It is not malware: it's a 68-byte ascii string every antivirus engine is
// built to flag on purpose, so you can check that scanning works.
// https://www.eicar.org/download-anti-malware-testfile/
const EICAR = 'X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*';

export const onRequest: PagesFunction = async () =>
  new Response(EICAR, {
    headers: {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment; filename="eicar.com.txt"',
      'cache-control': 'no-store',
      'x-rhocfsandbox-note': 'eicar antivirus test string, not malware',
    },
  });
