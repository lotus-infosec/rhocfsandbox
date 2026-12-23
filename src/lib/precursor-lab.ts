// precursor-lab.ts
// A teaching model of behavioral bot detection. Runs entirely in the
// visitor's browser and sends nothing anywhere. It is NOT Cloudflare's
// Precursor model: it only illustrates the kind of physics Precursor's
// evaluators look at (path shape, speed profile, tremor, timing, repetition).
// Thresholds are tuned by eye so a normal human lands high and the stock
// bots land low; tweak THRESH if your mouse disagrees.

export type Pt = { x: number; y: number; t: number };

export interface Stroke {
  pts: Pt[]; // t is ms relative to the moment the target appeared
  start: { x: number; y: number };
  target: { x: number; y: number; r: number };
  click?: { x: number; y: number };
  dwell?: number | null; // ms between press and release on the target
}

export interface Features {
  efficiency: number; // chord / path length (1 = perfectly straight)
  velCV: number; // speed coefficient of variation
  submovements: number; // speed peaks (primary move + corrections)
  jitterRms: number; // rms of perpendicular acceleration (px)
  jitterAc1: number | null; // lag-1 autocorrelation of that signal
  jitterN: number; // how many samples the wobble estimate is based on
  reaction: number; // ms from target shown to movement onset
  clickOffset: number; // click distance from center / radius
  dwell: number | null;
  duration: number; // ms from onset to click
  pathLen: number;
}

export interface Check {
  key: string;
  label: string;
  value: string;
  score: number; // 0..1, 1 = human-like
  note: string;
}

export const THRESH = {
  straight: 0.995,
  nearStraight: 0.985,
  flatSpeed: 0.12,
  lowSpeedVar: 0.3,
  smoothRms: 0.08,
  smoothCurveAc1: 0.95,
  whiteNoiseAc1: -0.2,
  instantReaction: 100,
  fastReaction: 170,
  deadCenter: 0.04,
  zeroDwell: 20,
  repeatShape: 0.003,
  timingCV: 0.12,
};

const W = { eff: 1, vel: 1, sub: 1, jit: 1.5, react: 1, click: 1, dwell: 0.75 };

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

function mean(a: number[]) {
  return a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0;
}
function std(a: number[]) {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(mean(a.map((v) => (v - m) ** 2)));
}
function ac1(a: number[]): number | null {
  if (a.length < 6) return null;
  const m = mean(a);
  let num = 0;
  let den = 0;
  for (let i = 0; i < a.length; i++) {
    den += (a[i] - m) ** 2;
    if (i > 0) num += (a[i] - m) * (a[i - 1] - m);
  }
  return den > 1e-9 ? num / den : null;
}

// Resample a timestamped path onto a uniform time grid (linear interpolation).
export function resample(pts: Pt[], dt = 16): Pt[] {
  if (pts.length < 2) return pts.slice();
  const out: Pt[] = [];
  let j = 0;
  for (let t = pts[0].t; t <= pts[pts.length - 1].t; t += dt) {
    while (j < pts.length - 2 && pts[j + 1].t < t) j++;
    const a = pts[j];
    const b = pts[j + 1];
    const span = b.t - a.t;
    const u = span > 0 ? Math.min(1, Math.max(0, (t - a.t) / span)) : 0;
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, t });
  }
  return out;
}

// Drop events closer than minDt to the previous kept one. Used for the wobble
// signal instead of interpolation, because interpolating would blend software
// noise between neighbours and hide its signature.
export function decimate(pts: Pt[], minDt = 12): Pt[] {
  const out: Pt[] = [];
  for (const p of pts) if (!out.length || p.t - out[out.length - 1].t >= minDt) out.push(p);
  return out;
}

function speeds(rs: Pt[]): number[] {
  const v: number[] = [];
  for (let i = 1; i < rs.length; i++) v.push(dist(rs[i], rs[i - 1]) / Math.max(1, rs[i].t - rs[i - 1].t));
  return v;
}

function smooth3(a: number[]) {
  return a.map((_, i) => mean(a.slice(Math.max(0, i - 1), i + 2)));
}

