// node tools/hide.mjs kic P:R P:R ...   plant make-believe planets in a real quiet star and see which come back
import fs from 'node:fs'; import { loadEngine, hunt, limbOf, density } from '../js/engine.js'; import { unpack } from '../js/archive.js';
const E = await loadEngine(fs.readFileSync(new URL('../engine/engine.wasm', import.meta.url))), [, , file, ...todo] = process.argv, lc = await unpack(fs.readFileSync(file)), { rad } = lc.star, rho = density(lc.star), n = lc.t.length;
console.log(lc.star.kic, lc.star.mag, lc.star.teff, rad, 'rho', rho.toFixed(2), 'n', n);
for (const q of todo) {
  const [P, R] = q.split(':').map(Number), k = R / 109.076 / rad, M = rho * rad ** 3, au = Math.cbrt(M * (P / 365.25) ** 2), ar = au * 215.03 / rad, T = lc.t[0] + P * 0.37, b = 0.2, reach = P / Math.PI / ar * 1.4 + 0.05;
  const out = new Float32Array(lc.f), near = [], dt = []; for (let i = 0; i < n; i++) { const g = (lc.t[i] - T) / P, d = (g - Math.round(g)) * P; if (Math.abs(d) < reach) { near.push(i); dt.push(d); } } const m = E.curve(dt, P, { k, b, ar, limb: limbOf(lc.star.teff), texp: 0.0204 }); near.forEach((i, j) => { out[i] *= m[j]; });
  const r = await hunt(E, { ...lc, f: out }, { max: 1 }), p = r.planets[0]; console.log(q, 'depth', (k * k * 1e6).toFixed(0), p ? `P=${p.P.toFixed(3)} mes=${p.mes.toFixed(1)} rp=${p.rp.toFixed(2)} ok=${p.ok} ${Math.abs(p.P / P - 1) < 0.003 ? 'FOUND' : 'other'}` : 'nothing');
}
