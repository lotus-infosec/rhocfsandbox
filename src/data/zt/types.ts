// Shared types for the /zt (zero trust / cloudflare one) section.

export type ZtStatus = 'live' | 'planned';

export interface ZtSection {
  /** rendered as "# heading" */
  heading: string;
  /** one short paragraph, plain text, lowercase voice */
  body?: string;
  /** two-column table rows */
  kv?: [string, string][];
  /** bullet list */
  list?: string[];
  /** ascii diagram, rendered in a <pre> block */
  ascii?: string;
  /** shell / code snippet, rendered in <pre><code> */
  code?: string;
}

export interface ZtExplainer {
  slug: string;            // url: /zt/<slug>/
  title: string;           // lowercase, e.g. "cloudflare tunnel: public hostnames"
  area: string;            // hub grouping, e.g. "tunnel + private networks"
  blurb: string;           // one line for the hub card
  intro: string;           // 2-4 sentence .dim intro paragraph
  sections: ZtSection[];   // 3-6 sections
  liveNeeds: string[];     // what this site would need for a live demo
  /** optional hands-on link rendered as a button under "# try it" */
  cta?: { href: string; label: string; note?: string };
  related?: { href: string; label: string }[];
  refs: { title: string; url: string }[]; // developers.cloudflare.com links
}
