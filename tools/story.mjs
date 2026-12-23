// node tools/story.mjs peel|size   precompute the pictures the guided plates need, from the real light
import fs from 'node:fs'; import { loadEngine, hunt, density, EDGES } from '../js/engine.js'; import { unpack } from '../js/archive.js';
const E = await loadEngine(fs.readFileSync(new URL('../engine/engine.wasm', import.meta.url))), r = (v, d = 5) => Array.from(v, x => +(+x).toPrecision(d));
const star = k => unpack(fs.readFileSync(new URL(`../data/stars/${k}.lc`, import.meta.url))), out = n => new URL(`../data/${n}.json`, import.meta.url);
if (process.argv[2] === 'size') {
  const lc = await star(3544595); lc.star.rad = 0.919; lc.star.logg = 4.47; const h = await hunt(E, lc, { max: 1 }), p = h.planets[0];
  fs.writeFileSync(out('size'), JSON.stringify({ P: p.P, k: p.fit.k, b: p.fit.b, T14: p.fit.T14, dt: r(p.fold.dt), y: r(p.fold.y, 7), w: r(p.fold.w, 3) })); console.log(p.fit, p.rp);
} else {
  // Kepler-90: after each planet is taken out, what does the search see?
  const lc = await star(11442793); lc.star.rad = 1.2; const planets = [], rows = []; let want = null;
  const all = await hunt(E, lc); for (const p of all.planets) planets.push({ P: p.P, T: p.T, D: p.D, mes: +p.mes.toFixed(1), rp: +p.rp.toFixed(2), au: +p.au.toFixed(3), hide: p.hide, late: p.each.map(e => [e.i, +e.late.toFixed(3)]).filter(e => Math.abs(e[1]) > 0.05) });
  const n = lc.t.length, skip = new Uint8Array(n), jobs = E.plan(lc.t, density(lc.star)), left = all.planets.slice();
  // start with only the spacecraft's own hiccups hidden, not the planets
  const shadeOf = p => { const o = []; for (let i = 0; i < n; i++) { const g = Math.round((lc.t[i] - p.T) / p.P), q = lc.t[i] - p.T - g * p.P, l = p.each.find(e => e.i === g)?.late || 0; if (Math.abs(q) < p.hide || Math.abs(q - l) < p.hide) o.push(i); } return o; };
  skip.set(all.hidden); for (const p of left) for (const i of shadeOf(p)) skip[i] = 0;
  for (let k = 0; k <= left.length; k++) {
    const sets = [2, 2.4, 3.2].map(w => { const s = E.clean(lc.t, lc.f, w, skip); for (let i = 0; i < n; i++) if (skip[i]) s.iv[i] = 0; return s; }), top = new Float32Array(600);
    for (const j of jobs) { const q = E.job(lc.t, sets, j, 0.0204); for (let i = 0; i < 6000; i++) { const b = i / 10 | 0; if (q.score[i] > top[b]) top[b] = q.score[i]; } }
    for (const p of planets) { const b = Math.min(599, EDGES.findIndex(e => p.P <= e) / 10 | 0); (p.bars ||= []).push(+Math.max(top[b], top[Math.max(0, b - 1)], top[Math.min(599, b + 1)]).toFixed(1)); }
    rows.push(r(top, 3)); console.log(k, Math.max(...top)); const p = left[k]; if (!p) break;
    for (const i of shadeOf(p)) skip[i] = 1;
  }
  fs.writeFileSync(out('peel'), JSON.stringify({ pmin: 0.5, pmax: EDGES[5999], planets, rows }));
}
