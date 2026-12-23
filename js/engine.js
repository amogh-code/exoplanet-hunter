// JavaScript side of engine.c: moves numbers in and out of WebAssembly memory
// and runs the hunt: clean, search every orbit, refine, measure, question, repeat.
import { question, crossings, opposite } from './questions.js';

const HOUR = 1 / 24, DAY_S = 86400;
export const THRESHOLD = 7.1;                       // Kepler's own bar for "not a fluke"
const DURATIONS = [1, 1.5, 2.25, 3.4, 5, 7.5, 11, 16].map(h => h * HOUR);
const BINS = 6000, PMIN = 0.5, PMAX = 520;
export const EDGES = Float32Array.from({ length: BINS }, (_, i) => PMIN * (PMAX / PMIN) ** ((i + 1) / BINS));

export async function loadEngine(source) {
  const bytes = source instanceof ArrayBuffer || ArrayBuffer.isView(source) ? source : await (await fetch(source)).arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return new Engine(instance.exports);
}

/** Star density in units of the Sun, from surface gravity and radius. */
export const density = s => s?.logg && s?.rad ? Math.min(60, Math.max(0.003, 10 ** (s.logg - 4.438) / s.rad)) : 1;
/** Hours a planet takes to cross the middle of its star. */
export const crossing = (P, rho) => 13 * HOUR * Math.cbrt(P / 365.25 / rho);

export class Engine {
  constructor(x) { this.x = x; x.reset(); }
  get mem() { return this.x.memory.buffer; }
  put(a) { const p = this.x.alloc(a.byteLength); new a.constructor(this.mem, p, a.length).set(a); return p; }
  scratch(fn) { const m = this.x.mark(); try { return fn(); } finally { this.x.release(m); } }
  read(T, p, n) { return new T(this.mem, p, n).slice(); }

  /** The star's own slow flicker, as a trend to divide out. */
  trend(t, f, win, skip) {
    return this.scratch(() => {
      const n = t.length, pt = this.put(t), pf = this.put(f), ps = skip ? this.put(skip) : 0, o = this.x.alloc(4 * n);
      this.x.detrend(pt, pf, ps, n, win, 0.75, o); return this.read(Float32Array, o, n);
    });
  }

  /** Flattened darkness x (positive = darker) and how much each point can be trusted. */
  clean(t, f, win, skip) {
    const n = t.length, trend = this.trend(t, f, win, skip), x = new Float32Array(n), iv = new Float32Array(n);
    for (let i = 0; i < n; i++) x[i] = 1 - f[i] / trend[i];
    const sig = this.scratch(() => { const o = this.x.alloc(4 * n); this.x.local_noise(this.put(t), this.put(x), n, 12, o); return this.read(Float32Array, o, n); });
    let since = -1e9;
    for (let i = 0; i < n; i++) {
      if (i === 0 || t[i] - t[i - 1] > 0.6) since = t[i];
      if (x[i] < -4 * sig[i]) continue;                      // a flash, not a shadow
      const warm = Math.min(1, (t[i] - since) / 0.6);         // the telescope settles after every pause
      iv[i] = warm * warm / (sig[i] * sig[i]);
    }
    return { x, iv, sig, trend };
  }

  /** Splits "every orbit this star could have" into jobs of roughly equal work. */
  plan(t, rho, share = 1.5e9) {
    const span = t[t.length - 1] - t[0], jobs = [];
    DURATIONS.forEach((D, d) => {
      const at = s => 365.25 * rho * (D / (13 * HOUR * s)) ** 3;
      const lo = Math.max(PMIN, at(1.7)), hi = Math.min(PMAX, span / 2, at(0.27));
      if (hi <= lo) return;
      const step = D / (d < 1 ? 4 : 3), N = Math.ceil(span / step) + 1; let p = Math.floor(lo / step); const end = Math.ceil(hi / step);
      while (p < end) {
        const cost = N * (Math.log2(N / p) + 2) * 3, m = Math.min(end, p + Math.max(4, Math.ceil(share / cost)));
        jobs.push({ d, D, step, N, p0: p, p1: m, win: D <= 0.15 ? 0 : D <= 0.32 ? 1 : 2 }); p = m;
      }
    });
    return jobs;
  }

