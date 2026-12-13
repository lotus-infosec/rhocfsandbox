import type { ZtExplainer, ZtStatus } from './types';
import { networkExplainers } from './explainers-network';
import { identityExplainers } from './explainers-identity';
import { saasWanExplainers } from './explainers-saas-wan';

export const explainers: ZtExplainer[] = [...networkExplainers, ...identityExplainers, ...saasWanExplainers];

// Server-side helper worker for /zt demos (holds values kept out of this repo).
export const ZT_LAB = 'https://site-zt-lab.rhomanie-demo-account.workers.dev';

export interface ZtItem {
  href: string;
  title: string;
  area: string;
  status: ZtStatus;
  needs: string;
  blurb: string;
}

export const AREAS = [
  'access',
  'access for saas',
  'access for private apps',
  'access for infrastructure',
  'access for ai',
  'identity',
  'gateway dns',
  'gateway',
  'browser isolation',
  'agentless',
  'data protection',
  'ai security',
  'devices + client',
  'digital experience (dex)',
  'tunnel + private networks',
  'mesh + connectors',
  'saas security',
  'email security',
  'network services',
  'logs + policy-as-code',
];

const ANY_BROWSER = 'any browser';
const OWNER_GATE = 'any browser · sign-in restricted to the site owner, you will see the gate';
const DEVICE = 'a device enrolled with the cloudflare one client';

const live: ZtItem[] = [
  { href: '/admin/', title: 'access: jwt decode + verify', area: 'access', status: 'live', needs: OWNER_GATE, blurb: 'access-gated route. the page re-verifies the access jwt against the team public keys.' },
  { href: '/zt/service-token/', title: 'access: service tokens', area: 'access', status: 'live', needs: ANY_BROWSER, blurb: 'machine-to-machine access. same request with and without a service token, side by side.' },
  { href: '/zt/purpose-justification/', title: 'access: purpose justification', area: 'access', status: 'live', needs: OWNER_GATE, blurb: 'users must type a reason before access is granted. the reason lands in the audit log.' },
  { href: '/zt/country-rules/', title: 'access: country rules', area: 'access', status: 'live', needs: OWNER_GATE, blurb: 'block policy for embargoed countries evaluated before an allow policy that requires the us.' },
  { href: '/zt/mfa/', title: 'access: independent mfa', area: 'access', status: 'live', needs: OWNER_GATE, blurb: 'cloudflare-enforced mfa (totp, security key, biometrics) on top of whatever the idp did.' },
  { href: '/zt/temp-auth/', title: 'access: temporary authentication', area: 'access', status: 'live', needs: OWNER_GATE, blurb: 'just-in-time access: request, approver gets an email, access expires on its own.' },
  { href: '/zt/custom-pages/', title: 'access: custom pages', area: 'access', status: 'live', needs: ANY_BROWSER, blurb: 'branded access-denied pages in place of the default, plus why one-time pin never emails a code to someone off the allow list.' },
  { href: '/zt/login-page/', title: 'access: custom login page', area: 'access', status: 'live', needs: ANY_BROWSER, blurb: 'the access sign-in screen, rebranded org-wide to match this site. open any gate to see it.' },
  { href: '/zt/worker-origin/', title: 'access: workers as the origin', area: 'access', status: 'live', needs: OWNER_GATE, blurb: 'access in front of a worker. the worker independently verifies the jwt before rendering.' },
  { href: '/zt/saas-saml/', title: 'access for saas: saml idp', area: 'access for saas', status: 'live', needs: ANY_BROWSER, blurb: 'access acting as the saml identity provider for a saas app. pull the live idp metadata.' },
  { href: '/zt/isolate-app/', title: 'access: isolate application', area: 'browser isolation', status: 'live', needs: OWNER_GATE, blurb: 'an access policy that forces the app to render inside remote browser isolation.' },
  { href: '/zt/rbi-clientless/', title: 'clientless browser isolation', area: 'browser isolation', status: 'live', needs: OWNER_GATE, blurb: 'prefix any url with the team isolation path and browse it remotely. no client install.' },
  { href: '/zt/doh/', title: 'gateway: dns over https endpoint', area: 'gateway dns', status: 'live', needs: 'any browser or terminal', blurb: 'resolve a name through a gateway doh location and through 1.1.1.1. compare the answers.' },
  { href: '/zt/dns-policies/', title: 'gateway: dns policies', area: 'gateway dns', status: 'live', needs: ANY_BROWSER, blurb: 'security threats, content categories, lists, safesearch, override. scoped to a demo location, so you can run them here.' },
  { href: '/zt/block-page/', title: 'gateway: custom block page', area: 'gateway', status: 'live', needs: DEVICE + ' (preview works anywhere)', blurb: 'per-policy redirect to a page on this site that renders the block context.' },
  { href: '/zt/http-policies/', title: 'gateway: http policies', area: 'gateway', status: 'live', needs: DEVICE, blurb: 'path block, do not inspect, file type block.' },
  { href: '/zt/network-policies/', title: 'gateway: network policies', area: 'gateway', status: 'live', needs: DEVICE, blurb: 'layer 4: block dns over tls on 853, block a hostname by sni.' },
  { href: '/zt/tenant-control/', title: 'gateway: tenant control', area: 'gateway', status: 'live', needs: DEVICE, blurb: 'header injection so personal microsoft accounts are refused.' },
  { href: '/zt/av-sandbox/', title: 'gateway: antivirus + sandbox', area: 'gateway', status: 'live', needs: DEVICE + ' (eicar download works anywhere)', blurb: 'inline antivirus on downloads, proven with the eicar test file.' },
  { href: '/zt/warp-profiles/', title: 'device profiles + split tunnels', area: 'devices + client', status: 'live', needs: ANY_BROWSER + ' (config) · ' + DEVICE + ' (to feel it)', blurb: 'a real device profile with lockdown, split tunnel excludes, and local domain fallback.' },
  { href: '/zt/posture-native/', title: 'device posture: built-in checks', area: 'devices + client', status: 'live', needs: OWNER_GATE + ' · plus an enrolled device', blurb: 'access policy that requires the client connected and gateway filtering on.' },
  { href: '/zt/dex/', title: 'dex: synthetic tests + fleet status', area: 'digital experience (dex)', status: 'live', needs: DEVICE, blurb: 'http and traceroute tests against this site from every enrolled device.' },
  { href: '/zt/dlp-custom/', title: 'dlp: custom detectors', area: 'data protection', status: 'live', needs: DEVICE + ' + tls decryption', blurb: 'custom regex entries plus a word list, with synthetic payloads to trip them.' },
  { href: '/zt/dlp-edm-fingerprint/', title: 'dlp: exact data match + fingerprints', area: 'data protection', status: 'live', needs: ANY_BROWSER, blurb: 'edm, document fingerprinting, and ocr: how each detector works and how to set it up.' },
  { href: '/zt/shadow-ai/', title: 'shadow it + shadow ai', area: 'ai security', status: 'live', needs: DEVICE, blurb: 'app review statuses as a policy selector: block every unapproved ai app.' },
  { href: '/zt/dlp-ai-prompt/', title: 'ai prompt protection', area: 'ai security', status: 'live', needs: DEVICE, blurb: 'ai prompt dlp profiles: allow approved ai tools, block prompts with pii.' },
  { href: '/api/gateway-test?category=malware', title: 'gateway: http policy target', area: 'gateway', status: 'live', needs: DEVICE, blurb: 'labeled json endpoint for gateway http policies to block, isolate, or redirect.' },
  { href: '/api/dlp-test?type=ssn', title: 'dlp: synthetic pii payloads', area: 'data protection', status: 'live', needs: DEVICE + ' + tls decryption', blurb: 'synthetic ssn / card / key strings for dlp detectors to catch on the way back to the device.' },
];