function countPeaks(v: number[]): number {
  if (v.length < 3) return v.length ? 1 : 0;
  const max = Math.max(...v);
  if (max <= 0) return 0;
  const peaks: number[] = [];
  for (let i = 1; i < v.length - 1; i++) {
    if (v[i] > v[i - 1] && v[i] >= v[i + 1] && v[i] > 0.2 * max) peaks.push(i);
  }
  // merge peaks that are not separated by a real valley
  let count = peaks.length ? 1 : 0;
  for (let k = 1; k < peaks.length; k++) {
    const a = peaks[k - 1];
    const b = peaks[k];
    const valley = Math.min(...v.slice(a, b + 1));
    if (valley < 0.75 * Math.min(v[a], v[b])) count++;
  }
  return count;
}

// Perpendicular component of the second difference: how the path "wobbles"
// sideways. A hand has tremor (smooth-ish, positively correlated); a straight
// line has none; software noise is white (strongly negative lag-1).
export function wobble(rs: Pt[], minSpeed = 0.12): number[] {
  const out: number[] = [];
  for (let i = 2; i < rs.length - 2; i++) {
    // direction from a wider window so the noise being measured doesn't
    // also distort the reference direction
    const dx = rs[i + 2].x - rs[i - 2].x;
    const dy = rs[i + 2].y - rs[i - 2].y;
    const n = Math.hypot(dx, dy);
    const dt = rs[i + 2].t - rs[i - 2].t || 1;
    if (n < 0.5 || n / dt < minSpeed) continue; // slow: pixel quantization dominates
    // skip sharp corners (direction reversals, chained moves): a kink is not tremor
    const ix = rs[i].x - rs[i - 2].x;
    const iy = rs[i].y - rs[i - 2].y;
    const ox = rs[i + 2].x - rs[i].x;
    const oy = rs[i + 2].y - rs[i].y;
    const nn = Math.hypot(ix, iy) * Math.hypot(ox, oy);
    if (nn > 0 && (ix * ox + iy * oy) / nn < 0.5) continue;
    const ax = rs[i + 1].x - 2 * rs[i].x + rs[i - 1].x;
    const ay = rs[i + 1].y - 2 * rs[i].y + rs[i - 1].y;
    out.push((ax * -dy + ay * dx) / n);
  }
  return out;
}

export function features(s: Stroke): Features {
  const p = s.pts;
  let onsetIdx = p.findIndex((q) => dist(q, s.start) > 3);
  if (onsetIdx < 0) onsetIdx = Math.max(0, p.length - 1);
  const onset = p[onsetIdx]?.t ?? 0;
  const moving = p.slice(Math.max(0, onsetIdx - 1));
  let len = 0;
  for (let i = 1; i < moving.length; i++) len += dist(moving[i], moving[i - 1]);
  const end = s.click ?? p[p.length - 1] ?? s.start;
  const chord = dist(moving[0] ?? s.start, end);
  const rs = resample(moving, 16);
  const v = smooth3(speeds(rs));
  const vm = mean(v);
  const wob = wobble(decimate(moving.slice(0, -1)));
  const rms = Math.sqrt(mean(wob.map((x) => x * x)));
  return {
    efficiency: len > 0 ? Math.min(1, chord / len) : 1,
    velCV: vm > 0 ? std(v) / vm : 0,
    submovements: countPeaks(v),
    jitterRms: rms,
    jitterAc1: rms > THRESH.smoothRms ? ac1(wob) : null,
    jitterN: wob.length,
    reaction: onset,
    clickOffset: s.click ? dist(s.click, s.target) / s.target.r : 0,
    dwell: s.dwell ?? null,
    duration: (p[p.length - 1]?.t ?? onset) - onset,
    pathLen: len,
  };
}

export function jitterVerdict(f: { jitterRms: number; jitterAc1: number | null; jitterN: number }): { score: number; note: string } {
  if (f.jitterN < 4) return { score: 0.6, note: 'too slow or short to tell' };
  if (f.jitterRms < THRESH.smoothRms) return { score: 0.1, note: 'no tremor at all: machine-smooth' };
  if (f.jitterAc1 === null) return { score: 0.6, note: 'too short to tell' };
  if (f.jitterAc1 > THRESH.smoothCurveAc1) return { score: 0.25, note: 'mathematically smooth curve' };
  if (f.jitterAc1 < THRESH.whiteNoiseAc1) return { score: 0.25, note: 'white noise: added by software, not a hand' };
  return { score: 1, note: 'tremor-like wobble' };
}