  /** One job. `sets` holds the light cleaned with a short, medium and long filter. */
  job(t, sets, j, cad) {
    return this.scratch(() => {
      const { x, iv } = sets[j.win], n = t.length, pad = j.N + j.p1 + 64;
      const A = this.x.alloc(4 * pad), B = this.x.alloc(4 * pad);
      new Float32Array(this.mem, A, pad).fill(0); new Float32Array(this.mem, B, pad).fill(0);
      this.x.ses_grid(this.put(t), this.put(x), this.put(iv), n, t[0], j.step, j.D, cad, j.N, A, B);
      const b = new Float32Array(this.mem, B, j.N).filter(v => v > 0).sort(), bmed = b[b.length >> 1] || 1;
      const zero = new Float32Array(BINS), e = this.put(EDGES), s = this.put(zero), p = this.put(zero), h = this.put(zero);
      const tested = this.x.search(A, B, j.N, j.p0, j.p1, j.step, BINS, bmed, e, s, p, h);
      return { d: j.d, tested, score: this.read(Float32Array, s, BINS), per: this.read(Float32Array, p, BINS), pha: this.read(Float32Array, h, BINS), noise: this.x.last_noise() };
    });
  }

  /** Keep points in memory for many exact scorings. Call .free() when done. */
  scorer(t, x, iv) {
    const m = this.x.mark(), n = t.length, L = 0.05, ni = Math.ceil((t[n - 1] - t[0]) / L) + 2, idx = new Int32Array(ni);
    for (let i = 0, k = 0; k < ni; k++) { while (i < n && t[i] < t[0] + k * L) i++; idx[k] = i; }
    const pt = this.put(t), px = this.put(x), pv = this.put(iv), pi = this.put(idx), o = this.x.alloc(64), t0 = t[0];
    return {
      at: (P, T, D) => {
        this.x.box_stat(pt, px, pv, n, pi, ni, t0, L, P, T, D, o);
        const [A, B, seen, top, topB, pts] = new Float64Array(this.mem, o, 6);
        return { snr: B > 0 ? A / Math.sqrt(B) : 0, depth: B > 0 ? A / B : 0, err: B > 0 ? 1 / Math.sqrt(B) : 1, seen, top, topB, pts, A, B };
      },
      free: () => this.x.release(m),
    };
  }

