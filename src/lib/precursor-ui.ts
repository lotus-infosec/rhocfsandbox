// precursor-ui.ts: canvas controllers for the /precursor behavior lab.
// Everything here is local to the visitor's browser. Nothing is sent anywhere.

import {
  type Pt,
  type Stroke,
  type BotOpts,
  PRESETS,
  NO_TRICKS,
  LiveMeter,
  features,
  scoreStroke,
  sessionChecks,
  genBot,
} from './precursor-lab';

const C = {
  you: '#6ee7a2',
  linear: '#ff6b6b',
  bezier: '#ffd166',
  evasive: '#7bb4ff',
  replay: '#f6821f',
  grid: '#1a1f26',
  dim: '#5a616b',
  fg: '#d7dbe0',
  target: '#f6821f',
};

function setup(cv: HTMLCanvasElement, h: number) {
  const dpr = window.devicePixelRatio || 1;
  const w = cv.clientWidth;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  cv.style.height = `${h}px`;
  const ctx = cv.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h, ctx };
}

function grid(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = '#0b0d10';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = C.grid;
  for (let x = 12; x < w; x += 24) for (let y = 12; y < h; y += 24) ctx.fillRect(x, y, 1.5, 1.5);
}

function label(ctx: CanvasRenderingContext2D, txt: string, x: number, y: number, color: string) {
  ctx.font = '11px ui-monospace, Menlo, monospace';
  ctx.fillStyle = color;
  ctx.fillText(txt, x + 8, y - 8);
}