export function scoreStroke(f: Features): { pct: number; checks: Check[] } {
  const checks: Check[] = [];
  const eff =
    f.efficiency > THRESH.straight
      ? { s: 0.05, n: 'perfectly straight line' }
      : f.efficiency > THRESH.nearStraight
        ? { s: 0.5, n: 'near-optimal route' }
        : { s: 1, n: 'arcs and wanders, like a wrist pivot' };
  checks.push({ key: 'eff', label: 'path efficiency', value: `${Math.round(f.efficiency * 100)}%`, score: eff.s, note: eff.n });

  const vel =
    f.velCV < THRESH.flatSpeed
      ? { s: 0.05, n: 'constant speed' }
      : f.velCV < THRESH.lowSpeedVar
        ? { s: 0.5, n: 'barely varies' }
        : { s: 1, n: 'accelerates and brakes' };
  checks.push({ key: 'vel', label: 'speed variation', value: f.velCV.toFixed(2), score: vel.s, note: vel.n });

  const sub =
    f.submovements <= 1 ? { s: 0.35, n: 'one clean motion' } : f.submovements === 2 ? { s: 0.85, n: 'aim + one correction' } : { s: 1, n: 'aim + corrections' };
  checks.push({ key: 'sub', label: 'submovements', value: String(f.submovements), score: sub.s, note: sub.n });

  const j = jitterVerdict(f);
  checks.push({
    key: 'jit',
    label: 'tremor',
    value: f.jitterAc1 === null ? `${f.jitterRms.toFixed(2)}px` : `${f.jitterRms.toFixed(2)}px / r1 ${f.jitterAc1.toFixed(2)}`,
    score: j.score,
    note: j.note,
  });

  const re =
    f.reaction < THRESH.instantReaction
      ? { s: 0.05, n: 'moved before a human could see it' }
      : f.reaction < THRESH.fastReaction
        ? { s: 0.5, n: 'suspiciously fast' }
        : f.reaction <= 2000
          ? { s: 1, n: 'normal perception delay' }
          : { s: 0.8, n: 'slow start' };
  checks.push({ key: 'react', label: 'reaction time', value: `${Math.round(f.reaction)}ms`, score: re.s, note: re.n });

  const cl = f.clickOffset < THRESH.deadCenter ? { s: 0.1, n: 'dead center, every time' } : { s: 1, n: 'off-center, like a person' };
  checks.push({ key: 'click', label: 'click offset', value: `${Math.round(f.clickOffset * 100)}% of radius`, score: cl.s, note: cl.n });

  if (f.dwell !== null) {
    const dw = f.dwell < THRESH.zeroDwell ? { s: 0.1, n: 'zero-length press' } : f.dwell > 1000 ? { s: 0.6, n: 'long hold' } : { s: 1, n: 'normal press' };
    checks.push({ key: 'dwell', label: 'press length', value: `${Math.round(f.dwell)}ms`, score: dw.s, note: dw.n });
  }

  let num = 0;
  let den = 0;
  for (const c of checks) {
    const w = (W as Record<string, number>)[c.key] ?? 1;
    num += w * c.score;
    den += w;
  }
  const pct = Math.max(1, Math.min(99, Math.round((100 * num) / den)));
  return { pct, checks };
}

// ---------------------------------------------------------------- session view

function normalizedShape(s: Stroke, n = 32): { x: number; y: number }[] {
  const end = s.click ?? s.target;
  const ang = Math.atan2(end.y - s.start.y, end.x - s.start.x);
  const sc = dist(s.start, end) || 1;
  const c = Math.cos(-ang);
  const si = Math.sin(-ang);
  const pts = s.pts.map((p) => {
    const x = (p.x - s.start.x) / sc;
    const y = (p.y - s.start.y) / sc;
    return { x: x * c - y * si, y: x * si + y * c };
  });
  // resample by arc length so timing differences don't matter
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + dist(pts[i], pts[i - 1]));
  const total = cum[cum.length - 1] || 1;
  const out: { x: number; y: number }[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const target = (total * k) / (n - 1);
    while (j < cum.length - 2 && cum[j + 1] < target) j++;
    const seg = cum[j + 1] - cum[j] || 1;
    const u = Math.min(1, Math.max(0, (target - cum[j]) / seg));
    const a = pts[j] ?? { x: 0, y: 0 };
    const b = pts[j + 1] ?? a;
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return out;
}