  /** Walks a rough find uphill to its exact period, time and length. */
  refine(sc, P, T, D, span, Dmax = 1, rounds = 7) {
    let best = { P, T, D, ...sc.at(P, T, D) }; let dT = D / 2, dP = D / 2 / Math.max(2, span / P) * 1.5, dD = 1.45;
    // anchor the time in the middle of the data so period and time move independently
    const mid = Math.round((this.midT - T) / P) * P; best.T = T + mid;
    for (let round = 0; round < rounds; round++) {
      const c = best;
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const p = c.P + i / 4 * dP, q = c.T + j / 4 * dT, r = sc.at(p, q, c.D);
        if (r.snr > best.snr) best = { P: p, T: q, D: c.D, ...r };
      }
      for (const m of [1 / dD, Math.sqrt(1 / dD), Math.sqrt(dD), dD]) {
        const d = Math.min(Dmax, best.P * 0.3, Math.max(0.03, best.D * m)), r = sc.at(best.P, best.T, d);
        if (r.snr > best.snr) best = { P: best.P, T: best.T, D: d, ...r };
      }
      dT *= 0.55; dP *= 0.55; dD = 1 + (dD - 1) * 0.7;
    }
    return best;
  }

  /** Points folded on one orbit, averaged into bins across `width` durations. */
  fold(t, y, w, P, T, D, half = 2, bins = 90) {
    const s = new Float64Array(bins), W = new Float64Array(bins), X = new Float64Array(bins), H = half * D;
    for (let i = 0; i < t.length; i++) {
      if (!(w[i] > 0)) continue;
      const q = t[i] - T - Math.round((t[i] - T) / P) * P; if (Math.abs(q) >= H) continue;
      const b = Math.floor((q + H) / (2 * H) * bins); s[b] += w[i] * y[i]; W[b] += w[i]; X[b] += w[i] * q;
    }
    const dt = [], v = [], ww = [];
    for (let b = 0; b < bins; b++) if (W[b] > 0) { dt.push(X[b] / W[b]); v.push(s[b] / W[b]); ww.push(W[b]); }
    return { dt: Float64Array.from(dt), y: Float64Array.from(v), w: Float64Array.from(ww) };
  }

  /** Fits a real planet crossing a real, dark-edged star. */
  shape(fold, P, D, limb, texp) {
    return this.scratch(() => {
      const n = fold.dt.length, a = this.put(fold.dt), b = this.put(fold.y), c = this.put(fold.w), tmp = this.x.alloc(8 * n);
      const arOf = (k, bb, T14) => { const s = Math.sin(Math.min(1.5, Math.PI * T14 / P)); return Math.sqrt(Math.max(1.02, ((1 + k) ** 2 - bb * bb * Math.cos(Math.PI * T14 / P) ** 2) / (s * s))); };
      let floor = 0;                                          // a dip this deep cannot come from anything smaller
      const cost = ([lk, bb, lT]) => {
        const k = Math.exp(lk), T = Math.exp(lT); if (k > 1 || bb < 0 || bb > 1 + k * 0.98 || T > P * 0.4 || T < 0.01 || k < floor) return 1e30;
        const ar = arOf(k, bb, T); if (bb >= ar) return 1e30;
        return this.x.curve_chi2(a, b, c, n, P, k, bb, ar, limb[0], limb[1], texp, tmp);
      };
      let depth = 0, dw = 0; for (let i = 0; i < n; i++) if (Math.abs(fold.dt[i]) < D * 0.3) { depth += fold.w[i] * (1 - fold.y[i]); dw += fold.w[i]; }
      depth = Math.max(1e-6, dw ? depth / dw : 0); floor = Math.sqrt(depth) * 0.72; let best = null;
      for (const b0 of [0.2, 0.6, 0.9]) {
        const r = simplex(cost, [Math.log(Math.min(0.7, Math.sqrt(depth))) + (b0 > 0.8 ? 0.15 : 0), b0, Math.log(D * 1.05)], [0.08, 0.12, 0.1]);
        if (!best || r.f < best.f - 0.5) best = r;
      }
      const k = Math.exp(best.x[0]), T14 = Math.exp(best.x[2]), ar = arOf(k, best.x[1], T14);
      return { k, b: best.x[1], T14, ar, chi2: best.f, dof: n - 4, limb, texp };
    });
  }
  curve(dt, P, s) {
    return this.scratch(() => {
      const o = this.x.alloc(8 * dt.length); this.x.light_curve(this.put(Float64Array.from(dt)), dt.length, P, s.k, s.b, s.ar, s.limb[0], s.limb[1], s.texp, o);
      return this.read(Float64Array, o, dt.length);
    });
  }
}

function simplex(f, x0, step, iters = 160) {
  const n = x0.length, P = [{ x: x0, f: f(x0) }];
  for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += step[i]; P.push({ x, f: f(x) }); }
  const mix = (a, b, k) => a.map((v, i) => v + k * (b[i] - v));
  for (let it = 0; it < iters; it++) {
    P.sort((a, b) => a.f - b.f);
    if (P[n].f - P[0].f < 1e-4) break;
    const c = x0.map((_, i) => P.slice(0, n).reduce((s, p) => s + p.x[i], 0) / n), w = P[n];
    const tryAt = k => { const x = mix(c, w.x, k); return { x, f: f(x) }; };
    let r = tryAt(-1);
    if (r.f < P[0].f) { const e = tryAt(-2); P[n] = e.f < r.f ? e : r; }
    else if (r.f < P[n - 1].f) P[n] = r;
    else { const k = tryAt(0.5); if (k.f < w.f) P[n] = k; else for (let i = 1; i <= n; i++) { const x = mix(P[0].x, P[i].x, 0.5); P[i] = { x, f: f(x) }; } }
  }
  P.sort((a, b) => a.f - b.f); return P[0];
}

/** Limb darkening in Kepler's colour band, a smooth fit by star temperature. */
export function limbOf(teff = 5700) {
  const x = (Math.min(10000, Math.max(3500, teff)) - 5500) / 1000;
  const u1 = 0.445 - 0.107 * x + 0.012 * x * x, u2 = 0.215 + 0.045 * x - 0.009 * x * x;
  return [Math.max(0.1, Math.min(0.8, u1)), Math.max(0.05, Math.min(0.4, u2))];
}

/**
 * The whole hunt. `run(jobs, t, sets, cad, onJob)` does the search jobs (one thread or many).
 * tell(kind, data) reports each step as it happens, so the page can draw the real thing.
 */
