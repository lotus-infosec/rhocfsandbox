// precursor-live.ts: shows the REAL Precursor instrumentation on this page.
// Reads only what the browser already exposes to the page itself: the
// injected script tag, the injected params object, and resource timing for
// /cdn-cgi/challenge-platform/ requests. Values that identify the session are
// hashed before display and never leave the browser.

const CP = '/cdn-cgi/challenge-platform/';

function classify(url: string, initiator: string): string | null {
  if (!url.includes(CP)) return null;
  if (url.includes('/scripts/precursor/')) return 'precursor script loaded';
  if (url.includes('/orchestrate/precursor_interstitial')) return 'interstitial orchestration';
  if (url.includes('/precursor/')) return initiator === 'script' ? 'precursor module' : 'evaluation beacon (signals sent)';
  if (url.includes('/fo/') || url.includes('/flow/')) return 'challenge payload';
  return 'challenge platform request';
}

function stem(url: string) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    // keep the first few path segments; drop anything token-shaped
    return '/' + parts.slice(0, 5).map((p) => (p.length > 24 || /\d{6,}/.test(p) ? '…' : p)).join('/');
  } catch {
    return url;
  }
}

async function sha8(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].slice(0, 4).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface LiveEls {
  script: HTMLElement;
  interval: HTMLElement;
  session: HTMLElement;
  beats: HTMLElement;
  countdown: HTMLElement;
  streams?: HTMLElement;
  streamCounts?: () => Record<string, number>;
}

export function mountLive(els: LiveEls) {
  let interval = 60;
  let lastBeat = 0;
  let beats = 0;
  const rows: string[] = [];

  // 1. injected script + params (poll: injection happens after load)
  let tries = 0;
  const poll = setInterval(async () => {
    tries++;
    const tag = document.querySelector<HTMLScriptElement>(`script[src*="${CP}"][src*="precursor"]`);
    const params = (window as unknown as { __CF$cv$params?: Record<string, unknown> }).__CF$cv$params;
    if (tag || params) {
      els.script.innerHTML = tag
        ? `<span class="green">injected by cloudflare</span> <code>${stem(tag.src)}</code>`
        : '<span class="green">params present</span> <span class="dim">(script tag not found yet)</span>';
    }
    if (params) {
      if (typeof params.i === 'number') interval = params.i;
      els.interval.innerHTML = `<b>${interval}s</b> <span class="dim">(<code>i</code> in <code>window.__CF$cv$params</code>)</span>`;
      if (typeof params.u === 'string') {
        const h = await sha8(params.u);
        const key = 'precursor-demo-session';
        const prev = JSON.parse(localStorage.getItem(key) || 'null') as { h: string; n: number } | null;
        const n = prev && prev.h === h ? prev.n + 1 : 1;
        localStorage.setItem(key, JSON.stringify({ h, n }));
        els.session.innerHTML = `<code>${h}</code> <span class="dim">(sha-256 of <code>u</code>, truncated)</span> · ${
          n > 1 ? `<span class="green">same session across ${n} page loads on this site</span>` : '<span class="dim">first page load seen with this session. reload or visit another demo and come back</span>'
        }`;
      }
    }
    if ((tag && params) || tries > 40) {
      clearInterval(poll);
      if (!tag && !params) els.script.innerHTML = '<span class="red">not detected</span> <span class="dim">(blocked by an extension? that absence is itself a signal)</span>';
    }
  }, 250);

  // 2. heartbeat via resource timing
  const t0 = performance.timeOrigin;
  const seen = new Set<string>();
  const onEntry = (e: PerformanceResourceTiming) => {
    const kind = classify(e.name, e.initiatorType);
    if (!kind) return;
    const id = `${e.name}@${e.startTime}`;
    if (seen.has(id)) return;
    seen.add(id);
    if (kind.startsWith('evaluation')) {
      beats++;
      lastBeat = performance.now();
    }
    const when = new Date(t0 + e.startTime).toLocaleTimeString();
    const size = e.transferSize ? `${(e.transferSize / 1024).toFixed(1)} kB` : 'n/a';
    rows.unshift(
      `<tr><td class="dim">${when}</td><td>${kind.startsWith('evaluation') ? `<span class="green">${kind}</span>` : kind}</td><td class="mute">${e.initiatorType}</td><td class="mute">${size}</td><td><code>${stem(e.name)}</code></td></tr>`,
    );
    if (rows.length > 12) rows.pop();
    els.beats.innerHTML = rows.join('');
  };
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((e) => onEntry(e as PerformanceResourceTiming))).observe({ type: 'resource', buffered: true });
  } catch {
    (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).forEach(onEntry);
  }

  // 3. countdown + stream counts
  setInterval(() => {
    if (lastBeat) {
      const left = Math.max(0, Math.round(interval - (performance.now() - lastBeat) / 1000));
      els.countdown.innerHTML = `${beats} beacon${beats === 1 ? '' : 's'} so far · next expected in ~<b>${left}s</b>`;
    } else {
      const left = Math.max(0, Math.round(interval - performance.now() / 1000));
      els.countdown.innerHTML = `waiting for the first beacon · expected within ~<b>${left}s</b> of page load`;
    }
    if (els.streams && els.streamCounts) {
      const c = els.streamCounts();
      els.streams.innerHTML = Object.entries(c)
        .map(([k, v]) => `<span class="badge ${v ? 'live' : ''}">${k} ${v}</span>`)
        .join(' ');
    }
  }, 500);
}