function cursor(ctx: CanvasRenderingContext2D, x: number, y: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 14);
  ctx.lineTo(4, 10.5);
  ctx.lineTo(7, 16);
  ctx.lineTo(9, 15);
  ctx.lineTo(6.2, 9.6);
  ctx.lineTo(11, 9.6);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function path(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], color: string, width = 1.6, alpha = 1) {
  if (pts.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.restore();
}

function pctClass(p: number | null) {
  if (p === null) return 'mute';
  return p >= 70 ? 'green' : p >= 40 ? 'yellow' : 'red';
}

function pctWord(p: number | null) {
  if (p === null) return 'no signal yet';
  return p >= 70 ? 'looks human' : p >= 40 ? 'uncertain' : 'looks automated';
}

// ------------------------------------------------------------------ stream counter

export class Streams {
  counts: Record<string, number> = { pointer: 0, scroll: 0, keys: 0, focus: 0, visibility: 0, clicks: 0 };
  constructor() {
    const inc = (k: string) => () => (this.counts[k] = (this.counts[k] || 0) + 1);
    addEventListener('pointermove', inc('pointer'), { passive: true });
    addEventListener('scroll', inc('scroll'), { passive: true });
    addEventListener('wheel', inc('scroll'), { passive: true });
    addEventListener('keydown', inc('keys')); // count only, never the key
    addEventListener('focus', inc('focus'));
    addEventListener('blur', inc('focus'));
    document.addEventListener('visibilitychange', inc('visibility'));
    addEventListener('pointerdown', inc('clicks'), { passive: true });
  }
  others(): string[] {
    return ['scroll', 'keys', 'focus', 'visibility'].filter((k) => this.counts[k] > 0);
  }
}

// ------------------------------------------------------------------ live sensor

type BotKind = 'basic' | 'humanized' | null;

export function mountLiveSensor(root: HTMLElement) {
  const cv = root.querySelector('canvas') as HTMLCanvasElement;
  const pctEl = root.querySelector('[data-pct]') as HTMLElement;
  const wordEl = root.querySelector('[data-word]') as HTMLElement;
  const barEl = root.querySelector('[data-bar]') as HTMLElement;
  const noteEl = root.querySelector('[data-note]') as HTMLElement;
  const statEl = root.querySelector('[data-stats]') as HTMLElement;
  const driverEl = root.querySelector('[data-driver]') as HTMLElement;
  const H = 300;
  let S = setup(cv, H);
  const meter = new LiveMeter();
  let trail: Pt[] = [];
  let bot: BotKind = null;
  let queue: Pt[] = [];
  let botPos = { x: S.w / 2, y: H / 2 };
  let botT0 = 0;

  addEventListener('resize', () => (S = setup(cv, H)));
  cv.style.touchAction = 'none';

  cv.addEventListener('pointermove', (e) => {
    if (bot) return;
    const r = cv.getBoundingClientRect();
    const evs = (e as PointerEvent).getCoalescedEvents?.() ?? [e];
    for (const ev of evs.length ? evs : [e]) {
      const p = { x: ev.clientX - r.left, y: ev.clientY - r.top, t: ev.timeStamp };
      trail.push(p);
      meter.push(p);
    }
  });
  cv.addEventListener('pointerleave', () => !bot && meter.reset());

  function nextBotStroke(now: number) {
    const opts: BotOpts =
      bot === 'basic' ? PRESETS.linear : { ...NO_TRICKS, curve: true, ease: true, timing: true, overshoot: Math.random() < 0.5, noise: true };
    const T = { x: 30 + Math.random() * (S.w - 60), y: 30 + Math.random() * (H - 60), r: 14 };
    const s = genBot(botPos, T, opts);
    const pause = bot === 'basic' ? 0 : 120 + Math.random() * 300;
    botT0 = now + pause;
    queue = s.pts.map((p) => ({ ...p, t: botT0 + p.t }));
    botPos = { x: T.x, y: T.y };
  }

  function setBot(kind: BotKind) {
    bot = kind;
    meter.reset();
    trail = [];
    queue = [];
    driverEl.textContent = kind === null ? 'you' : kind === 'basic' ? 'basic bot (straight lines, constant speed)' : 'humanized bot (curves, easing, random timing, gaussian noise)';
    driverEl.className = kind === null ? 'green' : kind === 'basic' ? 'red' : 'blue';
  }

  root.querySelectorAll<HTMLButtonElement>('[data-bot]').forEach((b) =>
    b.addEventListener('click', () => setBot((b.dataset.bot as BotKind) || null)),
  );

  function frame(now: number) {
    if (bot) {
      if (!queue.length) nextBotStroke(now);
      while (queue.length && queue[0].t <= now) {
        const p = queue.shift()!;
        trail.push(p);
        meter.push(p);
      }
    }
    trail = trail.filter((p) => p.t > now - 2200);
    grid(S.ctx, S.w, H);
    const col = bot === 'basic' ? C.linear : bot === 'humanized' ? C.evasive : C.you;
    for (let i = 1; i < trail.length; i++) {
      const a = 1 - (now - trail[i].t) / 2200;
      path(S.ctx, [trail[i - 1], trail[i]], col, 2, Math.max(0.05, a));
    }
    if (bot && trail.length) {
      const last = trail[trail.length - 1];
      cursor(S.ctx, last.x, last.y, col);
    }
    if (!bot && !trail.length) {
      S.ctx.font = '12px ui-monospace, Menlo, monospace';
      S.ctx.fillStyle = C.dim;
      S.ctx.fillText('move your mouse (or finger) around in here', 16, 24);
    }
    const r = meter.read(now);
    pctEl.textContent = r.pct === null ? '--' : `${r.pct}%`;
    pctEl.className = `big ${pctClass(r.pct)}`;
    wordEl.textContent = pctWord(r.pct);
    wordEl.className = pctClass(r.pct);
    barEl.style.width = `${r.pct ?? 0}%`;
    barEl.className = `fill ${pctClass(r.pct)}`;
    noteEl.textContent = r.note;
    statEl.textContent = r.speed
      ? `speed ${Math.round(r.speed)} px/s · wobble ${r.rms.toFixed(2)}px · r1 ${r.ac1 === null ? 'n/a' : r.ac1.toFixed(2)} · straightness ${Math.round(r.straight * 100)}%`
      : '';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ race

type Racer = 'you' | 'linear' | 'bezier' | 'evasive' | 'replay';
const RACER_LABEL: Record<Racer, string> = {
  you: 'you',
  linear: 'linear bot',
  bezier: 'bezier bot',
  evasive: 'evasive bot',
  replay: 'replay bot',
};
const RACER_DESC: Record<Racer, string> = {
  you: 'a human hand',
  linear: 'selenium-style moveTo: straight line, constant speed, instant click',
  bezier: 'ghost-cursor style: curved path, ease in/out',
  evasive: 'humanizer: curves, overshoot, random delays, gaussian noise, misses center',
  replay: 'replays one of your earlier strokes, rotated and scaled to the new target',
};

export interface RaceStore {
  recordings: Stroke[];
}

export function mountRace(root: HTMLElement, store: RaceStore, streams: Streams) {
  const cv = root.querySelector('canvas') as HTMLCanvasElement;
  const status = root.querySelector('[data-status]') as HTMLElement;
  const tbody = root.querySelector('[data-results]') as HTMLElement;
  const sessEl = root.querySelector('[data-session]') as HTMLElement;
  const roundEl = root.querySelector('[data-round]') as HTMLElement;
  const H = 380;
  let S = setup(cv, H);
  addEventListener('resize', () => (S = setup(cv, H)));
  cv.style.touchAction = 'none';

  type State = 'arm' | 'running' | 'done';
  let state: State = 'arm';
  let start = { x: 70, y: H / 2 };
  let target = { x: 600, y: 120, r: 18 };
  let shownAt = 0;
  let you: Stroke | null = null;
  let downAt = 0;
  let youDone = false;
  let bots: { kind: Racer; s: Stroke }[] = [];
  let round = 0;
  const history: Record<Racer, Stroke[]> = { you: [], linear: [], bezier: [], evasive: [], replay: [] };
  const finishTimes: Partial<Record<Racer, number>> = {};

  function newRound() {
    state = 'arm';
    start = { x: 40 + Math.random() * Math.min(160, S.w * 0.2), y: 50 + Math.random() * (H - 100) };
    let tries = 0;
    do {
      target = { x: S.w * 0.45 + Math.random() * (S.w * 0.5 - 30), y: 40 + Math.random() * (H - 80), r: 16 + Math.random() * 6 };
      tries++;
    } while (Math.hypot(target.x - start.x, target.y - start.y) < Math.min(260, S.w * 0.4) && tries < 30);
    you = null;
    youDone = false;
    bots = [];
    status.innerHTML = '<span class="dim">click the</span> <span class="green">start dot</span><span class="dim">, then click the orange target as it appears. bots start the moment you release.</span>';
  }

  function local(e: PointerEvent) {
    const r = cv.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  cv.addEventListener('pointerdown', (e) => {
    const p = local(e);
    if (state === 'arm' && Math.hypot(p.x - start.x, p.y - start.y) <= 18) {
      state = 'running';
      cv.setPointerCapture(e.pointerId);
      return;
    }
    if (state === 'running' && you && shownAt && Math.hypot(p.x - target.x, p.y - target.y) <= target.r + 4) {
      you.click = p;
      you.pts.push({ ...p, t: e.timeStamp - shownAt });
      downAt = e.timeStamp;
    }
  });

  cv.addEventListener('pointerup', (e) => {
    if (state === 'running' && !shownAt) {
      // released on the start dot: show target, launch bots
      shownAt = e.timeStamp;
      const p0 = local(e);
      you = { pts: [{ ...p0, t: 0 }], start: p0, target: { ...target } };
      const kinds: Racer[] = ['linear', 'bezier', 'evasive'];
      if (store.recordings.length) kinds.push('replay');
      bots = kinds.map((k) => ({
        kind: k,
        s: k === 'replay' ? genBot(start, target, { ...NO_TRICKS, replay: true }, store.recordings) : genBot(start, target, PRESETS[k as 'linear']),
      }));
      status.innerHTML = '<span class="yellow">go!</span>';
      return;
    }
    if (state === 'running' && you?.click && !youDone) {
      you.dwell = e.timeStamp - downAt;
      youDone = true;
      finishTimes.you = downAt - shownAt;
    }
  });

  cv.addEventListener('pointermove', (e) => {
    if (state !== 'running' || !you || !shownAt || you.click) return;
    const r = cv.getBoundingClientRect();
    const evs = e.getCoalescedEvents?.() ?? [e];
    for (const ev of evs.length ? evs : [e]) you.pts.push({ x: ev.clientX - r.left, y: ev.clientY - r.top, t: ev.timeStamp - shownAt });
  });

  function botEnd(s: Stroke) {
    return s.pts[s.pts.length - 1].t + (s.dwell ?? 0);
  }

  function finish() {
    state = 'done';
    round++;
    roundEl.textContent = String(round);
    const rows: { kind: Racer; s: Stroke; t: number }[] = [];
    if (you && youDone) rows.push({ kind: 'you', s: you, t: finishTimes.you ?? 0 });
    for (const b of bots) rows.push({ kind: b.kind, s: b.s, t: b.s.pts[b.s.pts.length - 1].t });
    const fastest = [...rows].sort((a, b) => a.t - b.t)[0]?.kind;
    tbody.innerHTML = rows
      .map(({ kind, s, t }) => {
        const f = features(s);
        const sc = scoreStroke(f);
        const weakest = [...sc.checks].sort((a, b) => a.score - b.score)[0];
        history[kind].push(s);
        return `<tr>
          <td><span style="color:${C[kind]}">■</span> ${RACER_LABEL[kind]}${kind === fastest ? ' <span class="mute">(fastest)</span>' : ''}</td>
          <td>${Math.round(t)}ms</td>
          <td class="${pctClass(sc.pct)}"><b>${sc.pct}%</b></td>
          <td>${Math.round(f.efficiency * 100)}%</td>
          <td>${f.submovements}</td>
          <td>${Math.round(f.reaction)}ms</td>
          <td>${Math.round(f.clickOffset * 100)}%</td>
          <td class="dim">${weakest && weakest.score < 1 ? `${weakest.label}: ${weakest.note}` : 'nothing stood out'}</td>
        </tr>`;
      })
      .join('');
    if (you && youDone) {
      store.recordings.push(you);
      if (store.recordings.length > 10) store.recordings.shift();
    }
    const yourPct = you && youDone ? scoreStroke(features(you)).pct : null;
    status.innerHTML =
      (fastest && fastest !== 'you' ? `<span class="dim">you lost the race to the ${RACER_LABEL[fastest]}. </span>` : '') +
      (yourPct !== null ? `<span class="${pctClass(yourPct)}">you scored ${yourPct}% human.</span> <span class="dim">speed was never the signal.</span>` : '<span class="red">round timed out.</span>') +
      ' <span class="dim">click the start dot for another round.</span>';
    renderSession();
    setTimeout(() => {
      shownAt = 0;
      newRound();
    }, 50);
  }

  function renderSession() {
    const racers: Racer[] = ['you', 'linear', 'bezier', 'evasive', 'replay'];
    const enough = history.you.length >= 3;
    if (!enough) {
      sessEl.innerHTML = `<p class="dim">play ${3 - history.you.length} more round${3 - history.you.length === 1 ? '' : 's'} to unlock the session view. one stroke can be faked; a session is much harder.</p>`;
      return;
    }
    sessEl.innerHTML = racers
      .filter((k) => history[k].length >= 2)
      .map((k) => {
        const r = sessionChecks(history[k], k === 'you' ? streams.others() : null);
        const avg = Math.round(history[k].map((s) => scoreStroke(features(s)).pct).reduce((a, b) => a + b, 0) / history[k].length);
        const verdict = r.flagged ? '<span class="red">flagged across the session</span>' : k === 'you' ? '<span class="green">consistent with a human session</span>' : '<span class="yellow">passes this toy\'s pointer checks</span>';
        return `<div class="sess">
          <div><span style="color:${C[k]}">■</span> <b>${RACER_LABEL[k]}</b> <span class="mute">· ${history[k].length} strokes · avg stroke ${avg}% · ${RACER_DESC[k]}</span></div>
          <div>${verdict}</div>
          <ul class="checks">${r.checks
            .map((c) => `<li class="${c.state}"><span class="mark">${c.state === 'pass' ? '✓' : c.state === 'fail' ? '✗' : '–'}</span> ${c.label} <span class="mute">· ${c.detail}</span></li>`)
            .join('')}</ul>
        </div>`;
      })
      .join('');
  }

  function frame(now: number) {
    grid(S.ctx, S.w, H);
    const ctx = S.ctx;
    // start dot
    ctx.beginPath();
    ctx.arc(start.x, start.y, 10, 0, Math.PI * 2);
    ctx.fillStyle = state === 'arm' ? C.you : '#2a3a30';
    ctx.fill();
    if (state === 'arm') label(ctx, 'start', start.x, start.y, C.you);
    if (state === 'running' && shownAt) {
      const el = now - shownAt;
      ctx.beginPath();
      ctx.arc(target.x, target.y, target.r, 0, Math.PI * 2);
      ctx.strokeStyle = C.target;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(target.x, target.y, 2.5, 0, Math.PI * 2);
      ctx.fillStyle = C.target;
      ctx.fill();
      let allBotsDone = true;
      for (const b of bots) {
        const vis = b.s.pts.filter((p) => p.t <= el);
        if (el < botEnd(b.s)) allBotsDone = false;
        path(ctx, vis, C[b.kind], 1.6, 0.9);
        const last = vis[vis.length - 1] ?? start;
        cursor(ctx, last.x, last.y, C[b.kind]);
        if (b.s.click && el >= b.s.pts[b.s.pts.length - 1].t) {
          ctx.beginPath();
          ctx.arc(b.s.click.x, b.s.click.y, 4, 0, Math.PI * 2);
          ctx.strokeStyle = C[b.kind];
          ctx.stroke();
        }
      }
      if (you) {
        path(ctx, you.pts, C.you, 2, 1);
        if (you.click) {
          ctx.beginPath();
          ctx.arc(you.click.x, you.click.y, 4, 0, Math.PI * 2);
          ctx.strokeStyle = C.you;
          ctx.stroke();
        }
      }
      if ((youDone && allBotsDone) || el > 8000) finish();
    }
    requestAnimationFrame(frame);
  }
  newRound();
  renderSession();
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------ workshop

const TRICKS: { key: keyof BotOpts; label: string; cost: string }[] = [
  { key: 'curve', label: 'curve the path (bezier)', cost: 'random bezier control points per move' },
  { key: 'ease', label: 'ease in / ease out', cost: 'an acceleration model' },
  { key: 'timing', label: 'random timing', cost: 'reaction delays, step jitter, press lengths' },
  { key: 'miss', label: 'miss the center', cost: 'a click-scatter model' },
  { key: 'overshoot', label: 'overshoot and correct', cost: 'a two-phase aim + correction planner' },
  { key: 'noise', label: 'gaussian noise', cost: 'random jitter on every point' },
  { key: 'tremor', label: 'tremor model (8-12 Hz)', cost: 'a physiological tremor simulator' },
  { key: 'replay', label: 'replay a real human', cost: 'a library of recorded human sessions' },
];

export function mountWorkshop(root: HTMLElement, store: RaceStore) {
  const box = root.querySelector('[data-tricks]') as HTMLElement;
  const cv = root.querySelector('canvas') as HTMLCanvasElement;
  const out = root.querySelector('[data-out]') as HTMLElement;
  const runBtn = root.querySelector('[data-run]') as HTMLButtonElement;
  const H = 260;
  let S = setup(cv, H);
  let last: { strokes: Stroke[]; pcts: number[] } | null = null;
  addEventListener('resize', () => {
    S = setup(cv, H);
    draw();
  });

  box.innerHTML = TRICKS.map(
    (t) => `<label class="trick"><input type="checkbox" data-k="${t.key}"> ${t.label}</label>`,
  ).join('');
  const inputs = [...box.querySelectorAll<HTMLInputElement>('input')];
  const replayIn = inputs.find((i) => i.dataset.k === 'replay')!;
  replayIn.addEventListener('change', () => inputs.forEach((i) => i !== replayIn && (i.disabled = replayIn.checked)));

  root.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      const p = b.dataset.preset!;
      const on: Partial<BotOpts> = p === 'none' ? {} : p === 'evasive' ? PRESETS.evasive : { ...PRESETS.evasive, noise: false, tremor: true };
      inputs.forEach((i) => {
        i.checked = !!on[i.dataset.k as keyof BotOpts];
        i.disabled = false;
      });
      run();
    }),
  );

  function draw() {
    grid(S.ctx, S.w, H);
    if (!last) {
      S.ctx.font = '12px ui-monospace, Menlo, monospace';
      S.ctx.fillStyle = C.dim;
      S.ctx.fillText('your bot\'s 8 strokes will show up here', 16, 24);
      return;
    }
    const { strokes, pcts } = last;
    const cols = 4;
    const cw = S.w / cols;
    const ch = H / 2;
    strokes.forEach((s, i) => {
      const ox = (i % cols) * cw;
      const oy = Math.floor(i / cols) * ch;
      const sc = Math.min((cw - 16) / 640, (ch - 16) / 300);
      const tf = (p: { x: number; y: number }) => ({ x: ox + 8 + p.x * sc, y: oy + 8 + p.y * sc });
      S.ctx.strokeStyle = C.grid;
      S.ctx.strokeRect(ox + 2, oy + 2, cw - 4, ch - 4);
      const t = tf(s.target);
      S.ctx.beginPath();
      S.ctx.arc(t.x, t.y, s.target.r * sc, 0, Math.PI * 2);
      S.ctx.strokeStyle = C.target;
      S.ctx.stroke();
      const col = pcts[i] >= 70 ? C.you : pcts[i] >= 40 ? C.bezier : C.linear;
      path(S.ctx, s.pts.map(tf), col, 1.4);
      S.ctx.font = '11px ui-monospace, Menlo, monospace';
      S.ctx.fillStyle = col;
      S.ctx.fillText(`${pcts[i]}%`, ox + 8, oy + ch - 10);
    });
  }

  function run() {
    const o: BotOpts = { ...NO_TRICKS };
    inputs.forEach((i) => ((o as unknown as Record<string, boolean>)[i.dataset.k!] = i.checked));
    if (o.replay && !store.recordings.length) {
      out.innerHTML = '<p class="yellow">no recordings yet. play a few rounds of the race above first, then the replay bot can steal your strokes.</p>';
      return;
    }
    const strokes: Stroke[] = [];
    for (let i = 0; i < 8; i++) {
      const Sx = { x: 40 + Math.random() * 120, y: 40 + Math.random() * 220 };
      const T = { x: 380 + Math.random() * 220, y: 30 + Math.random() * 240, r: 18 };
      strokes.push(genBot(Sx, T, o, store.recordings));
    }
    const pcts = strokes.map((s) => scoreStroke(features(s)).pct);
    last = { strokes, pcts };
    draw();
    const avg = Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length);
    const sess = sessionChecks(strokes, null);
    const used = TRICKS.filter((t) => o[t.key] && (!o.replay || t.key === 'replay'));
    const pointerPass = !sess.flagged;
    out.innerHTML = `
      <table class="kv">
        <tr><td>avg single-stroke score</td><td class="${pctClass(avg)}">${avg}% human</td></tr>
        <tr><td>session verdict</td><td>${
          pointerPass
            ? '<span class="yellow">passes this toy\'s pointer checks</span>'
            : '<span class="red">flagged across the session</span>'
        }</td></tr>
        <tr><td>what you had to build</td><td>${used.length ? used.map((t) => t.cost).join('<br>') : '<span class="mute">nothing: a straight line at constant speed</span>'}</td></tr>
      </table>
      <ul class="checks">${sess.checks
        .map((c) => `<li class="${c.state}"><span class="mark">${c.state === 'pass' ? '✓' : c.state === 'fail' ? '✗' : '–'}</span> ${c.label} <span class="mute">· ${c.detail}</span></li>`)
        .join('')}</ul>
      ${
        pointerPass
          ? `<div class="callout warn"><b>nice bot.</b> you beat a toy with four checks, and it only cost you ${used.length} subsystem${used.length === 1 ? '' : 's'}. it still only produced pointer events. to survive a real session it now also needs believable keystroke rhythm, scroll, focus and visibility that agree with the pointer, a consistent browser environment, valid timings, a clean ip, and a tls fingerprint that matches its user agent, on every request, in every session, at scale. that is the cost curve precursor is built to bend.</div>`
          : `<div class="callout info">one stroke can be faked. a session leaves a pattern: the same noise distribution, the same shape, the same timing, over and over. that's why precursor scores the session, not the click.</div>`
      }`;
  }

  runBtn.addEventListener('click', run);
  draw();
}