export async function hunt(E, lc, { tell = () => {}, run, max = 10, stop = () => false } = {}) {
  const { t, f } = lc, n = t.length, star = lc.star || {}, rho = density(star), span = t[n - 1] - t[0];
  const gaps = new Float32Array(n - 1); for (let i = 1; i < n; i++) gaps[i - 1] = t[i] - t[i - 1];
  const cad = gaps.slice().sort()[n >> 1]; E.midT = (t[0] + t[n - 1]) / 2;
  const skip = new Uint8Array(n), limb = limbOf(star.teff), planets = [], jobs = E.plan(t, rho);
  let tested = 0, glitches = 0, first = null, best = null;
  run ||= async (jobs, t, sets, cad, on) => jobs.forEach(j => on(E.job(t, sets, j, cad)));
  const fresh = () => { const sets = wins.map(w => E.clean(t, f, w, skip)); for (const s of sets) for (let i = 0; i < n; i++) if (skip[i]) s.iv[i] = 0; return sets; };
  const longest = P => Math.max(0.12, 1.9 * crossing(P, rho));

  // A calm star keeps faint dips best under a wide filter; a spotted, fast spinning one needs a narrow one.
  let wins = [2, 2.4, 3.2], sets = fresh(); const calm = roughness(t, sets[0]), snug = roughness(t, E.clean(t, f, 1, skip));
  if (calm > 1.12 * snug) { wins = calm > 1.5 * snug ? [0.8, 1.4, 2.4] : [1, 2, 3]; sets = fresh(); }
  for (let round = 0; round < 6 && planets.length < max && glitches < 8 && !stop(); round++) {
    tell('clean', { round, trend: sets[1].trend, x: sets[1].x, sig: sets[1].sig });
    const top = { score: new Float32Array(BINS), per: new Float32Array(BINS), pha: new Float32Array(BINS), dur: new Uint8Array(BINS) }; let done = 0;
    await run(jobs, t, sets, cad, r => {
      for (let i = 0; i < BINS; i++) if (r.score[i] > top.score[i]) { top.score[i] = r.score[i]; top.per[i] = r.per[i]; top.pha[i] = r.pha[i]; top.dur[i] = r.d; }
      tested += r.tested; done++; tell('search', { round, done, of: jobs.length, score: top.score, tested });
    });
    first ||= top; if (stop()) break;
    // the tallest peaks, well apart, tallest first
    const order = Array.from(top.score.keys()).filter(i => top.score[i] > 5.4).sort((a, b) => top.score[b] - top.score[a]), seeds = [];
    for (const i of order) { if (seeds.length >= 40) break; if (seeds.every(s => Math.abs(Math.log(top.per[i] / s.P)) > 0.004)) seeds.push({ P: top.per[i], T: t[0] + top.pha[i] + DURATIONS[top.dur[i]] / 2, D: DURATIONS[top.dur[i]], raw: top.score[i] }); }

    // take the best one, hide its shadows, look at what is left, repeat; one search often feeds several finds
    let found = 0;
    while (seeds.length && planets.length < max && glitches < 8 && !stop()) {
      const m = E.x.mark(), sc = sets.map(q => E.scorer(t, q.x, q.iv)), wOf = d => d <= 0.15 ? 0 : d <= 0.32 ? 1 : 2; best = null;
      for (const s of seeds) s.now = sc[wOf(s.D)].at(s.P, s.T, s.D).snr;
      seeds.sort((a, b) => b.now - a.now);
      for (const s of seeds.slice(0, 6)) {
        if (s.now < 3.5) continue;
        const w = wOf(s.D), r = E.refine(sc[w], s.P, s.T, s.D, span, longest(s.P), 4); r.w = w; r.seed = s;
        r.noise = redness(sc[w], r, t); r.mes = r.snr / r.noise;
        if (echo(r, planets)) { s.dead = 1; continue; }         // leftovers of something already found do not count twice
        if (!best || r.mes > best.mes) best = r;
      }
      if (best) {
        const r = best, w = r.w; Object.assign(r, E.refine(sc[w], r.P, r.T, r.D, span, longest(r.P), 7));
        for (const h of [0.5, 1 / 3, 2, 3]) {                   // is the true orbit a fraction or multiple of this?
          const P = r.P * h; if (P < PMIN * 0.7 || P > span / 2) continue;
          for (let k = 0; k < Math.max(1, h); k++) { const q = E.refine(sc[w], P, r.T + k * r.P, r.D, span, longest(P), 4); if (q.snr > r.snr * 1.02) Object.assign(r, q); }
        }
        r.noise = redness(sc[w], r, t); r.mes = r.snr / r.noise;
      }
      E.x.release(m);
      if (!best || best.mes < THRESHOLD) break;
      if (best.seen < 3 || best.top / best.snr > (best.seen < 5 ? 0.86 : 0.75)) {   // one bad moment, not an orbit
        glitches++; hideWorst(t, sets[best.w].x, sets[best.w].iv, skip, best, cad); tell('glitch', best); sets = fresh(); continue;
      }
      if (best.seen < 6 && !clear(sets[best.w], t, best)) { seeds.splice(seeds.indexOf(best.seed), 1); continue; }   // too few dips to trust a whisper
      // look again with these moments held out of the smoothing, so the dip keeps its true depth
      const p = { ...best, n: planets.length + 1, star, hide: Math.max(best.D * 0.5 + cad * 0.9, best.D * 0.62) }; delete p.seed;
      const iv = sets[p.w].iv; measure(E, p, t, f, iv, skip, shade(p, t, skip, p.D), limb, cad); size(p, star, rho);
      p.glows = p.D / p.P < 0.2 && opposite(E, p, t, sets[p.w].x, iv) > 5;       // a hot planet's own light goes out behind the star
      const mine = shade(p, t, skip);
      planets.push(p); found++; tell('planet', p);
      for (let i = 0; i < n; i++) if (mine[i]) skip[i] = 1;
      sets = fresh();
      for (let i = seeds.length - 1; i >= 0; i--) if (seeds[i].dead || seeds[i] === best.seed) seeds.splice(i, 1);
    }
    if (!found) break;
  }
  tell('quiet', { best });

  // now that everything is known, measure each one alone and question it
  for (const p of planets) {
    let others = new Uint8Array(n); for (const q of planets) if (q !== p) others = shade(q, t, others);
    const mine = shade(p, t, others);
    const set = E.clean(t, f, wins[p.w], others); for (let i = 0; i < n; i++) if (others[i]) set.iv[i] = 0;
    const { y, w } = measure(E, p, t, f, set.iv, others, mine, limb, cad); size(p, star, rho);
    question(E, p, { t, y, w, x: set.x, iv: set.iv, lc, cad, span, rho }); tell('judged', p);
  }
  company(planets);
  return { planets, tested, glitches, first, cad, hidden: skip };
}

