// Background worker. One of them leads a hunt; the others do search jobs for it.
import { loadEngine, hunt, limbOf } from './engine.js';
import { fetchKepler, unpack, quarter, join } from './archive.js';

const ready = loadEngine(new URL('../engine/engine.wasm', import.meta.url)); let E = null; ready.then(e => { E = e; });
const stars = new Map(); let helpers = [], cancelled = new Set();

// helper side
function serve(port) {
  let t, sets, cad;
  port.onmessage = async ({ data: m }) => { await ready; if (m.sets) ({ t, sets, cad } = m); if (m.job) { const r = E.job(t, sets, m.job, cad); port.postMessage(r, [r.score.buffer, r.per.buffer, r.pha.buffer]); } };
}
// lead side: hand jobs to whoever is free, including itself when alone
async function run(jobs, t, sets, cad, on) {
  if (!helpers.length) { for (const j of jobs) { on(E.job(t, sets, j, cad)); await 0; } return; }
  const slim = sets.map(({ x, iv }) => ({ x, iv })), queue = jobs.slice().sort((a, b) => b.N - a.N);
  await Promise.all(helpers.map(h => new Promise(done => {
    const next = () => { const job = queue.shift(); if (!job) return done(); h.onmessage = ({ data }) => { on(data); next(); }; h.postMessage({ job }); };
    h.postMessage({ t, sets: slim, cad }); next();
  })));
}

const api = {
  helpers({ ports }) { helpers = ports; },
  async load({ id, url, kic, files, star }, say) {
    let lc = stars.get(id);
    if (!lc) {
      if (url) lc = await unpack(await (await fetch(url)).arrayBuffer());
      else if (files) lc = join(files.map(quarter));
      else lc = await fetchKepler(kic, (done, of, q) => say({ done, of, q: q.quarter, t: Float32Array.from(q.t), f: Float32Array.from(q.f), level: q.level }));
      stars.set(id, lc); if (stars.size > 14) stars.delete(stars.keys().next().value);
    }
    if (star) lc.star = { ...lc.star, ...Object.fromEntries(Object.entries(star).filter(([, v]) => v != null)) };
    return { t: lc.t, f: lc.f, segs: lc.segs, star: lc.star };
  },
  clean({ id, win, plant }) { const lc = planted(stars.get(id), plant), c = E.clean(lc.t, lc.f, win); return { x: c.x, iv: c.iv, trend: c.trend, sig: c.sig }; },
  score({ id, win, P, T, D }) { const lc = stars.get(id), c = E.clean(lc.t, lc.f, win), s = E.scorer(lc.t, c.x, c.iv), r = s.at(P, T, D); s.free(); return r; },
  async hunt({ id, plant, max }, say, call) {
    const lc = planted(stars.get(id), plant); let last = 0;
    const r = await hunt(E, lc, { run, max, stop: () => cancelled.has(call), tell: (kind, d) => {
      if (kind === 'search') { const now = performance.now(); if (now - last < 45 && d.done < d.of) return; last = now; say({ kind, done: d.done, of: d.of, round: d.round, tested: d.tested, score: d.score.slice() }); }
      else if (kind === 'clean') say({ kind, round: d.round, x: d.x.slice(), sig: d.sig.slice() });
      else if (kind === 'planet' || kind === 'judged') say({ kind, p: plain(d) });
      else say({ kind });
    } });
    return { planets: r.planets.map(plain), tested: r.tested, glitches: r.glitches, cad: r.cad };
  },
  model({ dt, P, k, b, ar, teff, texp = 0 }) { return E.curve(dt, P, { k, b, ar, limb: limbOf(teff), texp }); },
};
const plain = p => { const { star, seed, each, ...q } = p; return structuredClone({ ...q, each: each?.map(e => ({ c: e.c, i: e.i, d: e.d, e: e.e ?? e.s, late: e.late })) }); };

/** Paints a make-believe planet into a real star's light. */
function planted(lc, p) {
  if (!p) return lc;
  const n = lc.t.length, dt = new Float64Array(n), out = new Float32Array(lc.f);
  for (let i = 0; i < n; i++) { const g = (lc.t[i] - p.T) / p.P; dt[i] = (g - Math.round(g)) * p.P; }
  const near = []; for (let i = 0; i < n; i++) if (Math.abs(dt[i]) < p.reach) near.push(i);
  const m = E.curve(near.map(i => dt[i]), p.P, { k: p.k, b: p.b, ar: p.ar, limb: limbOf(lc.star.teff), texp: 0.0204 });
  near.forEach((i, j) => { out[i] *= m[j]; }); return { ...lc, f: out };
}

self.onmessage = async ({ data: m, ports }) => {
  if (m.kind === 'port') return serve(ports[0]);
  if (m.kind === 'helpers') return api.helpers({ ports: [...ports] });
  if (m.kind === 'cancel') return cancelled.add(m.call);
  await ready;
  try { postMessage({ call: m.call, ok: await api[m.kind](m, d => postMessage({ call: m.call, say: d }), m.call) }); }
  catch (e) { postMessage({ call: m.call, err: e.message || String(e) }); }
};
