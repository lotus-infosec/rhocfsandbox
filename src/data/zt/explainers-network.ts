import type { ZtExplainer } from './types';

export const networkExplainers: ZtExplainer[] = [
  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'tunnel-public',
    title: 'cloudflare tunnel: public hostnames',
    area: 'tunnel + private networks',
    blurb: 'publish a local web app at a public hostname with zero open inbound ports, optionally gated by access.',
    intro:
      'cloudflare tunnel runs a small daemon, cloudflared, next to your app. it dials out to cloudflare and holds the connection open, so the origin never needs a public ip or an inbound firewall rule. you map a public hostname to a local service, and requests flow through cloudflare (cdn, waf, ddos) and down the tunnel. drop an access application on the hostname and nobody reaches the app without logging in first.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌─────────┐  https://app.example.com   ┌──────────────────────┐
  │ browser │───────────────────────────→│ cloudflare edge      │
  └─────────┘                            │ waf, ddos, cache     │
                                         │ access (optional)    │
                                         └──────────┬───────────┘
                                                    │ tunnel
                                                    ▼ (outbound-only)
  ┌───────────────────────────────────────────────────────────┐
  │ your network      no inbound ports open                   │
  │  ┌─────────────┐  http://localhost:8080  ┌─────────────┐  │
  │  │ cloudflared │────────────────────────→│ web app     │  │
  │  └─────────────┘                         └─────────────┘  │
  └───────────────────────────────────────────────────────────┘
`,
        body:
          'cloudflared opens outbound, post-quantum encrypted connections to cloudflare. once up, traffic flows both ways over them. the dns record is a proxied cname to <tunnel-id>.cfargotunnel.com, so the only way in is through cloudflare.',
      },
      {
        heading: 'what you configure',
        kv: [
          ['tunnel', 'a persistent object with a uuid. dashboard: networking > tunnels.'],
          ['published application route', 'public hostname (app.example.com) mapped to a service url (http://localhost:8080).'],
          ['catch-all rule', 'ingress must end with a fallback, typically http_status:404.'],
          ['dns', 'proxied cname app → <tunnel-id>.cfargotunnel.com. created for you by the dashboard.'],
          ['access app (optional)', 'self-hosted application on the same hostname. idp login before the request reaches the tunnel.'],
          ['egress', 'host must reach cloudflare outbound on port 7844. nothing inbound.'],
        ],
      },
      {
        heading: 'try it yourself',
        body: 'quick tunnel needs no account (throwaway trycloudflare.com url). the second block is a named tunnel on your own zone.',
        code: `# 1. throwaway: expose a local app on a random trycloudflare.com url
cloudflared tunnel --url http://localhost:8080

# 2. named tunnel on your own zone (locally-managed)
cloudflared tunnel login
cloudflared tunnel create demo-web
cloudflared tunnel route dns demo-web app.example.com
cloudflared tunnel run --url http://localhost:8080 demo-web

# confirm it is served by cloudflare
curl -sI https://app.example.com | grep -i cf-ray`,
      },
      {
        heading: 'gotchas',
        list: [
          'authenticated origin pulls does nothing on tunnel hostnames. there is no inbound listener; the tunnel credentials already authenticate the origin.',
          'non-http services (ssh, rdp, raw tcp) on a public hostname need cloudflared on the client side too, or use browser rendering.',
          'if the origin already serves https, set the service url to https:// and match the origin server name to the cert, instead of turning off tls verification.',
          'docs now split tunnel in two: public apps live under /tunnel/, private networking under cloudflare one. cloudflare mesh is the recommended default for private access.',
        ],
      },
    ],
    liveNeeds: [
      'a host running cloudflared plus a small web app',
      'a dns record on the site zone pointing at the tunnel',
      'an access application on that hostname to show the login gate',
    ],
    related: [
      { href: '/zt/', label: '/zt hub' },
      { href: '/api/headers', label: '/api/headers (see cf-* request headers)' },
    ],
    refs: [
      { title: 'Cloudflare Tunnel', url: 'https://developers.cloudflare.com/tunnel/' },
      { title: 'Tunnel: get started', url: 'https://developers.cloudflare.com/tunnel/get-started/' },
      { title: 'Cloudflare Tunnel (Cloudflare One)', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'tunnel-ha',
    title: 'cloudflare tunnel: replicas and high availability',
    area: 'tunnel + private networks',
    blurb: 'run one tunnel on several hosts. 4 connections per replica across 2+ colos, automatic failover.',
    intro:
      'a single cloudflared already opens four outbound connections to four different cloudflare servers across at least two data centers, so one bad server or colo does not take you down. for host-level failure, run the same tunnel on more machines. those are replicas: same tunnel uuid, same routes, more points of ingress.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
             ┌───────────────────────────────────────┐
             │ cloudflare network                    │
             │  colo a          colo b               │
             │  ┌──┐ ┌──┐       ┌──┐ ┌──┐            │
             │  └┬─┘ └┬─┘       └┬─┘ └┬─┘  4 conns   │
             └───┼────┼──────────┼────┼──── per ─────┘
                 │    │          │    │     replica
       ┌─────────┴────┴──┐  ┌────┴────┴───────┐
       │ host-a          │  │ host-b          │
       │ cloudflared     │  │ cloudflared     │
       │ tunnel-01       │  │ tunnel-01       │
       └────────┬────────┘  └────────┬────────┘
                └──────────┬─────────┘
                           ▼
                    ┌─────────────┐
                    │ application │
                    └─────────────┘
`,
        body:
          'requests go to the geographically closest replica. if that connection fails, cloudflare retries another replica, with no guarantee which one.',
      },
      {
        heading: 'what you configure',
        kv: [
          ['replica', 'another cloudflared process running the same tunnel (same token or credentials).'],
          ['limit', 'up to 25 replicas (100 connections) per tunnel.'],
          ['per host', 'as a system service, only one cloudflared instance per host.'],
          ['config', 'remotely-managed tunnels push the same routes to every replica.'],
          ['health', 'tunnel status: healthy, degraded (some connections down), down, inactive.'],
        ],
      },
      {
        heading: 'try it yourself',
        code: `# host-a
cloudflared tunnel run demo-web

# host-b (same tunnel name, same credentials file)
cloudflared tunnel run demo-web

# from either host: two connector ids, eight connections
cloudflared tunnel info demo-web

# remotely-managed: run the same token on each host
sudo cloudflared service install <TUNNEL_TOKEN>`,
      },
      {
        heading: 'when to use this vs. a load balancer',
        kv: [
          ['replicas', 'one tunnel, many hosts. failover and zero-downtime upgrades. no steering (no round-robin, no hashing).'],
          ['load balancer', 'usually one tunnel per data center, one pool per tunnel. steering by latency or geo, health alerts, even distribution.'],
          ['private hostname routes', 'not compatible with load balancing. use replicas for ha there.'],
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'replicas are not a traffic distribution tool. a nearby replica takes most of the load.',
          'roll cloudflared upgrades one replica at a time to avoid downtime.',
          'a degraded tunnel still serves traffic but has lost at least one connection. check firewall egress to the tunnel ips and port 7844.',
        ],
      },
    ],
    liveNeeds: [
      'two hosts (or containers) running the same tunnel',
      'a small web app reachable from both hosts',
      'a way to stop one replica on demand to show failover',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'Tunnel availability and failover', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/' },
      { title: 'Deploy cloudflared replicas', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/configure-tunnels/tunnel-availability/deploy-replicas/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'private-cidr',
    title: 'private networks: routing a cidr through a tunnel',
    area: 'tunnel + private networks',
    blurb: 'route 10.0.0.0/24 through cloudflared so enrolled devices reach private ips. the vpn replacement pattern.',
    intro:
      'instead of publishing a hostname, you hand cloudflare a whole private range. devices running the cloudflare one client (formerly warp) send traffic for that range to cloudflare, gateway applies your network policies, and the tunnel delivers it inside your network. traffic arrives with the source ip of the cloudflared host.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────────────┐ 10.0.0.20 ┌─────────────────────────────┐
  │ laptop           │   :443    │ cloudflare gateway          │
  │ cloudflare one   │──────────→│ network policy: allow/block │
  │ client           │           │ access app (private ip)     │
  └──────────────────┘           └──────────────┬──────────────┘
                                             │ route 10.0.0.0/24
                                             ▼ → tunnel-01
  ┌─────────────────────────────────────────────────────────┐
  │ private network 10.0.0.0/24                             │
  │  ┌─────────────┐              ┌──────────────────┐      │
  │  │ cloudflared │─────────────→│ app 10.0.0.20    │      │
  │  └─────────────┘              └──────────────────┘      │
  └─────────────────────────────────────────────────────────┘
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['tunnel cidr route', 'networking > routes > create route > tunnel cidr. pick tunnel, enter 10.0.0.0/24, optional virtual network.'],
          ['client mode', 'cloudflare one client in traffic and dns mode (or a pac file via proxy endpoint).'],
          ['split tunnels', 'default exclude list contains rfc 1918 space. remove the range that covers your cidr, then re-add the parts you do not use.'],
          ['gateway proxy', 'traffic settings: allow secure web gateway to proxy traffic, tcp + udp (udp needed for internal dns). icmp optional.'],
          ['policies', 'catch-all gateway network block for private space, then higher-priority allows in gateway or an access app.'],
        ],
      },
      {
        heading: 'try it yourself',
        code: `# on a host inside the private network
cloudflared tunnel create lab-net
cloudflared tunnel route ip add 10.0.0.0/24 lab-net
cloudflared tunnel route ip list
cloudflared tunnel run lab-net

# on an enrolled device (after fixing split tunnels)
curl -v http://10.0.0.20/

# device health check page
open https://help.teams.cloudflare.com/`,
      },
      {
        heading: 'gotchas',
        list: [
          'with no gateway policy, every enrolled device can reach the whole routed range. add the catch-all block early.',
          'in exclude mode, deleting 10.0.0.0/8 wholesale can break local printers and nas. carve out only what you route.',
          'home routers often hand out 10.0.0.0/24. if a user lan overlaps your route, their device cannot reach the app.',
          'server-initiated traffic does not use the tunnel. cloudflared only carries flows started by users.',
          'docs now position cloudflare mesh as the default connector for private access; cloudflared cidr routes still work.',
        ],
      },
    ],
    liveNeeds: [
      'a host running cloudflared inside a private subnet with a small service',
      'a device enrolled with the cloudflare one client',
      'a device profile with split tunnels adjusted for the lab range',
      'gateway network policies scoped to the lab range',
    ],
    related: [
      { href: '/zt/', label: '/zt hub' },
      { href: '/whoami/', label: '/whoami (identity as seen by access)' },
    ],
    refs: [
      { title: 'Connect an IP/CIDR', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/cloudflared/connect-cidr/' },
      { title: 'Connect with cloudflared', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/cloudflared/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'private-hostname',
    title: 'private networks: hostname routing',
    area: 'tunnel + private networks',
    blurb: 'route wiki.internal by name, not by ip. gateway hands out a token ip and the tunnel resolves the real one.',
    intro:
      'cidr routes assume you know where things live. private hostname routes flip that: you attach a hostname like wiki.internal to a tunnel, and gateway does the rest. useful when cloud infrastructure gets ephemeral or unknown ips, or when you do not want to route an entire subnet just to reach one app.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────────┐ 1. dns: wiki.internal?   ┌──────────────────┐
  │ device       │─────────────────────────→│ gateway          │
  │ cf one client│←─────────────────────────│ initial resolved │
  │              │ 2. 172.64.128.x          │ ip (token)       │
  │              │ 3. connect to token ip   │                  │
  │              │─────────────────────────→│ rewrite to real  │
  └──────────────┘                          └────────┬─────────┘
                                                     │ hostname route
                                                     ▼
                         ┌──────────────────────────────────────┐
                         │ cloudflared resolves wiki.internal   │
                         │ via host resolver → 10.0.0.50        │
                         └──────────────────────────────────────┘
`,
        body:
          'gateway answers the dns query with an initial resolved ip from a cloudflare-owned range (default 172.64.128.0/20, ipv6 2606:4700:0cf1:4000::/64). when the device connects, gateway maps it back to the hostname and sends it down the tunnel, where cloudflared resolves the real private ip.',
      },
      {
        heading: 'what you configure',
        kv: [
          ['route', 'tunnel > routes > add route > private hostname. fqdn, or one full-label wildcard like *.internal.local.'],
          ['split tunnels', 'initial resolved ip range must route through the client.'],
          ['local domain fallback', 'remove the private tld so the query goes to gateway, not the device resolver.'],
          ['dns resolution', 'default: cloudflared uses its host resolver. advanced: cidr route to a dns server plus a gateway resolver policy.'],
          ['policy', 'access self-hosted app on the hostname (recommended), or gateway network policy using sni.'],
          ['versions', 'cloudflared 2025.7.0+, client 2025.4.929.0+ on desktop.'],
        ],
      },
      {
        heading: 'try it yourself',
        body: 'after adding the route in the dashboard, check from an enrolled device:',
        code: `# should answer from the client dns proxy with a 172.64.128.x ip
nslookup wiki.internal.local

# should connect to that token ip, then reach the real app
curl -v4 http://wiki.internal.local`,
      },
      {
        heading: 'when to use this vs. cidr routes',
        kv: [
          ['hostname route', 'one app, unknown or changing ips, no internal dns plumbing on the client. dns and traffic both go through gateway.'],
          ['cidr route', 'whole subnets, ip-addressed services, non-http protocols reached by ip, private load balancing.'],
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'sni-based gateway policies only see port 443 by default and only client traffic. use destination ip for other on-ramps.',
          'private hostname routes do not work with load balancing. use replicas for ha.',
          'older accounts may still use a cgnat initial range (100.80.0.0/16), which trips chromium local network access prompts. move to a non-cgnat range.',
          'self-signed origin certs return error 526 with tls decryption on. set the untrusted certificate action to pass through.',
        ],
      },
    ],
    liveNeeds: [
      'a host running cloudflared that can resolve an internal name',
      'a device enrolled with the cloudflare one client',
      'split tunnels and local domain fallback adjusted in the device profile',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'Connect a private hostname', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/cloudflared/connect-private-hostname/' },
      { title: 'Connect an IP/CIDR', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/cloudflared/connect-cidr/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'virtual-networks',
    title: 'private networks: virtual networks',
    area: 'tunnel + private networks',
    blurb: 'two environments, same 10.128.0.0/24. virtual networks give each its own routing table.',
    intro:
      'a virtual network is a separate routing table inside your account. if staging and production both use 10.128.0.0/24, cloudflare cannot tell 10.128.0.1 in one from the other. put each environment in its own vnet, attach routes to the right one, and let the user pick which vnet they are connected to.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
                    ┌──────────────────────┐
                    │ cf one client        │
                    │ vnet: staging-vnet ▼ │
                    └──────────┬───────────┘
                               │ 10.128.0.1
                               ▼
           ┌──────────────────────────────────────┐
           │ cloudflare: lookup in selected vnet  │
           └──────┬────────────────────────┬──────┘
                  │                        │
   staging-vnet   ▼          production-vnet  ▼
   ┌──────────────────────┐  ┌──────────────────────┐
   │ staging tunnel       │  │ production tunnel    │
   │ 10.128.0.0/24        │  │ 10.128.0.0/24        │
   └──────────────────────┘  └──────────────────────┘
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['virtual network', 'networking > routes > virtual networks. every account starts with one named default.'],
          ['tunnel per environment', 'one tunnel per isolated, overlapping network.'],
          ['route', 'tunnel cidr route with the vnet selected. no vnet means the default vnet.'],
          ['client selection', 'desktop: home > vnet dropdown. mobile: advanced > connection options > virtual networks.'],
          ['resolver policies', 'private resolvers are tied to a vnet. moving a route does not update the policy.'],
        ],
      },
      {
        heading: 'try it yourself',
        code: `cloudflared tunnel vnet add staging-vnet
cloudflared tunnel vnet add production-vnet
cloudflared tunnel vnet list

cloudflared tunnel route ip add --vnet staging-vnet 10.128.0.0/24 staging-tunnel
cloudflared tunnel route ip add --vnet production-vnet 10.128.0.0/24 production-tunnel
cloudflared tunnel route ip list

# change the account default vnet
cloudflared tunnel vnet update --default staging-vnet`,
      },
      {
        heading: 'gotchas',
        list: [
          'if ranges do not overlap, you do not need vnets. add multiple routes to one tunnel.',
          'a vnet cannot be deleted while routes still reference it.',
          'access for infrastructure targets are an ip + vnet pair, and users must switch vnet to reach targets in another one.',
          'resolver policies pointing at a private dns server keep the old vnet if you move the route. recreate the policy.',
        ],
      },
    ],
    liveNeeds: [
      'two small networks (or containers) with the same private range, each with cloudflared',
      'two virtual networks with one route each',
      'a device enrolled with the cloudflare one client to switch between them',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'Virtual networks (cloudflared)', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/private-net/cloudflared/tunnel-virtual-networks/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'resolver-policy',
    title: 'gateway: resolver policies for internal dns',
    area: 'gateway dns',
    blurb: 'send corp.internal queries to your own dns server over a tunnel. everything else keeps using 1.1.1.1.',
    intro:
      'by default gateway resolves everything with 1.1.1.1, which knows nothing about your internal zones. resolver policies (enterprise) let you match queries by host, domain, identity, location and more, then send them to a custom resolver, public or private. a private resolver can sit behind a tunnel, so internal names resolve without any vpn or device-side dns config.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────┐ app.corp.internal? ┌──────────────────────────────┐
  │ device   │───────────────────→│ gateway                      │
  └──────────┘                    │ 1. dns policy (query)        │
                                  │ 2. resolver policy matches   │
                                  │    domain corp.internal      │
                                  │ 3. dns policy (response)     │
                                  └───────┬──────────────┬───────┘
                       private, vnet  │              │ no match
                                      ▼              ▼
                   ┌─────────────────────┐   ┌──────────────┐
                   │ tunnel → 10.0.0.53  │   │ 1.1.1.1      │
                   │ internal dns server │   └──────────────┘
                   └─────────────────────┘
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['match', 'selectors like host, domain, user email or groups, source ip, location, device attributes.'],
          ['resolver', 'configure custom dns resolvers: up to 10 ipv4 and 10 ipv6, custom port (default 53).'],
          ['network', 'public (internet) or private, plus the virtual network the resolver lives in.'],
          ['tunnel path', 'cidr route to the dns server ip. run cloudflared over quic so udp dns works.'],
          ['internal dns (enterprise)', 'cloudflare-hosted internal zones grouped into views. a resolver policy selects the view; the zones are only queryable through gateway.'],
        ],
      },
      {
        heading: 'try it yourself',
        body: 'needs an enterprise gateway account. from an enrolled device once the policy is live:',
        code: `# route the dns server through the tunnel
cloudflared tunnel route ip add 10.0.0.53/32 lab-net

# then, on an enrolled device
dig app.corp.internal
nslookup app.corp.internal

# gateway dns logs should show the resolver policy match`,
      },
      {
        heading: 'when to use this vs. local domain fallback',
        kv: [
          ['resolver policy', 'dns server reachable from cloudflare (tunnel, ipsec/gre, or public). queries are logged in gateway. preferred.'],
          ['local domain fallback', 'dns server only reachable from the device itself. client-side, applied before resolver policies.'],
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'if the domain is also in local domain fallback, the device resolves it locally and the resolver policy never fires.',
          'with multiple resolvers, gateway tries public first, then private on the default vnet, then custom vnets, and caches the fastest per user per data center.',
          'moving a route to a different vnet does not update the policy. recreate it.',
        ],
      },
    ],
    liveNeeds: [
      'an enterprise zero trust account (resolver policies are enterprise-only)',
      'a dns server in a private network reachable through cloudflared',
      'a device enrolled with the cloudflare one client to issue test queries',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'Resolver policies', url: 'https://developers.cloudflare.com/cloudflare-one/traffic-controls/resolver-policies/' },
      { title: 'Internal DNS', url: 'https://developers.cloudflare.com/dns/internal-dns/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'workers-vpc',
    title: 'workers vpc: workers reaching private services',
    area: 'tunnel + private networks',
    blurb: 'a worker calls an api that lives in your private network, through a tunnel. access in reverse.',
    intro:
      'access brings people into your private apps. workers vpc (beta) does the opposite direction for code: a worker on cloudflare calls a private api, database, or host that has no public ip. you connect the network with a tunnel, register the target as a vpc service, and bind it to the worker. the binding only reaches what you registered, which blocks ssrf by design.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌─────────┐   ┌──────────────────────────────┐
  │ request │──→│ worker                       │
  └─────────┘   │ env.PRIVATE_API.fetch(...)   │
                └──────────────┬───────────────┘
                               │ vpc service binding
                               ▼
                ┌──────────────────────────────┐
                │ vpc service                  │
                │ host: api.internal :443      │
                │ tunnel: tunnel-01            │
                └──────────────┬───────────────┘
                               │ tunnel
                               ▼
  ┌──────────────────────────────────────────────────────┐
  │ private network                                      │
  │  ┌─────────────┐          ┌──────────────────────┐   │
  │  │ cloudflared │─────────→│ api.internal         │   │
  │  └─────────────┘          └──────────────────────┘   │
  └──────────────────────────────────────────────────────┘
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['vpc service', 'type http or tcp, tunnel id, hostname or ipv4/ipv6, ports, optional resolver ips and tls settings.'],
          ['binding', 'vpc_services in wrangler config: binding name + service_id. remote: true for local dev.'],
          ['vpc network', 'broader option: bind a whole tunnel, mesh, or wan on-ramp. cf1:network for the default vnet, cf1:vnet:<uuid> for a specific one.'],
          ['tcp services', 'postgres and mysql via hyperdrive.'],
          ['roles', 'connectivity directory admin creates services, connectivity directory bind binds them.'],
        ],
      },
      {
        heading: 'try it yourself',
        code: `# register a private service behind an existing tunnel
npx wrangler vpc service create private-api \\
  --type http \\
  --https-port 443 \\
  --hostname api.internal \\
  --tunnel-id <TUNNEL_ID>

# wrangler.jsonc
"vpc_services": [
  { "binding": "PRIVATE_API", "service_id": "<SERVICE_ID>", "remote": true }
]

// src/index.js
export default {
  async fetch(req, env) {
    const r = await env.PRIVATE_API.fetch("https://api.internal/health");
    return new Response(await r.text());
  },
};`,
      },
      {
        heading: 'gotchas',
        list: [
          'the host and port in the vpc service config always win. the url host in fetch() only sets the host header and sni.',
          'https origins need a publicly trusted cert, a cloudflare origin ca cert, or a custom ca you upload. otherwise fetch() throws.',
          'updates via cli or api replace the whole config, including tls settings. include everything you want to keep.',
          'vpc networks can also egress to the public internet through gateway, so your dns, http, and network policies apply to worker traffic.',
        ],
      },
    ],
    liveNeeds: [
      'a host running cloudflared plus a small private api',
      'a vpc service registered against that tunnel',
      'a worker (or pages function) with a vpc_services binding',
    ],
    related: [
      { href: '/zt/', label: '/zt hub' },
      { href: '/api/headers', label: '/api/headers' },
    ],
    refs: [
      { title: 'Cloudflare Workers VPC', url: 'https://developers.cloudflare.com/workers-vpc/' },
      { title: 'VPC Services', url: 'https://developers.cloudflare.com/workers-vpc/configuration/vpc-services/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'infra-ssh',
    title: 'access for infrastructure: ssh',
    area: 'access for infrastructure',
    blurb: 'ssh with short-lived certs instead of keys, per-user usernames, and encrypted command logs.',
    intro:
      'access for infrastructure models servers as targets and puts an access policy in front of each protocol and port. for ssh, cloudflare issues a short-lived certificate from your access login, so there are no long-lived public keys to scatter across servers. policies control who can connect and which unix usernames they may use, and every command can be logged.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌───────────────────┐ ssh user@10.0.0.10  ┌────────────────────┐
  │ laptop            │────────────────────→│ gateway ssh proxy  │
  │ cf one client     │                     │ access infra app:  │
  │ logged in (idp)   │                     │  who + usernames   │
  └───────────────────┘                     │ short-lived cert   │
                                            │ command log (hpke) │
                                            └─────────┬──────────┘
                                                      │ tunnel
                                                      ▼
                          ┌────────────────────────────────────┐
                          │ target 10.0.0.10 (vnet: default)   │
                          │ sshd: TrustedUserCAKeys ca.pub     │
                          └────────────────────────────────────┘
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['target', 'friendly hostname + ip + vnet. protocol-agnostic. optional tags (environment, team).'],
          ['infrastructure app', 'target criteria by hostname and/or tag, protocol ssh, port 22. session duration defaults to 24h.'],
          ['connection context', 'allowed unix usernames (root, ec2-user), or log in as the email alias (jdoe@ → jdoe).'],
          ['ssh ca', 'generate under service credentials > ssh. paste the public key into /etc/ssh/ca.pub, add TrustedUserCAKeys.'],
          ['command logging', 'upload an hpke public key from ssh-log-cli. logs are encrypted; only your private key decrypts.'],
          ['client', 'cloudflare one client in traffic and dns mode, target ip included in split tunnels.'],
        ],
      },
      {
        heading: 'try it yourself',
        code: `# server: trust the cloudflare ssh ca
echo "<CA_PUBLIC_KEY>" | sudo tee /etc/ssh/ca.pub
# top of /etc/ssh/sshd_config:
#   PubkeyAuthentication yes
#   TrustedUserCAKeys /etc/ssh/ca.pub
sudo systemctl reload ssh

# command logging key pair
./ssh-log-cli generate-key-pair -o sshkey

# user device, logged in to the cloudflare one client
warp-cli target list
ssh ec2-user@10.0.0.10

# later: decrypt a downloaded session log
./ssh-log-cli decrypt -i sshlog -k sshkey`,
      },
      {
        heading: 'gotchas',
        list: [
          'cloudflare does not create unix users. the username must already exist on the server.',
          'not supported: local or remote port forwarding, proxyjump, agent forwarding, x11.',
          'the legacy short-lived cert ca (for ssh behind access) does not work with the gateway ssh proxy. generate the new one.',
          'logpush of ssh logs is enterprise only and is not encrypted with your key. dashboard downloads are best effort.',
          'gateway-proxied connections have a max guaranteed duration of 10 hours regardless of session duration.',
        ],
      },
    ],
    liveNeeds: [
      'a linux host behind cloudflared with sshd trusting the cloudflare ssh ca',
      'a target and an infrastructure application with an allowed username',
      'a device enrolled with the cloudflare one client to run ssh from',
    ],
    related: [
      { href: '/zt/', label: '/zt hub' },
      { href: '/whoami/', label: '/whoami' },
    ],
    refs: [
      { title: 'Add an infrastructure application', url: 'https://developers.cloudflare.com/cloudflare-one/access-controls/applications/non-http/infrastructure-apps/' },
      { title: 'SSH with Access for Infrastructure', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/use-cases/ssh/ssh-infrastructure-access/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────────────
  {
    slug: 'browser-ssh-vnc-rdp',
    title: 'access: browser-rendered ssh, vnc and rdp',
    area: 'access for private apps',
    blurb: 'a terminal or windows desktop in a browser tab, behind access login. no client install.',
    intro:
      'cloudflare can render ssh, vnc, and rdp sessions directly in the browser. the user hits a public hostname, logs in through access, and gets a terminal or desktop in the tab. nothing to install, which makes it a good fit for contractors, unmanaged devices, and break-glass access.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌─────────┐ https://ssh.example.com  ┌──────────────────────────┐
  │ browser │─────────────────────────→│ access (idp login)       │
  │ no      │                          │ allow / block policies   │
  │ client  │←─ rendered terminal ─────│ browser renderer         │
  └─────────┘   or desktop             └────────────┬─────────────┘
                                                    │ tunnel
                                                    ▼
             ┌────────────────────────────────────────────────┐
             │ private network                                │
             │ cloudflared → sshd :22 / vnc :5900 / rdp :3389 │
             └────────────────────────────────────────────────┘
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['ssh / vnc', 'tunnel publishes the service at a public hostname. access self-hosted app with browser rendering set to ssh or vnc.'],
          ['ssh / vnc identity', 'the user email prefix must match the username on the server.'],
          ['rdp', 'tunnel cidr route + target, a proxied dns record for the hostname, self-hosted app with browser rendering set to rdp and target criteria on port 3389.'],
          ['rdp identity', 'users log in with existing windows credentials. cloudflare manages no credentials on the server.'],
          ['rdp connection settings', 'per-policy text and file (beta) transfer controls, by direction. denied by default on new policies.'],
          ['entry point', 'app launcher at https://<team>.cloudflareaccess.com, or the direct url.'],
        ],
      },
      {
        heading: 'try it yourself',
        code: `# ssh: publish sshd on a public hostname through a tunnel
cloudflared tunnel route dns lab-ssh ssh.example.com
cloudflared tunnel run --url ssh://localhost:22 lab-ssh
# then: access app on ssh.example.com, turn on browser rendering > ssh

# rdp direct url format (after target + app exist)
# https://rdp.example.com/rdp/<vnet-id>/<target-ip>/3389`,
      },
      {
        heading: 'gotchas',
        list: [
          'public hostnames only. browser rendering does not work on private ip or private hostname apps, or on paths.',
          'only allow and block policies. bypass and service auth break browser rendering.',
          'cloudflare does not control live session length; the app session duration only limits starting or refreshing a session.',
          'ssh servers may need sshd_config updated to accept curve25519 or ecdh-sha2-nistp* key exchange.',
          'rdp: security layer must allow tls (negotiate or ssl), no audio, 500 kb clipboard cap, and the origin cert chain is not validated.',
        ],
      },
    ],
    liveNeeds: [
      'a linux host behind cloudflared running sshd (and optionally a vnc server)',
      'a windows host reachable over a tunnel cidr route for rdp',
      'access self-hosted applications on public hostnames with browser rendering on',
    ],
    related: [
      { href: '/zt/', label: '/zt hub' },
      { href: '/whoami/', label: '/whoami' },
    ],
    refs: [
      { title: 'Browser-rendered terminal', url: 'https://developers.cloudflare.com/cloudflare-one/access-controls/applications/non-http/browser-rendering/' },
      { title: 'Connect to RDP in a browser', url: 'https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/use-cases/rdp/rdp-browser/' },
    ],
  },
];