/** What else was found on the same star can give a signal away. */
export function company(planets) {
  const fail = (p, id) => { const q = p.tests.find(q => q.id === id); if (q) q.ok = false; p.ok = false; };
  for (const p of planets) for (const q of planets) {
    if (p === q) continue;
    if (!q.ok && q.mes > 60 && p.mes < 0.5 * q.mes) fail(p, 'alone');                       // crumbs left by a pair of eclipsing stars
    if (Math.abs(Math.log(p.P / q.P)) < 0.03 && p.mes < 5 * q.mes) fail(p, 'steady');        // two orbits can not be this close: it is the star's own spin
  }
  const doubted = planets.filter(p => !p.ok), loud = Math.max(0, ...doubted.map(p => p.mes));
  for (const p of planets) {
    if (!(p.depth > 3 * p.depthErr)) fail(p, 'alone');
    // a doubted signal drags its own echoes down with it (half, twice, two thirds of its period ...)
    if (doubted.some(q => q !== p && q.mes > 0.5 * p.mes && [1, 2, 3, 4].some(m => { const a = p.P / q.P * m; return Math.round(a) > 0 && Math.round(a) < 5 && Math.abs(a / Math.round(a) - 1) < 0.003; }))) fail(p, 'alone');
    if (doubted.length > 2 && p.mes < loud) fail(p, 'alone');                               // a star this restless makes its own false planets
  }
}

/** Marks every moment a found planet is in the way (and, if it glows, when it hides behind the star). */
export function shade(p, t, base, extra = 0) {
  const out = new Uint8Array(base), h = p.hide + extra, late = new Map((p.each || []).map(q => [q.i, q.late]));
  for (let i = 0; i < t.length; i++) {
    const k = Math.round((t[i] - p.T) / p.P), g = t[i] - p.T - k * p.P, q = Math.min(Math.abs(g), Math.abs(g - (late.get(k) || 0)));
    if (q < h || (p.glows && Math.abs(Math.abs(g) - p.P / 2) < h)) out[i] = 1;
  }
  return out;
}
const echo = (r, planets) => planets.some(q => { const a = r.P / q.P; if (Math.abs(a - 1) < 0.002) return true; return [1, 2, 3].some(m => Math.abs(a * m - Math.round(a * m)) < 0.003 && Math.round(a * m) > 0 && (m === 1 || q.mes > 40)) && r.depth < 0.1 * q.depth; });

