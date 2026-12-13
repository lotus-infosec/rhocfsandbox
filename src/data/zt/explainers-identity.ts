import type { ZtExplainer } from './types';

export const identityExplainers: ZtExplainer[] = [
  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'warp-session-auth',
    title: 'access: authenticate with the cloudflare one client',
    area: 'devices + client',
    blurb: 'enrolled devices reuse their cloudflare one client session as identity, so access apps skip the browser login.',
    intro:
      'normally every access app bounces you to the idp in a browser. with authenticate with cloudflare one client turned on, access accepts the device client (formerly warp) session as proof of identity instead. as long as the client session is valid and the client is running, people land straight on the app, even if the global access session has expired. one org-wide session duration, up to 90 days, decides when they re-authenticate.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────────┐  enroll once via idp  ┌──────────────────┐
  │ laptop +     │──────────────────────→│ cloudflare one   │
  │ one client   │                       │ device registered│
  └──────┬───────┘                       └──────────────────┘
         │ GET https://app.<domain>
         ▼
  ┌───────────────────────────────┐
  │ access app                    │
  │ authenticate with one client  │
  └──────┬────────────────────────┘
         │ client session still valid?
         ├── yes ──→ app token issued, no login page
         └── no ───→ idp login, client session timer resets
`,
        body:
          'the client session timer resets whenever the user re-authenticates with the idp used to enroll the device, whatever triggered it.',
      },
      {
        heading: 'what you configure',
        kv: [
          ['authenticate with cloudflare one client', 'access controls > access settings. org-wide toggle (beta).'],
          ['session duration', 'up to 90 days. applies to every access app with the feature on. does not apply to gateway session checks.'],
          ['apply to all access applications', 'optional default for new and existing apps. override per app under authentication.'],
          ['return 401 for non-browser traffic', 'failed client auth returns 401 instead of a 302 to the login page, so cli tools and scripts can detect it.'],
          ['device credential authentication', 'device profile setting (beta). silent re-auth with entra id on windows and macos, falls back to the browser flow.'],
        ],
      },
      {
        heading: 'session precedence',
        body: 'access checks sessions from most to least specific. when the client session is enabled for an app, it overrides everything else.',
        list: [
          'client session (if enabled for the app): user re-authenticates when it expires',
          'policy session: per policy, defaults to the app session',
          'application session: default 24h, immediate to one month',
          'global session: how often the idp is prompted, 15 min to one month, default 24h',
        ],
      },
      {
        heading: 'the gateway side',
        body:
          'gateway has its own version: any network or http policy with an allow action can enforce a client session duration (entered like 1h30m0s). unset means unlimited. dns policies ignore it and keep working while a user needs to re-authenticate. set the same duration on every network and http policy to force a global re-auth.',
      },
      {
        heading: 'gotchas',
        list: [
          'only supported on access apps protected by allow or block policies.',
          'does not work on apps with binding cookie enabled.',
          'one user per device: a second user cannot sign in through re-auth until the first leaves the org or an admin revokes the registration.',
          'active ssh and rdp connections are not cut when the session expires.',
          'traffic to the idp and <team>.cloudflareaccess.com must route through the client.',
        ],
      },
    ],
    liveNeeds: [
      'a device enrolled with the cloudflare one client',
      'an access app on a lab hostname with client authentication turned on',
      'an identity provider used for device enrollment',
    ],
    related: [
      { href: '/whoami/', label: '/whoami: what identity the request carries' },
      { href: '/zt/', label: '/zt: all cloudflare one areas' },
    ],
    refs: [
      { title: 'client sessions', url: 'https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/configure/client-sessions/' },
      { title: 'session management', url: 'https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'mesh-device',
    title: 'cloudflare mesh: device to device',
    area: 'mesh + connectors',
    blurb: 'every enrolled device gets a private mesh ip and can reach other devices through cloudflare, gated by gateway.',
    intro:
      'cloudflare mesh (formerly warp-to-warp / peer-to-peer connectivity) turns enrolled devices into a private network. each participant gets a mesh ip from 100.96.0.0/12, a carrier-grade nat range, and any participant can start tcp, udp, or icmp to any other. traffic always passes through cloudflare, so gateway network policies, posture checks, and identity decide who can reach whom. client-to-client needs no mesh node.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────────┐                        ┌──────────────┐
  │ laptop a     │                        │ laptop b     │
  │ 100.96.0.10  │                        │ 100.96.0.11  │
  └──────┬───────┘                        └──────▲───────┘
         │ ssh 100.96.0.11:22                    │
         ▼                                       │
  ┌──────────────────────────────────────────────┴───┐
  │ cloudflare                                       │
  │  gateway network policy: identity, posture, port │
  │  allow → forward        block → drop + log       │
  └──────────────────────────────────────────────────┘
`,
        body:
          'connectivity and access are separate: a participant can show online while policy blocks its traffic. gateway network logs show the enrolled user identity for client device traffic.',
      },
      {
        heading: 'what you configure',
        kv: [
          ['mesh ip range', 'default 100.96.0.0/12 (called device ips elsewhere in the docs). a custom subnet is possible if it conflicts.'],
          ['device profile', 'traffic and dns mode.'],
          ['split tunnels', 'include mode: include the mesh range. exclude mode: do not exclude it or a parent like 100.64.0.0/10.'],
          ['host firewall', 'the destination must accept traffic from the mesh range. windows firewall blocks it by default.'],
          ['icmp proxy', 'turn on the gateway icmp proxy if you want ping between participants.'],
          ['tunnel protocol', 'masque by default.'],
        ],
      },
      {
        heading: 'policy examples',
        body: 'gateway network policies (traffic and identity expressions shown together for readability). policies evaluate top to bottom.',
        code: `# 1. eng can ssh to mesh devices from healthy laptops
any(identity.groups[*].name in {"eng"})
  and ip.dst in {100.96.0.0/12}
  and net.dst.port == 22
  and any(device_posture.checks.passed[*] in {"<posture-check-id>"})
# action: allow

# 2. everything else into the mesh range
ip.dst in {100.96.0.0/12}
# action: block`,
      },
      {
        heading: 'if you know tailnets',
        kv: [
          ['tailnet', 'your account mesh network'],
          ['node / peer', 'mesh node or client device'],
          ['subnet router', 'mesh node with a cidr route (see mesh-site)'],
          ['acl', 'gateway network policies + device posture'],
          ['peer-to-peer path', 'none: mesh traffic always passes through cloudflare'],
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'headless devices enrolled with a service token share the identity non_identity@<team>.cloudflareaccess.com, so idp user and group policies do not apply to them.',
          'a connected status does not prove the app port is reachable. test the real protocol (nc -vz <mesh-ip> 22).',
          'if the device ip range overlaps something on your lan, change it before rollout.',
        ],
      },
    ],
    liveNeeds: [
      'two devices enrolled with the cloudflare one client in the same org',
      'mesh account settings (device ips, gateway proxy) turned on',
      'a test service on one device and a gateway network policy to show allow vs block',
    ],
    related: [{ href: '/zt/', label: '/zt: all cloudflare one areas' }],
    refs: [
      { title: 'how cloudflare mesh works', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-mesh/concepts/' },
      { title: 'connect two devices privately with cloudflare mesh', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-mesh/guides/connect-client-devices/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'mesh-site',
    title: 'cloudflare mesh: nodes for site-to-site',
    area: 'mesh + connectors',
    blurb: 'a headless mesh node advertises a subnet, so whole sites reach each other (and devices) in both directions.',
    intro:
      'a mesh node (formerly warp connector) is the cloudflare one client running headless on a linux host or container. it advertises cidr or hostname routes, so hosts behind it that cannot run the client become reachable from other mesh participants. put a node at each site and the subnets talk both ways, with source ip preserved. cloudflared tunnel is the contrast: outbound-only, clients reach resources behind it but those resources cannot start connections back.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
   site a  10.0.0.0/24                   site b  10.20.0.0/24
  ┌──────────────────┐                  ┌──────────────────┐
  │ host 10.0.0.50   │                  │ host 10.20.0.50  │
  └────────┬─────────┘                  └────────▲─────────┘
           │ router: 10.20.0.0/24                │
           │   next hop 10.0.0.10                │
  ┌────────▼─────────┐  ┌──────────────┐  ┌──────┴───────────┐
  │ mesh node site-a │─→│ cloudflare   │─→│ mesh node site-b │
  │ adv 10.0.0.0/24  │←─│ gateway net  │←─│ adv 10.20.0.0/24 │
  └──────────────────┘  └──────────────┘  └──────────────────┘
`,
        body:
          'each node advertises its local subnet and sends the other site through cloudflare. the site routers point at the node local ip, which also gives replies a return path.',
      },
      {
        heading: 'what you configure',
        kv: [
          ['node', 'networking > mesh > add node. linux host, vm, or the cloudflare/mesh container image. one node identity per site.'],
          ['ip forwarding', 'net.ipv4.ip_forward = 1 on the node, and host or cloud firewalls must allow forwarded traffic.'],
          ['cidr route', 'advertise only a subnet the node can reach locally, e.g. 10.0.0.0/24.'],
          ['hostname route', 'send traffic for a private or public hostname through a node. requires masque.'],
          ['split tunnels (node profile)', 'include the mesh range and the remote site subnet.'],
          ['site router', 'static route for the remote subnet, next hop = node local ip (not its mesh ip).'],
          ['high availability', 'several hosts register as replicas of one node. one active, others standby, for cidr routes. requires masque.'],
        ],
      },
      {
        heading: 'when to use this vs. cloudflared tunnel',
        kv: [
          ['direction', 'mesh: both directions. tunnel: client to application only.'],
          ['layer', 'mesh: l3, any tcp / udp / icmp over masque. tunnel: l7 http proxy that also carries tcp services like ssh and rdp.'],
          ['udp', 'mesh: forwarded packet by packet. tunnel: one flow at a time, poor fit for dns at scale, voip, video.'],
          ['source ip', 'mesh: preserved end to end. tunnel: replaced by cloudflared (http origins can read cf-connecting-ip).'],
          ['software', 'mesh: cloudflare one client (warp-cli) or the cloudflare/mesh image. tunnel: cloudflared.'],
          ['best for', 'mesh: private networks, server-initiated and long-lived traffic. tunnel: publishing http apps on public hostnames.'],
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'site subnets must not overlap each other or the mesh ip range.',
          'test from hosts behind each node, not only from the nodes.',
          'gateway network logs show node traffic as warp_connector@<team>.cloudflareaccess.com.',
          'if a node profile uses wireguard, only direct participant traffic and ipv4 cidr routes work.',
          'existing tunnel private network routes keep working. move a workload to mesh when it needs udp, server-initiated traffic, or the original source ip.',
        ],
      },
    ],
    liveNeeds: [
      'a linux host or container at each test site to run a mesh node',
      'two non-overlapping private subnets with router access for static routes',
      'gateway network policies to show which subnets may talk',
    ],
    related: [{ href: '/zt/', label: '/zt: all cloudflare one areas' }],
    refs: [
      { title: 'connect two private networks with cloudflare mesh', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-mesh/guides/connect-sites/' },
      { title: 'connector selection', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/choose-a-connector/' },
      { title: 'cloudflare mesh', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-mesh/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'managed-network',
    title: 'managed networks',
    area: 'devices + client',
    blurb: 'a tls beacon on the office lan tells the client it is on a trusted network, and a different device profile applies.',
    intro:
      'managed networks let the cloudflare one client (formerly warp) detect that a device is on a known network, like an office, and apply a different device profile and client settings there. detection is a tls handshake to an endpoint you host on that network: the client validates the cert against a sha-256 fingerprint (self-signed) or against public cas. if it matches, the profile with that managed network rule wins.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  device changes network (default route, wi-fi ssid, or dns)
         │
         ▼
  ┌───────────────────────┐  tls handshake  ┌──────────────────┐
  │ cloudflare one client │────────────────→│ beacon on lan    │
  │                       │  10.0.0.5:3333  │ (printer, nginx) │
  └──────────┬────────────┘                 └──────────────────┘
             │ cert matches sha-256 (or public ca)?
             ├── yes ──→ profile rule: managed network is office
             └── no, or 5s timeout ──→ default device profile
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['host and port', 'private ip:port of the tls endpoint, e.g. 10.0.0.5:3333. docs recommend an ip over a hostname.'],
          ['tls cert sha-256', 'optional, only for self-signed certs. without it the cert must chain to a public ca.'],
          ['cert contents', 'must include cn and subjectAltName.'],
          ['device profile rule', 'selector managed network, operator is, value <network-name>.'],
          ['verify', 'warp-cli debug alternate-network'],
        ],
      },
      {
        heading: 'build a beacon',
        code: `# self-signed cert for the beacon
openssl req -x509 -newkey rsa:4096 -sha256 -days 3650 -nodes \\
  -keyout key.pem -out cert.pem -subj "/CN=example.com" \\
  -addext "subjectAltName=DNS:example.com"

# serve it with any https server on the lan, then grab the fingerprint
openssl x509 -noout -fingerprint -sha256 -inform pem \\
  -in cert.pem | tr -d :

# device profile match expression (api / terraform)
network == "office"`,
      },
      {
        heading: 'gotchas',
        list: [
          'the endpoint must be unreachable from outside that network. a printer that remote people never use is a good host.',
          'the client auto-excludes the endpoint from the tunnel when it is a private ip, not when it is a hostname.',
          'in split tunnel include mode, an entry that contains the endpoint ip gets excluded entirely. carve the ip out.',
          'a 5 second timeout falls back to the default profile with no retry.',
          'only one managed network should be reachable at a time, otherwise profile selection is unpredictable.',
          'the client speaks tls via rustls, so the endpoint must offer a cipher suite rustls supports.',
        ],
      },
    ],
    liveNeeds: [
      'a host on a lab lan serving a tls certificate',
      'a device enrolled with the cloudflare one client',
      'two device profiles (default and managed network) with visibly different settings',
    ],
    related: [{ href: '/zt/', label: '/zt: all cloudflare one areas' }],
    refs: [
      { title: 'managed networks', url: 'https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/configure/managed-networks/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'scim',
    title: 'scim provisioning',
    area: 'identity',
    blurb: 'your idp pushes users and groups into cloudflare one: deprovision on offboarding, synced groups in policies.',
    intro:
      'scim lets your idp (okta, entra id, or any saml or oidc provider using scim 2.0) push user and group changes into cloudflare one. the wins: deactivating someone in the idp revokes their sessions, and synced group names show up in the access and gateway policy builders. scim does not create users up front. people appear after they enroll a device or log in to an access app.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────────┐  scim 2.0: users + groups  ┌────────────────┐
  │ okta / entra │───────────────────────────→│ cloudflare one │
  └──────┬───────┘  scim endpoint + secret    │ scim endpoint  │
         │                                    └───────┬────────┘
         │ saml / oidc at login                       │
         ▼                                            ▼
  ┌───────────────────────┐        ┌─────────────────────────────┐
  │ access                │        │ user registry identity      │
  │ groups from the token │        │ → gateway policies          │
  │ (scim: names only)    │        │ → device profiles           │
  └───────────────────────┘        │ deprovision → revoke session│
                                   └─────────────────────────────┘
`,
        body:
          'access evaluates groups from the saml assertion or oidc token at login; scim just supplies readable group names. gateway evaluates the user registry identity, which scim updates immediately, without waiting for the user to log in again.',
      },
      {
        heading: 'what you configure',
        kv: [
          ['enable scim', 'per identity provider. produces a scim endpoint and secret. the secret never expires; regenerate any time.'],
          ['enable user deprovisioning', 'removing the user from the idp scim app revokes active access sessions and prompts re-auth for client session policies.'],
          ['remove user seat on deprovision', 'frees the seat when the user is deprovisioned.'],
          ['identity update: automatic', 'updates the user registry identity (gateway, device profiles) as soon as the idp sends changes.'],
          ['identity update: reauth', 'revokes the session when group membership changes.'],
          ['identity update: no action', 'identity refreshes on next login to access or the client.'],
        ],
      },
      {
        heading: 'api shape',
        body: 'the same settings live in the identity provider object as scim_config.',
        code: `"scim_config": {
  "enabled": true,
  "user_deprovision": true,
  "seat_deprovision": true,
  "identity_update_behavior": "automatic"
}
# identity_update_behavior: automatic | reauth | no_action`,
      },
      {
        heading: 'on this site: the it group gate',
        body: 'okta pushes two groups into this org over scim: it and cf_dash_users. the /itgroup path sits behind an access app that only offers okta and only lets in one test user, and only while okta says that user is in the it group. pull the user out of it in okta and the next login is denied.',
        kv: [
          ['access application', 'Block_Non_IT_Group · rhocfsandbox.com/itgroup · identity providers: okta only'],
          ['policy', 'IT_Group_Only · allow'],
          ['include', 'email: a single okta test user'],
          ['require', 'saml attribute groups = IT (from okta)'],
          ['gateway side', 'a staged dns rule, NotIn_IT_Group_Block, uses the same synced group: not(any(identity.groups.name[*] in {"IT"})). it is switched off by default.'],
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'okta: user sync and group sync are separate. configure push groups, and keep pushed groups aligned with the oidc groups claim.',
          'okta scim uses a second app (scim 2.0 test app, header auth) next to the oidc app, unless you run one saml app that does both.',
          'entra id: only groups in the provisioning scope sync. userName should match the email in cloudflare one.',
          'google workspace scim needs the google workspace (saml/scim) integration, not the dedicated google workspace one.',
          'this scim is for zero trust only. dashboard sso needs its own scim app.',
        ],
      },
    ],
    cta: { href: '/itgroup/', label: 'hit the it group gate', note: 'okta only. unless you are the test user in the it group, you stop at the okta sign-in or get denied.' },
    liveNeeds: [
      'a public walkthrough of a deprovision: remove the user from the okta scim app and watch the session get revoked',
      'the staged gateway dns rule switched on for an enrolled device to show group-based filtering',
    ],
    related: [
      { href: '/whoami/', label: '/whoami: what identity the request carries' },
      { href: '/zt/', label: '/zt: all cloudflare one areas' },
    ],
    refs: [
      { title: 'scim provisioning', url: 'https://developers.cloudflare.com/cloudflare-one/team-and-resources/users/scim/' },
      { title: 'okta', url: 'https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/okta/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'identity-providers',
    title: 'identity providers + login methods',
    area: 'identity',
    blurb: 'okta, entra, github, google, saml, oidc, one-time pin, passkeys: several at once, and usable as policy selectors.',
    intro:
      'access and gateway do not store passwords. they trust an identity provider. cloudflare one integrates corporate idps, social logins, generic saml 2.0 and oidc, plus built-in options: one-time pin, passkeys, and the cloudflare identity provider (the default for new orgs). you can run several at once, say okta for staff and one-time pin for contractors, and the login method itself is a policy selector.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  user → https://app.<domain>
           │
           ▼
  ┌──────────────────────────────────┐
  │ access login page                │  allowed idps per app
  │  [ okta ]  [ github ]  [ email ] │  (or instant auth: skip)
  └──────┬─────────────────┬─────────┘
         ▼                 ▼
  ┌─────────────┐   ┌─────────────┐
  │ okta (oidc) │   │ one-time    │
  │ + groups    │   │ pin email   │
  └──────┬──────┘   └──────┬──────┘
         └────────┬────────┘
                  ▼
  access policy: login method, idp group, email, posture
                  │
                  ▼
           app token (jwt)
`,
      },
      {
        heading: 'login method types',
        kv: [
          ['corporate', 'okta, microsoft entra id, google workspace, onelogin, pingone, pingfederate, jumpcloud, active directory (saml), and more.'],
          ['social', 'github, google. no admin account required.'],
          ['generic saml 2.0 / oidc', 'anything else that speaks saml or oidc. docs recommend oidc when both are available.'],
          ['one-time pin', 'emails a code, no third-party idp. pair it with an email-based policy.'],
          ['passkeys', 'users enroll their own passkeys as a login method.'],
          ['cloudflare', 'default for new orgs. sign in with cloudflare account credentials.'],
        ],
      },
      {
        heading: 'per-app settings',
        kv: [
          ['allowed_idps', 'which idps the login page offers. omit it and all are allowed.'],
          ['apply instant authentication', 'auto_redirect_to_identity. skips the access login page and goes straight to the idp. requires exactly one allowed idp.'],
        ],
      },
      {
        heading: 'policy examples',
        body: 'access policy rows as they appear in the dashboard.',
        code: `# staff: okta + engineering group
allow   include  login methods             okta
        require  identity provider group   engineering

# contractors: email pin, partner domain only
allow   include  login methods             one-time pin
        require  emails ending in          @partner.example`,
      },
      {
        heading: 'on this site',
        body: 'the demo app below sets no allowed_idps, so the login page shows every login method this org has: okta (saml), one-time pin, and an oidc provider. the other /zt gates restrict the list to okta and one-time pin, which is the per-app setting in action.',
        kv: [
          ['access application', 'SITE_zt_idp_picker · /zt/identity-providers/enter · allowed_idps: (all)'],
          ['policy', 'SITE_zt_owner_allow · allow · site owner identities only'],
          ['instant auth', 'off, so the picker is always shown'],
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'login methods, emails, and idp groups are checked at login, not continuously.',
          'one-time pin only emails a code if an allow policy on the app matches that address. the page says a code was sent either way, which blocks email enumeration.',
          'identity is the last-known state. log in via the idp, then later via one-time pin, and idp group memberships stop applying.',
          'saml group and oidc claim selectors only appear for generic saml / oidc idps.',
          'the identity provider group selector appears for entra id, github, google, okta, or idps that provision groups with scim.',
        ],
      },
    ],
    cta: { href: '/zt/identity-providers/enter/', label: 'open the login picker', note: 'every login method in the org is offered. only the site owner gets through. one-time pin codes are only emailed to allowed addresses.' },
    liveNeeds: [
      'a second app whose policy keys on login method, so okta and one-time pin produce different results',
    ],
    related: [
      { href: '/whoami/', label: '/whoami: what identity the request carries' },
      { href: '/zt/', label: '/zt: all cloudflare one areas' },
    ],
    refs: [
      { title: 'identity providers', url: 'https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/' },
      { title: 'access policies', url: 'https://developers.cloudflare.com/cloudflare-one/access-controls/policies/' },
      { title: 'public hostname applications', url: 'https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'posture-edr',
    title: 'device posture: third-party providers',
    area: 'devices + client',
    blurb: 'pull device health from crowdstrike, sentinelone, intune, and others (or your own api) into access and gateway.',
    intro:
      'service-to-service posture checks pull device health from your endpoint vendor api instead of reading it on the device. cloudflare polls the provider on an interval you choose, matches devices by serial number, and turns provider signals (like a crowdstrike zero trust assessment score) into pass / fail results. those results become selectors in access policies and in gateway network, http, and egress policies.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────────────┐            ┌──────────────────────────┐
  │ device           │  telemetry │ edr / mdm vendor api     │
  │ vendor agent +   │───────────→│ crowdstrike, s1, intune, │
  │ one client       │            │ ... or your custom api   │
  └────────┬─────────┘            └────────────┬─────────────┘
           │ serial number                     │ polled every
           │                                   │ <interval>
           ▼                                   ▼
  ┌───────────────────────────────────────────────────────┐
  │ cloudflare: match by serial → posture result          │
  └─────────┬───────────────────────────────┬─────────────┘
            │ at polling rate               │ + 5 min cache
            ▼                               ▼
     access policy                  gateway network / http / egress
`,
      },
      {
        heading: 'supported providers',
        kv: [
          ['crowdstrike', 'zta scores (overall, os, sensor config, 1 to 100), online state, last seen. macos, windows, linux.'],
          ['sentinelone', 'macos, windows, linux. a separate client-side sentinelone check also exists.'],
          ['microsoft endpoint manager (intune)', 'macos, windows.'],
          ['kolide', 'macos, windows, linux.'],
          ['tanium, uptycs, workspace one', 'macos, windows, linux.'],
          ['custom service provider', 'your own api behind access returns a 0 to 100 score per device. all platforms.'],
        ],
      },
      {
        heading: 'custom provider contract',
        body: 'cloudflare authenticates to your api through access with a service token (service auth policy), sends up to 1,000 devices per request, and expects a score back.',
        code: `# cloudflare → your api
{ "devices": [ { "device_id": "<uuid>", "email": "<user>",
    "serial_number": "<serial>", "mac_address": "<mac>",
    "virtual_ipv4": "100.96.0.10", "hostname": "<name>" } ] }

# your api → cloudflare
{ "result": { "<device_id>": { "s2s_id": "", "score": 85 } } }

# gateway selector once the posture check exists
any(device_posture.checks.passed[*] in {"<posture-check-id>"})`,
      },
      {
        heading: 'gotchas',
        list: [
          'devices match by serial number. duplicate serials break matching.',
          'gateway caches posture results for 5 minutes on top of the polling interval.',
          'gateway checks posture at session start. an established session (e.g. ssh) is not cut if posture later fails.',
          'traffic to the idp, <team>.cloudflareaccess.com, and the protected app must route through the client.',
          'set an expiration (api) of at least 2x the polling frequency so stale results age out.',
        ],
      },
    ],
    liveNeeds: [
      'an edr or mdm tenant with api credentials, or a worker implementing the custom posture api',
      'a device enrolled with the cloudflare one client (plus the vendor agent)',
      'an access app or gateway policy that keys on the posture check',
    ],
    related: [{ href: '/zt/', label: '/zt: all cloudflare one areas' }],
    refs: [
      { title: 'service providers', url: 'https://developers.cloudflare.com/cloudflare-one/integrations/service-providers/' },
      { title: 'custom device posture integration', url: 'https://developers.cloudflare.com/cloudflare-one/integrations/service-providers/custom/' },
      { title: 'posture checks', url: 'https://developers.cloudflare.com/cloudflare-one/reusable-components/posture-checks/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'egress-ip',
    title: 'gateway dedicated egress ips',
    area: 'gateway',
    blurb: 'static source ips only your org uses, picked per user, group, or destination, so saas apps can allow-list you.',
    intro:
      'by default gateway traffic leaves cloudflare from ip ranges shared by every zero trust org, so a saas app or partner api cannot pick your people out by ip. dedicated egress ips are static ipv4 addresses (plus an ipv6 range) assigned only to your account and tied to specific cloudflare data centers. egress policies choose which ip a connection uses. enterprise add-on: the ips have to be provisioned on the account by your account team first.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌─────────────┐   ┌──────────────────────────────┐
  │ laptop +    │──→│ gateway egress policies      │
  │ one client  │   │ (top to bottom)              │
  └─────────────┘   └───────┬──────────────┬───────┘
                            │              │
     dst = saas, group =    │              │ everything else
     finance                ▼              ▼ (catch-all)
              ┌──────────────────┐  ┌──────────────────┐
              │ dedicated ip     │  │ default shared   │
              │ <egress-ip-1>    │  │ cloudflare range │
              └────────┬─────────┘  └──────────────────┘
                       ▼
              ┌──────────────────┐
              │ saas allow-list: │
              │ <egress-ip-1>    │
              └──────────────────┘
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['provisioning', 'via your account team. at least two dedicated ips in two cities. byoip supported.'],
          ['gateway proxy', 'traffic settings: allow secure web gateway to proxy traffic, tcp (udp optional, for http/3).'],
          ['egress method', 'default cloudflare egress, or dedicated egress ips (primary ipv4 + ipv6 range).'],
          ['secondary ipv4', 'required on dedicated-ip policies. 0.0.0.0 = closest location, or a different location for failover.'],
          ['catch-all policy', 'protocol in all options, default egress method, placed last. without it, unmatched traffic uses the closest dedicated ip.'],
        ],
      },
      {
        heading: 'policy examples',
        code: `# finance reaches a partner portal from a known ip
traffic:  ip.dst in {<partner-cidr>}
identity: any(identity.groups[*].name in {"finance"})
egress:   dedicated, primary <egress-ip-1>, secondary 0.0.0.0

# a saas app matched by application id (beta)
traffic:  any(app.ids[*] in {<app-id>})
egress:   dedicated, primary <egress-ip-1>

# last: catch-all
selector: protocol in all options
egress:   default cloudflare egress method`,
      },
      {
        heading: 'gotchas',
        list: [
          'not applied to traffic to private networks over tunnel or cloudflare wan, or to icmp.',
          'dns to custom resolvers uses shared ips unless a resolver policy sends it from dedicated ips.',
          'ip geolocation takes at least six weeks to update. create the catch-all before the ips land.',
          '40,000 concurrent connections per ip, per destination ip and port.',
          'application and content category selectors need traffic and dns mode, pac files, or browser isolation.',
          'cloudflare does not publish client egress ranges, so shared ips are not something to allow-list.',
        ],
      },
    ],
    liveNeeds: [
      'a zero trust enterprise plan with dedicated egress ips provisioned',
      'a device enrolled with the cloudflare one client with the gateway proxy on',
      'an ip echo endpoint or a saas test tenant with ip allow-listing to show the source ip',
    ],
    related: [
      { href: '/api/gateway-test', label: '/api/gateway-test' },
      { href: '/zt/', label: '/zt: all cloudflare one areas' },
    ],
    refs: [
      { title: 'egress policies', url: 'https://developers.cloudflare.com/cloudflare-one/traffic-controls/egress-policies/' },
      { title: 'dedicated egress ips', url: 'https://developers.cloudflare.com/cloudflare-one/traffic-controls/egress-policies/dedicated-egress-ips/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'dlp-ai-context',
    title: 'dlp: ai context analysis + confidence thresholds',
    area: 'data protection',
    blurb: 'a model reads the text around each dlp match and adjusts its confidence, cutting false positives.',
    intro:
      'pattern matching alone flags every 16-digit number as a card. dlp confidence thresholds (low, medium, high) filter detections using proximity keywords near the match. ai context analysis goes further: a pretrained model reads the surrounding text and raises or lowers each detection confidence. fewer false positives on things like sku lists, without loosening detection where it counts.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  http body: "... order sku 4xxx xxxx xxxx xxxx qty 2 ..."
                  │
                  ▼
  ┌───────────────────────────────────┐
  │ detection entry: credit card      │  pattern match
  └────────────────┬──────────────────┘
                   ▼
  ┌───────────────────────────────────┐
  │ proximity keywords nearby?        │  → low / medium / high
  └────────────────┬──────────────────┘
                   ▼
  ┌───────────────────────────────────┐
  │ ai context analysis               │  match redacted,
  │ context → embedding → workers ai  │  confidence adjusted
  └────────────────┬──────────────────┘
                   ▼
   at or above profile threshold → policy action, else no match
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['confidence threshold', 'per dlp profile. low (default, most inclusive), medium (extra validation), high (high-confidence only).'],
          ['ai context analysis', 'dlp settings toggle (account level). the profile-level setting is being deprecated.'],
          ['payload logging', 'turn it on in the dlp policy. ai context results show in the payload section of dlp logs.'],
          ['feedback', 'report false and true positives from the logs to improve future detections.'],
          ['match count', 'minimum detections in one file or http body before dlp acts.'],
        ],
      },
      {
        heading: 'policy examples',
        body: 'log the noisy stuff, block only the confident stuff: two gateway http policies with different profiles.',
        code: `# block high-confidence detections
any(dlp.profiles[*] in {"<high-confidence-profile-id>"})
# action: block

# log low / medium confidence without blocking
any(dlp.profiles[*] in {"<low-confidence-profile-id>"})
# action: allow (payload logging on)`,
      },
      {
        heading: 'what leaves the request',
        body:
          'dlp redacts the matched text, turns the surrounding context into a vector embedding, and sends that to workers ai. embeddings (not raw text) are kept in private per-user namespaces for up to six months, with hit counts and your false positive / negative reports.',
      },
      {
        heading: 'gotchas',
        list: [
          'ai context analysis only supports gateway http and https traffic.',
          'not every detection entry supports confidence. exact-match style entries do not use it.',
          'the profile-level ai context and ocr settings are being deprecated in favor of account-level dlp settings.',
        ],
      },
    ],
    liveNeeds: [
      'a dlp profile with a confidence threshold and ai context analysis turned on',
      'a device sending https through gateway with tls decryption on',
      'payload logging configured with a payload encryption key',
    ],
    related: [
      { href: '/api/dlp-test', label: '/api/dlp-test' },
      { href: '/zt/', label: '/zt: all cloudflare one areas' },
    ],
    refs: [
      { title: 'dlp settings', url: 'https://developers.cloudflare.com/cloudflare-one/data-loss-prevention/dlp-settings/' },
      { title: 'profile settings', url: 'https://developers.cloudflare.com/cloudflare-one/data-loss-prevention/dlp-profiles/advanced-settings/' },
    ],
  },
];