export async function readSession(url: string, el: HTMLElement, credentials: RequestCredentials = 'include') {
  el.innerHTML = '<span class="dim">reading…</span>';
  try {
    const res = await fetch(url, { credentials, cache: 'no-store' });
    const mitigated = res.headers.get('cf-mitigated');
    if (!res.ok) {
      const html = await res.text();
      const ctype = html.match(/cType:\s*'([^']+)'/)?.[1];
      el.innerHTML = `<div class="line err">HTTP ${res.status}${mitigated ? ` · cf-mitigated: ${mitigated}` : ''}${ctype ? ` · cType: ${ctype}` : ''}</div>`;
      return { ok: false, status: res.status, mitigated, ctype };
    }
    const j = (await res.json()) as Record<string, any>;
    el.innerHTML = renderSession(j);
    return { ok: true, status: res.status, data: j };
  } catch (e) {
    el.innerHTML = `<div class="line err">fetch failed: ${(e as Error).message}</div>`;
    return { ok: false, status: 0 };
  }
}

export function renderSession(j: Record<string, any>) {
  const bm = j.botManagement || {};
  const yes = (b: boolean) => (b ? '<span class="green">present</span>' : '<span class="red">absent</span>');
  return `<table class="kv">
    <tr><td>bot score</td><td>${bm.score ?? 'null'} <span class="mute">(1 = bot, 99 = human)</span></td></tr>
    ${bm.scoreSource ? `<tr><td>score source</td><td>${bm.scoreSource}</td></tr>` : ''}
    <tr><td>detection ids</td><td>${JSON.stringify(bm.detectionIds ?? [])}</td></tr>
    <tr><td>verified bot</td><td>${bm.verifiedBot ?? 'null'}</td></tr>
    <tr><td>ja4</td><td><code>${bm.ja4 ?? 'n/a'}</code></td></tr>
    <tr><td>cf_clearance cookie</td><td>${yes(!!j.cookies?.cf_clearance)} <span class="mute">(value never shown)</span></td></tr>
    <tr><td>__cf_bm cookie</td><td>${yes(!!j.cookies?.__cf_bm)}</td></tr>
    <tr><td>path</td><td><code>${j.path}</code> ${j.gated ? '<span class="badge warn">interstitial rule</span>' : '<span class="badge">no rule</span>'}</td></tr>
    <tr><td>edge</td><td>${j.colo} · ray <code>${j.ray}</code></td></tr>
  </table>`;
}