export function closestPair(strokes: Stroke[]): number | null {
  if (strokes.length < 2) return null;
  const shapes = strokes.map((s) => normalizedShape(s));
  let best = Infinity;
  for (let a = 0; a < shapes.length; a++)
    for (let b = a + 1; b < shapes.length; b++) {
      const d = mean(shapes[a].map((p, i) => dist(p, shapes[b][i])));
      if (d < best) best = d;
    }
  return best;
}

export interface SessionCheck {
  label: string;
  state: 'pass' | 'fail' | 'na';
  detail: string;
}

export function sessionChecks(strokes: Stroke[], otherStreams: string[] | null): { checks: SessionCheck[]; flagged: boolean } {
  const feats = strokes.map(features);
  const checks: SessionCheck[] = [];

  // 1. noise physics, consistently
  const verdicts = feats.map(jitterVerdict);
  const good = verdicts.filter((v) => v.score === 1).length;
  const worst = verdicts.find((v) => v.score < 1)?.note ?? '';
  checks.push({
    label: 'wobble looks like a hand, stroke after stroke',
    state: good / Math.max(1, feats.length) >= 0.6 ? 'pass' : 'fail',
    detail: `${good}/${feats.length} strokes tremor-like${good / Math.max(1, feats.length) < 0.6 && worst ? `; typical: ${worst}` : ''}`,
  });

  // 2. never the same twice
  const d = closestPair(strokes);
  const match = d === null ? 0 : Math.max(0, Math.round((1 - Math.min(1, d / 0.06)) * 100));
  checks.push({
    label: 'never draws the same path twice',
    state: d !== null && d < THRESH.repeatShape ? 'fail' : 'pass',
    detail: d === null ? 'need 2+ strokes' : `closest two strokes: ${match}% identical in shape`,
  });

  // 3. timing varies
  const reacts = feats.map((f) => f.reaction);
  const dwells = feats.map((f) => f.dwell).filter((x): x is number => x !== null);
  const rcv = mean(reacts) > 0 ? std(reacts) / mean(reacts) : 0;
  const dcv = dwells.length && mean(dwells) > 0 ? std(dwells) / mean(dwells) : 0;
  checks.push({
    label: 'timing varies like a person',
    state: rcv >= THRESH.timingCV && (dwells.length === 0 || dcv >= THRESH.timingCV) ? 'pass' : 'fail',
    detail: `reaction cv ${rcv.toFixed(2)}${dwells.length ? `, press cv ${dcv.toFixed(2)}` : ''} (constant = 0.00)`,
  });

  // 4. other input streams (cross-referenced by precursor; not simulated for bots)
  if (otherStreams === null) {
    checks.push({ label: 'other input streams (scroll, keys, focus, visibility)', state: 'na', detail: 'pointer only: this bot did not even try' });
  } else {
    checks.push({
      label: 'other input streams (scroll, keys, focus, visibility)',
      state: otherStreams.length ? 'pass' : 'fail',
      detail: otherStreams.length ? `seen on this page: ${otherStreams.join(', ')}` : 'pointer only so far (scroll or type something)',
    });
  }

  return { checks, flagged: checks.some((c) => c.state === 'fail') };
}

// ---------------------------------------------------------------- bots

export interface BotOpts {
  curve: boolean; // bezier path instead of a straight line
  ease: boolean; // accelerate / decelerate
  timing: boolean; // random reaction delay, step jitter, press length
  miss: boolean; // don't click dead center
  overshoot: boolean; // fly past and correct back
  noise: boolean; // gaussian jitter on every point
  tremor: boolean; // 8-12 Hz sinusoidal wobble
  replay: boolean; // replay a recorded human stroke
}

export const NO_TRICKS: BotOpts = { curve: false, ease: false, timing: false, miss: false, overshoot: false, noise: false, tremor: false, replay: false };

export const PRESETS: Record<'linear' | 'bezier' | 'evasive', BotOpts> = {
  linear: { ...NO_TRICKS },
  bezier: { ...NO_TRICKS, curve: true, ease: true },
  evasive: { ...NO_TRICKS, curve: true, ease: true, timing: true, miss: true, overshoot: true, noise: true },
};

function gauss(rnd: () => number) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rnd();
  while (v === 0) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const easeInOut = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