const planned: ZtItem[] = [
  { href: '', title: 'gateway: internal dns', area: 'gateway dns', status: 'planned', needs: DEVICE, blurb: 'an internal dns zone that only resolves through gateway.' },
  { href: '', title: 'device posture: custom provider', area: 'devices + client', status: 'planned', needs: DEVICE, blurb: 'a worker acting as a custom posture provider returning a score.' },
  { href: '', title: 'pac file + proxy endpoint', area: 'agentless', status: 'planned', needs: 'any browser you can point at a pac file', blurb: 'gateway filtering with no client, just a pac file.' },
  { href: '', title: 'access: external evaluation', area: 'access', status: 'planned', needs: OWNER_GATE, blurb: 'access asks a worker for the allow / deny decision.' },
  { href: '', title: 'access: mutual tls', area: 'access', status: 'planned', needs: 'a terminal (curl with a client cert)', blurb: 'client certificate required at the edge.' },
  { href: '', title: 'access for saas: oidc', area: 'access for saas', status: 'planned', needs: OWNER_GATE, blurb: 'a worker as an oidc relying party, access as the idp.' },
  { href: '', title: 'access for ai: mcp servers', area: 'access for ai', status: 'planned', needs: 'an mcp client', blurb: 'an access-protected remote mcp server behind a portal.' },
  { href: '', title: 'user risk scoring', area: 'identity', status: 'planned', needs: DEVICE, blurb: 'risk behaviors raising a user score that access policies act on.' },
  { href: '', title: 'zero trust logs', area: 'logs + policy-as-code', status: 'planned', needs: ANY_BROWSER, blurb: 'logpush into a worker and d1, recent events rendered here.' },
  { href: '', title: 'terraform for zero trust', area: 'logs + policy-as-code', status: 'planned', needs: ANY_BROWSER, blurb: 'every zero trust object on this site as code.' },
  { href: '', title: 'tunnel inside containers', area: 'tunnel + private networks', status: 'planned', needs: ANY_BROWSER, blurb: 'cloudflared plus a private app running in cloudflare containers.' },
];

const fromExplainers: ZtItem[] = explainers.map((e) => ({
  href: `/zt/${e.slug}/`,
  title: e.title,
  area: e.area,
  status: 'live' as ZtStatus,
  needs: e.cta ? OWNER_GATE : ANY_BROWSER,
  blurb: e.blurb,
}));

export const catalog: ZtItem[] = [...live, ...fromExplainers, ...planned];