function measure(E, p, t, f, iv, off, mine, limb, cad) {
  const n = t.length, tr = E.trend(t, f, Math.min(3, Math.max(0.9, p.D * 5)), mine), y = new Float64Array(n), w = new Float64Array(n);
  for (let i = 0; i < n; i++) { y[i] = f[i] / tr[i]; w[i] = off[i] ? 0 : iv[i]; }
  p.fold = E.fold(t, y, w, p.P, p.T, p.D); p.fit = E.shape(p.fold, p.P, p.D, limb, cad);
  p.model = E.curve(p.fold.dt, p.P, p.fit); p.each = crossings(p, t, y, w);
  return { y, w };
}

/** Spread of the light averaged over about three hours, per unit of plain static. */
function roughness(t, { x, iv }) {
  const v = [];
  for (let i = 0; i + 6 < t.length; i += 6) { if (t[i + 6] - t[i] > 0.2) continue; let a = 0, b = 0; for (let j = i; j < i + 6; j++) { a += x[j] * iv[j]; b += iv[j]; } if (b) v.push(Math.abs(a / b)); }
  return v.sort((a, b) => a - b)[v.length >> 1];
}

/** How much louder than plain static is this star at this dip length? */
function redness(sc, r, t) {
  const v = [], D = r.D; // single dips at unrelated times
  for (let c = t[0] + D; c < t[t.length - 1]; c += Math.max(D * 1.3, (t[t.length - 1] - t[0]) / 1500)) {
    const q = (c - r.T) / r.P; if (Math.abs(q - Math.round(q)) * r.P < D) continue;
    const s = sc.at(1e9, c, D); if (s.pts > 0) v.push(Math.abs(s.snr));
  }
  if (v.length < 60) return 1; v.sort((a, b) => a - b); return Math.max(1, 1.4826 * v[v.length >> 1]);
}

/** With only a handful of crossings, at least three must each stand out by themselves. */
function clear({ x, iv }, t, r) {
  let ok = 0, i = 0;
  for (let c = r.T + Math.ceil((t[0] - r.D - r.T) / r.P) * r.P; c < t[t.length - 1] + r.D; c += r.P) {
    let a = 0, b = 0; while (i < t.length && t[i] < c - r.D / 2) i++;
    for (let j = i; j < t.length && t[j] < c + r.D / 2; j++) { a += iv[j] * x[j]; b += iv[j]; }
    if (b > 0 && a / Math.sqrt(b) / r.noise > (r.seen < 5 ? 4 : 3.3)) ok++;
  }
  return ok >= 3 && r.mes > (r.seen < 5 ? 9.5 : 8);
}

function hideWorst(t, x, iv, skip, r, cad) {
  let top = -1, at = 0;
  for (let c = r.T + Math.ceil((t[0] - r.T) / r.P) * r.P, i = 0; c < t[t.length - 1]; c += r.P) {
    let a = 0, b = 0; while (i < t.length && t[i] < c - r.D / 2) i++;
    for (let j = i; j < t.length && t[j] < c + r.D / 2; j++) { a += iv[j] * x[j]; b += iv[j]; }
    if (b > 0 && a / Math.sqrt(b) > top) { top = a / Math.sqrt(b); at = c; }
  }
  for (let i = 0; i < t.length; i++) if (Math.abs(t[i] - at) < r.D * 0.75 + cad) skip[i] = 1;
}

/** From shadow to world: size, distance, warmth. */
function size(p, star, rho) {
  const R = star.rad || 1, M = star.mass || Math.min(8, Math.max(0.08, rho * R ** 3));
  p.rp = p.fit.k * R * 109.076; p.au = Math.cbrt(M * (p.P / 365.25) ** 2); p.mass = M; p.R = R;
  p.flux = R * R * ((star.teff || 5772) / 5772) ** 4 / (p.au * p.au); p.temp = 278.5 * p.flux ** 0.25;
}