function bezier(p0: Pt | { x: number; y: number }, p1: { x: number; y: number }, p2: { x: number; y: number }, p3: { x: number; y: number }, u: number) {
  const a = (1 - u) ** 3;
  const b = 3 * (1 - u) ** 2 * u;
  const c = 3 * (1 - u) * u * u;
  const d = u ** 3;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}

function segment(
  from: { x: number; y: number },
  to: { x: number; y: number },
  o: BotOpts,
  rnd: () => number,
): (u: number) => { x: number; y: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.hypot(dx, dy) || 1;
  const nx = -dy / d;
  const ny = dx / d;
  if (!o.curve) return (u) => ({ x: from.x + dx * u, y: from.y + dy * u });
  const side = rnd() < 0.5 ? -1 : 1;
  const k1 = side * (0.08 + rnd() * 0.17) * d;
  const k2 = side * (0.04 + rnd() * 0.12) * d;
  const c1 = { x: from.x + dx * 0.3 + nx * k1, y: from.y + dy * 0.3 + ny * k1 };
  const c2 = { x: from.x + dx * 0.7 + nx * k2, y: from.y + dy * 0.7 + ny * k2 };
  return (u) => bezier(from, c1, c2, to, u);
}

export function replayStroke(rec: Stroke, S: { x: number; y: number }, T: { x: number; y: number; r: number }): Stroke {
  const recEnd = rec.target;
  const a0 = Math.atan2(recEnd.y - rec.start.y, recEnd.x - rec.start.x);
  const a1 = Math.atan2(T.y - S.y, T.x - S.x);
  const sc = dist(S, T) / (dist(rec.start, recEnd) || 1);
  const c = Math.cos(a1 - a0);
  const s = Math.sin(a1 - a0);
  const map = (p: { x: number; y: number }) => {
    const x = (p.x - rec.start.x) * sc;
    const y = (p.y - rec.start.y) * sc;
    return { x: S.x + x * c - y * s, y: S.y + x * s + y * c };
  };
  return {
    pts: rec.pts.map((p) => ({ ...map(p), t: p.t })),
    start: { ...S },
    target: { ...T },
    click: rec.click ? map(rec.click) : { x: T.x, y: T.y },
    dwell: rec.dwell ?? null,
  };
}

export function genBot(
  S: { x: number; y: number },
  T: { x: number; y: number; r: number },
  o: BotOpts,
  recordings: Stroke[] = [],
  rnd: () => number = Math.random,
): Stroke {
  if (o.replay && recordings.length) {
    return replayStroke(recordings[Math.floor(rnd() * recordings.length)], S, T);
  }
  const reaction = o.timing ? 180 + rnd() * 320 : o.curve ? 40 : 16;
  let C = { x: T.x, y: T.y };
  if (o.miss) {
    const ang = rnd() * Math.PI * 2;
    const rr = Math.min(0.85, Math.abs(gauss(rnd)) * 0.3 + 0.08) * T.r;
    C = { x: T.x + Math.cos(ang) * rr, y: T.y + Math.sin(ang) * rr };
  }
  const d = dist(S, C);
  const D = o.curve || o.ease ? 280 + 0.5 * d : Math.max(150, d / 1.3);
  const segs: { f: (u: number) => { x: number; y: number }; dur: number }[] = [];
  if (o.overshoot) {
    const ux = (C.x - S.x) / (d || 1);
    const uy = (C.y - S.y) / (d || 1);
    const over = d * (0.05 + rnd() * 0.07);
    const side = (rnd() - 0.5) * 0.06 * d;
    const A = { x: C.x + ux * over - uy * side, y: C.y + uy * over + ux * side };
    segs.push({ f: segment(S, A, o, rnd), dur: D * 0.8 });
    segs.push({ f: segment(A, C, { ...o, curve: false }, rnd), dur: D * 0.35 });
  } else {
    segs.push({ f: segment(S, C, o, rnd), dur: D });
  }

  const dirx = (C.x - S.x) / (d || 1);
  const diry = (C.y - S.y) / (d || 1);
  const trF = 8 + rnd() * 4;
  const trA = 0.6 + rnd() * 0.5;
  const trP = rnd() * Math.PI * 2;

  const pts: Pt[] = [{ x: S.x, y: S.y, t: 0 }];
  let t = reaction;
  pts.push({ x: S.x, y: S.y, t });
  for (const sg of segs) {
    let el = 0;
    while (el < sg.dur) {
      const step = o.timing ? 16 + (rnd() - 0.5) * 8 : 16;
      el = Math.min(sg.dur, el + step);
      t += step;
      const u = el / sg.dur;
      const q = sg.f(o.ease ? easeInOut(u) : u);
      let x = q.x;
      let y = q.y;
      if (o.noise) {
        x += gauss(rnd) * 1.2;
        y += gauss(rnd) * 1.2;
      }
      if (o.tremor) {
        const w = trA * Math.sin((2 * Math.PI * trF * t) / 1000 + trP) * (0.7 + 0.3 * Math.sin(t / 170));
        x += -diry * w + gauss(rnd) * 0.12;
        y += dirx * w + gauss(rnd) * 0.12;
      }
      pts.push({ x, y, t });
    }
  }
  pts.push({ x: C.x, y: C.y, t: t + 1 });
  const dwell = o.timing ? 60 + rnd() * 90 : o.curve ? 8 : 1;
  return { pts, start: { ...S }, target: { ...T }, click: C, dwell };
}

