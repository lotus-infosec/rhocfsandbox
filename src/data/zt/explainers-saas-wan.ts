import type { ZtExplainer } from './types';

// explainer data for saas security, email security, and network services.
// verified against developers.cloudflare.com (2026-12).

export const saasWanExplainers: ZtExplainer[] = [
  // ─────────────────────────────────────────────────────────────
  {
    slug: 'casb',
    title: 'casb: cloud and saas findings',
    area: 'saas security',
    blurb: 'api-based casb: scan saas and cloud tenants for misconfigs, risky sharing, and sensitive data at rest.',
    intro:
      "cloudflare casb connects to your saas and cloud apis with read-only, least-privilege credentials and scans for problems that happen after login: overly permissive sharing, risky user settings, shadow it, and sensitive data sitting in files. it is out of band, so nothing sits in the traffic path. findings show up in cloudflare one, grouped by integration, with severity and (for some types) a remediation path.",
    sections: [
      {
        heading: 'how it works',
        body:
          'casb polls each integration on a schedule (typically every 1 to 24 hours depending on the app). posture findings come from finding types; content findings come from your dlp profiles matched against stored files.',
        ascii: `
  ┌──────────────────┐   read-only api   ┌──────────────────┐
  │ cloudflare casb  │──────────────────→│ saas / cloud     │
  │ (scheduled scan) │←──────────────────│ tenant           │
  └────────┬─────────┘   users, files,   └──────────────────┘
           │             settings, acls
           ▼
  ┌──────────────────────────────────────────────┐
  │ posture findings  : misconfig, sharing, users│
  │ content findings  : dlp profile matches      │
  └────────┬─────────────────────────────────────┘
           │ optional
           ▼
  remediate (read-write mode) │ webhook │ ignore / hide
`,
      },
      {
        heading: 'integrations (current docs list)',
        list: [
          'google workspace: gmail, drive, calendar, admin, gemini for google workspace',
          'microsoft 365: outlook, onedrive, sharepoint, admin center, microsoft 365 copilot',
          'github, bitbucket cloud, atlassian confluence, atlassian jira',
          'slack, zoom, box, dropbox, salesforce, servicenow',
          'aws s3, gcp cloud storage',
          'ai providers: openai, anthropic',
          'fedramp variants exist for google workspace, microsoft 365, salesforce, servicenow',
        ],
      },
      {
        heading: 'what you get',
        kv: [
          ['finding type', 'a definition of one issue for one vendor and asset class, e.g. "file publicly accessible with view access"'],
          ['posture finding', 'one finding type within one integration. groups its instances.'],
          ['finding instance', 'one affected asset, e.g. a single shared file'],
          ['content finding', 'one asset plus every dlp profile it matched'],
          ['severity', 'critical, high, medium, low. editable per integration.'],
          ['remediation', 'supported finding types can be fixed directly from the dashboard or cli once the integration is in read-write mode. remediation policies can automate it.'],
          ['webhooks', 'send posture finding instances to chat, ticketing, siem, or soar'],
        ],
      },
      {
        heading: 'example',
        body: 'the cf cli exposes the same workflow as the dashboard.',
        code: `# list high-severity saas posture findings
cf zero-trust casb findings list --type Posture --product Saas --severity High

# drill into one finding and its affected assets
cf zero-trust casb findings get <FINDING_ID>
cf zero-trust casb findings instances list --finding-id <FINDING_ID>

# content findings (dlp matches on stored files)
cf zero-trust casb content list`,
      },
      {
        heading: 'when to use this vs. inline gateway',
        body:
          "casb is api-based and out of band: it sees data at rest and tenant config, regardless of where people were when they made the change. gateway is inline: it sees traffic in motion from devices and networks you route through cloudflare, and can block an upload or a risky app in real time. they complement each other. casb tells you a drive folder is shared publicly; a gateway http policy (often with dlp) stops the next sensitive upload to that app.",
      },
      {
        heading: 'gotchas',
        list: [
          'free plans can configure up to two integrations; viewing finding instance details needs enterprise.',
          'remediation needs read-write mode on the integration. default is read-only.',
          'inherited permissions (parent folder, shared drive) must be fixed at the parent. casb will not change parent resources for you.',
          'remediation validation can take up to 48 hours.',
          'deleting an integration wipes its keys, oauth data, and scanned data. pause instead if unsure.',
        ],
      },
    ],
    liveNeeds: [
      'a saas tenant (google workspace or microsoft 365) with admin consent for a read-only integration',
      'seeded test content: a publicly shared file and a file with fake sensitive data',
      'a dlp profile to attach to the integration for content findings',
    ],
    related: [
      { href: '/zt/', label: '/zt hub' },
      { href: '/api/dlp-test', label: 'dlp test endpoint' },
    ],
    refs: [
      { title: 'cloud and saas findings', url: 'https://developers.cloudflare.com/cloudflare-one/cloud-and-saas-findings/' },
      { title: 'manage findings', url: 'https://developers.cloudflare.com/cloudflare-one/cloud-and-saas-findings/manage-findings/' },
      { title: 'cloud and saas integrations', url: 'https://developers.cloudflare.com/cloudflare-one/integrations/cloud-and-saas/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────
  {
    slug: 'email-security',
    title: 'email security (formerly area 1)',
    area: 'email security',
    blurb: 'phishing, bec, and malware detection for m365, google workspace, or any mx: pre or post delivery.',
    intro:
      'cloudflare email security scans incoming mail with ml, threat intel, and rules to catch phishing, malware, business email compromise, vendor fraud, and spam. it sits alongside your existing provider (outlook, gmail, on-prem) instead of replacing it. you pick where it plugs in: before delivery via mx, or after delivery via api or bcc/journaling.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  pre-delivery (mx / inline)
  ┌────────┐  mx  ┌────────────────┐     ┌──────────────┐
  │ sender │─────→│ email security │────→│ m365 / gmail │
  └────────┘      │ block, rewrite │     │ / on-prem    │
                  └────────────────┘     └──────────────┘

  post-delivery (api or bcc / journaling)
  ┌────────┐      ┌──────────────┐ copy  ┌────────────────┐
  │ sender │─────→│ m365 / gmail │──────→│ email security │
  └────────┘      └──────▲───────┘       └───────┬────────┘
                         │   auto-move / delete  │
                         └───────────────────────┘
`,
      },
      {
        heading: 'deployment modes',
        kv: [
          ['mx / inline', 'mx records point to cloudflare. scans before the inbox. all providers. enables link actions, text add-ons (banners), and inline block / quarantine. you must allow cloudflare egress ips downstream.'],
          ['api', 'microsoft 365 via microsoft graph api. no mx change, no mail-flow disruption. threats removed after delivery via auto-move.'],
          ['bcc / journaling', 'google workspace and exchange via bcc rules, microsoft 365 via a purview journal rule. auto-move needs an associated integration.'],
        ],
      },
      {
        heading: 'detections and dispositions',
        body:
          'every message gets exactly one final disposition, plus optional attributes. you drive auto-moves and policies off these values.',
        code: `X-CFEmailSecurity-Disposition: MALICIOUS | SUSPICIOUS | SPOOF | UCE | BULK
X-CFEmailSecurity-Attribute: BEC
X-CFEmailSecurity-Attribute: NEW_DOMAIN_SENDER=2026-12-01 09:14:00 +0000

# UCE is how spam is tagged in the header
# BEC fires when a sender impersonates someone in your impersonation registry`,
      },
      {
        heading: 'link isolation and retro scan',
        list: [
          'link actions (mx / inline only): links in suspicious mail open in a remote browser by default. copy, paste, keyboard, print, upload, and download are disabled inside it.',
          'you can also isolate all links for chosen dispositions, or switch to url defang / no action.',
          'retro scan: a free microsoft 365 scan of up to 14 days of mail that reports what your current filter missed. no purchase needed.',
          'submissions (team or end-user) reclassify messages and feed the models. upgrading to malicious auto-moves the message out of every inbox on api integrations.',
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'populate the impersonation registry (execs, finance, hr, it help desk, legal) or bec detection has little to match on.',
          'post-delivery means the message was in the inbox briefly. pick mx if that is not acceptable.',
          'associate an api integration even with mx deployments so submissions and auto-moves do not need manual eml uploads.',
        ],
      },
    ],
    liveNeeds: [
      'a microsoft 365 or google workspace tenant with a test mailbox',
      'a domain whose mx records can be pointed at cloudflare (for the inline path)',
      'a safe way to send benign test phish / spoof samples to that mailbox',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'email security', url: 'https://developers.cloudflare.com/cloudflare-one/email-security/' },
      { title: 'email security: before you begin', url: 'https://developers.cloudflare.com/cloudflare-one/email-security/setup/' },
      { title: 'dispositions and attributes', url: 'https://developers.cloudflare.com/cloudflare-one/email-security/reference/dispositions-and-attributes/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────
  {
    slug: 'cf-wan',
    title: 'cloudflare wan (formerly magic wan)',
    area: 'network services',
    blurb: 'site-to-site networking over anycast ipsec / gre tunnels to cloudflare. replace mpls and hub-and-spoke.',
    intro:
      'cloudflare wan connects data centers, offices, and clouds through the nearest cloudflare location instead of backhauling to a central hub or paying for mpls at every site. each site on-ramps with anycast ipsec or gre tunnels, network interconnect, or the cloudflare one appliance. once traffic is on cloudflare, network firewall applies inline, and you can layer gateway, access, and the cloudflare one client on top without migrating anything.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────┐  ipsec  ┌────────────────────┐  ipsec  ┌──────────┐
  │ branch a │────────→│ cloudflare anycast │←────────│ dc / hq  │
  │ 10.10/16 │         │ virtual network    │         │ 10.20/16 │
  └──────────┘         │ route table        │         └──────────┘
                       │ network firewall   │
  ┌──────────┐  warp   │ gateway (optional) │   cni   ┌──────────┐
  │ laptops  │────────→│                    │←────────│ cloud vpc│
  └──────────┘         └─────────┬──────────┘         └──────────┘
                                 │ 0.0.0.0/0 via gateway
                                 ▼
                              internet
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['tunnels', 'anycast ipsec or gre from your router / firewall to cloudflare. a /31 or /30 interface address per tunnel.'],
          ['static routes', 'prefix, next hop (tunnel), priority (lower wins), optional weight for ecmp, optional region scoping. rfc 1918 by default.'],
          ['bgp', 'peer over ipsec / gre (requires unified routing). your cpe initiates. one session per tunnel, up to 5,000 prefixes. import / export filter profiles available.'],
          ['health checks', 'icmp probes inside the tunnel from every cloudflare location. degraded adds 500,000 to route priority, down adds 1,000,000, so traffic shifts to the next tunnel.'],
          ['sites', 'group all on-ramps at one location and set health alerts.'],
        ],
      },
      {
        heading: 'example',
        body: 'a static route sending a branch lan over its tunnel. the next hop is your side of the tunnel interface /31.',
        code: `POST /accounts/<ACCOUNT_ID>/magic/routes
{
  "prefix": "10.10.0.0/16",
  "nexthop": "10.100.0.9",
  "priority": 100,
  "weight": 0,
  "description": "branch-a lan via ipsec_branch_a_1"
}

# a second route for the same prefix at priority 200 over a backup
# tunnel becomes active when the first tunnel is marked down.`,
      },
      {
        heading: 'how it relates to zero trust',
        list: [
          'cloudflare one client (warp) devices can reach wan sites. advertise or route 100.96.0.0/12 (the default client cgnat range) toward your sites so replies come back through cloudflare.',
          'gateway network and http policies apply to internet-bound or private traffic entering through wan tunnels. match it with traffic source is "cloudflare wan".',
          'advertise or route 0.0.0.0/0 to cloudflare to send branch internet traffic through gateway, with egress per your gateway egress policies.',
          'point site dns at the gateway resolver to log and filter queries with the private source ip.',
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'longest prefix match beats priority. a /30 always wins over a /29 regardless of tunnel priority.',
          'if network firewall blocks icmp from cloudflare, health checks fail and tunnels look down.',
          'set tcp mss clamping on your cpe. https hanging while http works is the classic symptom.',
          'reusing the same asn at every site breaks route exchange unless you allow your own asn in the path.',
        ],
      },
    ],
    liveNeeds: [
      'a router or vm that can terminate ipsec with a stable public ip',
      'a cloudflare wan entitlement (enterprise only)',
      'a second site or cloud vpc to prove site-to-site routing',
    ],
    related: [
      { href: '/zt/', label: '/zt hub' },
      { href: '/lb-failover/', label: 'lb failover demo (health-based steering at l7)' },
    ],
    refs: [
      { title: 'cloudflare wan', url: 'https://developers.cloudflare.com/cloudflare-wan/' },
      { title: 'configure routes', url: 'https://developers.cloudflare.com/cloudflare-wan/configuration/how-to/configure-routes/' },
      { title: 'tunnel health checks', url: 'https://developers.cloudflare.com/cloudflare-wan/reference/tunnel-health-checks/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────
  {
    slug: 'network-firewall',
    title: 'cloudflare network firewall (formerly magic firewall)',
    area: 'network services',
    blurb: 'firewall-as-a-service for l3/l4 traffic on cloudflare wan and magic transit, written in the rules language.',
    intro:
      'cloudflare network firewall filters packets at the cloudflare edge before they reach your network. it is included with cloudflare wan and magic transit, and rules use the same wireshark-inspired rules language as the rest of cloudflare. advanced features add ip lists, geo and asn matching, protocol validation, packet captures, ids, and gateway filtering for outbound traffic.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  packet in (magic transit ingress or wan tunnel)
        │
        ▼
  ┌──────────────────────────┐
  │ ddos mitigation          │  always first, independent
  └────────────┬─────────────┘
               ▼
  ┌──────────────────────────┐
  │ custom phase             │  your rules, top to bottom,
  │                          │  first enabled match wins
  └────────────┬─────────────┘
               ▼
  ┌──────────────────────────┐
  │ managed phase            │  cloudflare-maintained rules
  │                          │  enable / disable / log
  └────────────┬─────────────┘
               ▼
       tunnel to your network
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['default', 'allow. with no rules, everything that survives ddos mitigation passes.'],
          ['standard matching', 'protocol, ports, ip addresses, packet length, bit field match'],
          ['actions', 'allow or block. rule changes propagate in under a minute.'],
          ['managed rulesets', 'cloudflare-maintained rules in the managed phase. you can override them from the custom phase.'],
          ['advanced', 'custom and managed threat-intel ip lists, geo, asn, protocol validation rules, on-demand pcaps, ids, gateway swg for outbound traffic'],
          ['ids', 'signature-based detection (ransomware, exfil, scanning). detections go to logpush. beta for wan on unified routing.'],
        ],
      },
      {
        heading: 'example',
        body: 'rules from the docs minimal ruleset. each line is one rule expression with action block.',
        code: `# 1. udp source ports used in reflection / amplification
(udp.srcport in {1900 11211 389 111 19 1194 3702 10001 20800 161 162 137 27005 520 0})

# 2. tcp source port 0 and common syn/ack reflection ports
(tcp.srcport in {21 0 3306})

# 3. hopopt, or anything outside the protocols you actually use
(ip.proto eq "hopopt") or (not ip.proto in {"esp" "tcp" "udp" "gre" "icmp"})

# scoped allow placed above a broader block, using doc ranges
(ip.src in {198.51.100.0/24} and ip.dst in {203.0.113.0/24} and tcp.dstport in {443})`,
      },
      {
        heading: 'gotchas',
        list: [
          'order matters. an allow-all-tcp rule at position 4 means a block at position 5 never runs.',
          'block icmp only after allowing icmp from cloudflare ips, or health checks fail.',
          'fragments are reassembled before inspection, so you cannot write rules for fragments.',
          'with proxied products (cdn, spectrum) source-ip rules see cloudflare, not the original client.',
          'allowing traffic here does not bypass ddos mitigation. the two systems are independent.',
        ],
      },
    ],
    liveNeeds: [
      'a cloudflare wan or magic transit deployment carrying real traffic',
      'a tunnel endpoint (router or vm) to generate and receive test flows',
      'advanced network firewall entitlement for lists, geo, pcaps, and ids',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'cloudflare network firewall', url: 'https://developers.cloudflare.com/cloudflare-network-firewall/' },
      { title: 'ruleset logic', url: 'https://developers.cloudflare.com/cloudflare-network-firewall/about/ruleset-logic/' },
      { title: 'minimal ruleset', url: 'https://developers.cloudflare.com/cloudflare-network-firewall/best-practices/minimal-ruleset/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────
  {
    slug: 'mnm',
    title: 'network flow (formerly magic network monitoring)',
    area: 'network services',
    blurb: 'send netflow, ipfix, or sflow from your routers to cloudflare for traffic analytics and ddos alerting.',
    intro:
      'network flow ingests flow data from your routers (netflow v5, v9, ipfix, sflow) or aws vpc flow logs via firehose, and gives you traffic analytics plus threshold rules that alert when volume spikes. it is available on all plans, including a free version for home labs. paired with magic transit on-demand, an alert can trigger ddos mitigation automatically.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────────┐  netflow / ipfix / sflow  ┌──────────────────┐
  │ edge router  │──────────────────────────→│ network flow     │
  │ (sampled)    │                           │ analytics, rules │
  └──────────────┘                           └────────┬─────────┘
  ┌──────────────┐  vpc flow logs (firehose)          │
  │ aws vpc      │────────────────────────────────────┤
  └──────────────┘                                    ▼
                                    ┌──────────────────────────┐
                                    │ alert: email, webhook,   │
                                    │ pagerduty                │
                                    │ or auto-enable magic     │
                                    │ transit on-demand        │
                                    └──────────────────────────┘
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['router', 'register its public ip and the default sampling rate. the rate must match the router config.'],
          ['export', 'netflow / ipfix or sflow pointed at the cloudflare collector shown in the dashboard'],
          ['rules', 'thresholds on traffic volume for a set of destination prefixes'],
          ['notifications', 'email, webhook, or pagerduty when a rule fires'],
          ['vpc flow logs', 'beta, aws only, api-configured. firehose with an access-key header to the cloudflare endpoint.'],
        ],
      },
      {
        heading: 'path to magic transit',
        body:
          'network flow is visibility only. it does not sit in the traffic path. the documented upgrade path is magic transit on-demand: when network flow detects a volumetric ddos attack, magic transit mitigation can be enabled (automatically, with the integration) so traffic is scrubbed on the cloudflare network.',
      },
      {
        heading: 'gotchas',
        list: [
          'router data takes five to ten minutes to appear after setup.',
          'a wrong sampling rate silently skews every volume number and threshold.',
          'ddos detection is meaningful for public ip space you operate. a home lab gets analytics, not mitigation.',
        ],
      },
    ],
    liveNeeds: [
      'a router or software exporter (e.g. a vm running a flow exporter) that can send netflow or sflow',
      'a stable public source ip for the exporter to register',
      'some steady traffic through that router to make the charts and rules interesting',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'network flow', url: 'https://developers.cloudflare.com/network-flow/' },
      { title: 'network flow: get started', url: 'https://developers.cloudflare.com/network-flow/get-started/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────
  {
    slug: 'cloud-networking',
    title: 'cloudflare wan: cloud networking',
    area: 'network services',
    blurb: 'connect aws, azure, google cloud, oracle, and alibaba networks to cloudflare wan over ipsec or cloud interconnect.',
    intro:
      'cloud vpcs and vnets join cloudflare wan the same way a branch does: an on-ramp into the virtual network, then routes. you use the cloud provider vpn gateway with ipsec, or cloud interconnect (cni) for private connectivity. the older magic cloud networking docs url now redirects to this cloud networking reference inside cloudflare wan.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  ┌──────────────┐  ipsec (vpn gateway)  ┌────────────────────┐
  │ aws tgw      │──────────────────────→│                    │
  └──────────────┘                       │  cloudflare wan    │
  ┌──────────────┐  ipsec                │  virtual network   │
  │ azure vpn gw │──────────────────────→│  + network fw      │
  └──────────────┘                       │  + gateway         │
  ┌──────────────┐  cloud interconnect   │                    │
  │ google cloud │──────────────────────→│                    │
  └──────────────┘  (private, via cni)   └─────────┬──────────┘
                                                   │
                                     branches, dcs, warp users
`,
      },
      {
        heading: 'provider guides in the docs',
        kv: [
          ['aws', 'transit gateway over ipsec with bgp and redundant tunnels (terraform reference). direct connect (beta, dedicated only).'],
          ['google cloud', 'cloud vpn (classic) with static routes. cloud interconnect with static routes toward google cloud.'],
          ['azure', 'vpn gateway or virtual wan, static routes'],
          ['oracle cloud', 'site-to-site vpn, static routes'],
          ['alibaba cloud', 'vpn gateway, static routes'],
        ],
      },
      {
        heading: 'routing',
        list: [
          'bgp over ipsec requires unified routing, and the cloud gateway must initiate the session.',
          'for azure, do not use a link-local tunnel interface address. azure will not initiate bgp to it. use rfc 1918.',
          'bgp over cni (dataplane v2) is closed beta and not available to new accounts.',
          'with the google cloud interconnect guide, routes advertised by cloud router are ignored. use static routes.',
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'older material describes magic cloud networking automatic resource discovery and on-ramp builds. the current docs center on manual ipsec / interconnect setup, so confirm with your account team before planning around discovery.',
          'cloud interconnect provisioning starts with your account team, not the dashboard.',
          'the provider guides describe one working configuration each, not every supported routing option.',
        ],
      },
    ],
    liveNeeds: [
      'a cloud account (aws, azure, or google cloud) where a vpn gateway can be created',
      'a cloudflare wan entitlement to terminate the tunnels',
      'a test workload in the vpc to reach from another site or a warp client',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'cloud networking (cloudflare wan)', url: 'https://developers.cloudflare.com/cloudflare-wan/reference/cloud-networking/' },
      { title: 'cloudflare network interconnect', url: 'https://developers.cloudflare.com/network-interconnect/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────
  {
    slug: 'wan-connector',
    title: 'cloudflare one appliance (formerly magic wan connector)',
    area: 'network services',
    blurb: 'hardware or virtual branch appliance that builds ipsec tunnels to cloudflare and is managed from the dashboard.',
    intro:
      'the cloudflare one appliance is the easy on-ramp for cloudflare wan. drop it at a site (pre-installed on a certified dell vep box, or as a virtual appliance in your own infra) and it builds encrypted tunnels to the closest cloudflare location and steers ip traffic through them. it is configured and managed remotely from the cloudflare dashboard, so no onsite network engineer is needed.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
     site lan                     cloudflare
  ┌───────────┐  ┌─────────────┐ ipsec ┌──────────────────┐
  │ users,    │─→│ cloudflare  │══════→│ nearest location │
  │ printers, │  │ one         │ wan 1 │ network fw,      │
  │ servers   │  │ appliance   │══════→│ gateway, routing │
  └───────────┘  └──────┬──────┘ wan 2 └──────────────────┘
                        │
                        │ breakout policy (per app)
                        ▼
                  direct to internet
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['wan', 'interface, optional vlan id, priority (lower wins, equal priority means ecmp), health check rate (low, mid, high), dhcp or static, provisioned bandwidth for shaping'],
          ['lan', 'interface, vlan id, static addressing, dhcp server or relay, optional nat, routed subnets behind an l3 router, dnat translations'],
          ['segmentation', 'lan-to-lan is dropped by default. allow it locally or force it through cloudflare for inspection.'],
          ['ha', 'two appliances in one site, primary / secondary, active / standby election over an ha link. failover in up to 30 seconds.'],
          ['app-aware policies', 'break out named apps straight to the internet, or prioritize them under congestion, using gateway app definitions'],
        ],
      },
      {
        heading: 'why it simplifies tunnels',
        list: [
          'no ike to configure. keys come from the cloudflare control plane over tls (hybrid post-quantum from 2026.2.0) and protect esp-in-udp with aes-256-gcm.',
          'one ipsec tunnel per wan, or up to two per wan port automatically if your account has more than one anycast ip.',
          'multiple wans fail over by health without touching a router config.',
          'hardware units use tpm and secure boot to detect tampering.',
        ],
      },
      {
        heading: 'gotchas',
        list: [
          'no fail-open. if all tunnels are down, the site loses cloudflare-routed connectivity.',
          'breakout traffic skips cloudflare security filtering by design. use it for trusted, latency-sensitive apps only.',
          'icmp is routed straight to the internet and bypasses gateway.',
          'the ha link cannot be back-to-back cabled. it must go through a switch.',
        ],
      },
    ],
    liveNeeds: [
      'a hypervisor that can run the virtual appliance with separate wan and lan interfaces',
      'an internet uplink for the wan side and a test lan behind it',
      'a cloudflare wan entitlement and appliance license',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'configure with appliance', url: 'https://developers.cloudflare.com/cloudflare-wan/configuration/appliance/' },
      { title: 'appliance reference', url: 'https://developers.cloudflare.com/cloudflare-wan/configuration/appliance/reference/' },
      { title: 'application-aware policies', url: 'https://developers.cloudflare.com/cloudflare-wan/configuration/appliance/network-options/application-based-policies/' },
    ],
  },

  // ─────────────────────────────────────────────────────────────
  {
    slug: 'magic-transit-cni',
    title: 'magic transit + network interconnect',
    area: 'network services',
    blurb: 'cloudflare announces your /24 over bgp, scrubs ddos on anycast, and tunnels clean traffic back. cni goes private.',
    intro:
      'magic transit makes cloudflare the front door for your ip network. cloudflare announces your prefix over bgp from every location, ingests traffic on anycast, applies ddos mitigation and network firewall, then delivers clean packets to you over gre / ipsec tunnels or network interconnect (cni). this is a permanent explainer: it needs an owned /24 and real routing infrastructure, which a personal sandbox does not have.',
    sections: [
      {
        heading: 'how it works',
        ascii: `
  attacker ──x┐                       bgp announce 203.0.113.0/24
  user ──────┐│                                │
             ▼▼                                ▼
  ┌──────────────────────────────────────────────────┐
  │ cloudflare anycast (hundreds of cities)          │
  │ ddos mitigation  →  network firewall             │
  └──────────────┬──────────────────────┬────────────┘
                 │ anycast gre / ipsec  │ cni (private)
                 ▼                      ▼
  ┌──────────────────────────────────────────────────┐
  │ your network: 203.0.113.0/24                     │
  └──────────────┬───────────────────────────────────┘
                 │ egress: direct server return (isp)
                 ▼ or back through cloudflare tunnels
                user
`,
      },
      {
        heading: 'what you configure',
        kv: [
          ['prefix', 'your /24 (or larger), announced by cloudflare. smaller networks can use cloudflare-leased ips instead.'],
          ['on-ramp', 'anycast gre or ipsec tunnels over the internet, or cni'],
          ['routes', 'static routes or bgp peering to steer traffic per tunnel, with health-check-driven failover'],
          ['egress', 'ingress only (replies leave via your isp, direct server return) or ingress + egress (you policy-route outbound traffic into the tunnels)'],
          ['on-demand', 'pair with network flow so mitigation is enabled when an attack is detected'],
        ],
      },
      {
        heading: 'network interconnect (cni)',
        kv: [
          ['direct', 'dedicated fiber cross-connect to cloudflare in a shared data center. you own the cross-connect.'],
          ['partner', 'virtual circuit through a connectivity partner portal'],
          ['cloud', 'private circuit from aws or google cloud interconnect services'],
          ['dataplane v1', 'peering at an edge location, gre over the circuit (gre-less option for magic transit dsr)'],
          ['dataplane v2', 'purpose-built router, no gre, 1,500-byte mtu both directions'],
        ],
      },
      {
        heading: 'why this sandbox cannot demo it',
        list: [
          'magic transit needs a /24 you own and can authorize cloudflare to announce. this site has no prefix to hand over.',
          'it needs routers that terminate tunnels and hold bgp sessions in front of real servers on that prefix.',
          'cni needs a physical or partner circuit into a cloudflare location.',
          'it is enterprise-only, and safely testing ddos mitigation means generating attack traffic against your own range.',
        ],
      },
      {
        heading: 'when to use this vs. the cdn / waf',
        body:
          'the cdn and waf (what most of this site demos) protect http on a hostname by proxying. magic transit protects entire ip ranges at l3 and l4 for any protocol, including things that never touch http. if you only run websites, you rarely need it. if you run a network (isp, game servers, data centers), it is the tool.',
      },
    ],
    liveNeeds: [
      'an owned /24 ipv4 prefix that cloudflare is authorized to announce',
      'routers that can terminate gre or ipsec tunnels and run bgp',
      'a direct, partner, or cloud interconnect circuit for the cni half',
      'enterprise magic transit entitlement',
    ],
    related: [{ href: '/zt/', label: '/zt hub' }],
    refs: [
      { title: 'magic transit: about', url: 'https://developers.cloudflare.com/magic-transit/about/' },
      { title: 'magic transit', url: 'https://developers.cloudflare.com/magic-transit/' },
      { title: 'cloudflare network interconnect', url: 'https://developers.cloudflare.com/network-interconnect/' },
    ],
  },
];