// ---------------------------------------------------------------- live meter

// Rolling "does this look like a hand right now" estimate for free movement.
export class LiveMeter {
  private buf: Pt[] = [];
  private ema: number | null = null;
  private emaT = 0;
  window = 1500;

  push(p: Pt) {
    this.buf.push(p);
    const cut = p.t - this.window;
    while (this.buf.length && this.buf[0].t < cut) this.buf.shift();
  }

  reset() {
    this.buf = [];
    this.ema = null;
    this.emaT = 0;
  }

  read(now: number): { pct: number | null; speed: number; rms: number; ac1: number | null; straight: number; note: string } {
    const live = this.buf.filter((p) => p.t >= now - this.window);
    const idle = !live.length || now - live[live.length - 1].t > 600;
    const rs = resample(live, 16);
    let len = 0;
    for (let i = 1; i < rs.length; i++) len += dist(rs[i], rs[i - 1]);
    if (idle || rs.length < 10 || len < 60) {
      return { pct: this.ema === null ? null : Math.round(this.ema), speed: 0, rms: 0, ac1: null, straight: 0, note: idle ? 'idle: move inside the box' : 'keep moving' };
    }
    const v = smooth3(speeds(rs));
    const vm = mean(v);
    const cv = vm > 0 ? std(v) / vm : 0;
    const wob = wobble(decimate(live));
    const rms = Math.sqrt(mean(wob.map((x) => x * x)));
    const a1 = rms > THRESH.smoothRms ? ac1(wob) : null;
    const straight = len > 0 ? dist(rs[0], rs[rs.length - 1]) / len : 1;
    if (wob.length < 4) {
      return { pct: this.ema === null ? null : Math.round(this.ema), speed: vm * 1000, rms, ac1: a1, straight, note: 'move a little faster' };
    }
    let j = jitterVerdict({ jitterRms: rms, jitterAc1: a1, jitterN: wob.length });
    // softer than the per-stroke verdict: a short window of a curved path with
    // software noise lands anywhere from -0.7 to -0.1, so grade it
    if (a1 !== null && rms >= THRESH.smoothRms && a1 <= THRESH.smoothCurveAc1) {
      const sc = Math.max(0.15, Math.min(1, 0.15 + ((a1 + 0.55) / 0.5) * 0.85));
      j = { score: sc, note: sc < 0.7 ? 'white noise: added by software, not a hand' : 'tremor-like wobble' };
    }
    const sv = cv < THRESH.flatSpeed ? 0.05 : cv < 0.25 ? 0.5 : 1;
    const ss = straight > THRESH.straight ? 0.1 : 1;
    // the wobble is the strongest single tell, so it gates the rest
    const raw = 100 * j.score * (0.6 + 0.2 * sv + 0.2 * ss);
    // time-based smoothing (~1.2s) so one lucky window doesn't swing the gauge
    const k = this.ema === null ? 1 : 1 - Math.exp(-Math.max(0, now - this.emaT) / 1200);
    this.ema = this.ema === null ? raw : this.ema + (raw - this.ema) * k;
    this.emaT = now;
    let note = j.note;
    if (j.score === 1 && sv < 1) note = 'speed too uniform';
    if (j.score === 1 && ss < 1) note = 'ruler-straight';
    return { pct: Math.max(1, Math.min(99, Math.round(this.ema))), speed: vm * 1000, rms, ac1: a1, straight, note };
  }
}
