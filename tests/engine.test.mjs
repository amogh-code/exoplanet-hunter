// node --test tests/engine.test.mjs   the engine against known answers
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { loadEngine, hunt, limbOf, company } from '../js/engine.js'; import { pack, unpack, join } from '../js/archive.js';
const at = p => new URL(p, import.meta.url), E = await loadEngine(fs.readFileSync(at('../engine/engine.wasm'))), star = k => unpack(fs.readFileSync(at(`../data/stars/${k}.lc`))), known = JSON.parse(fs.readFileSync(at('../data/known.json')));
const near = (a, b, tol) => Math.abs(a / b - 1) < tol;

test('transit shape agrees with batman, the astronomers’ standard, to 6 parts in a million', () => {
  for (const c of JSON.parse(fs.readFileSync(at('batman.json')))) { const m = E.curve(c.dt, c.P, { k: c.k, b: c.b, ar: c.ar, limb: c.limb, texp: 0 }); c.m.forEach((v, i) => assert.ok(Math.abs(v - m[i]) < 6e-6, `k=${c.k} at ${c.dt[i]}: ${v} and ${m[i]}`)); }
});
test('Kepler-93 b: right year, right size, passes every question', async () => {
  const lc = await star(3544595); Object.assign(lc.star, { rad: 0.919 }); const { planets: [p] } = await hunt(E, lc, { max: 1 }); assert.ok(near(p.P, 4.72674, 1e-4)); assert.ok(near(p.fit.k, 0.0159, 0.06)); assert.ok(p.ok, p.tests.filter(t => !t.ok).map(t => t.id).join());
});
test('all eight planets of Kepler-90, and nothing else', async () => {
  const lc = await star(11442793); const s = known[11442793].s; Object.assign(lc.star, { teff: s[0], rad: s[1], logg: s[2] }); const { planets } = await hunt(E, lc), real = known[11442793].p.filter(q => q[0] === 1);
  assert.equal(real.length, 8); for (const q of real) assert.ok(planets.some(p => near(p.P, q[1], 2e-3) && p.ok), q[3]); assert.equal(planets.length, 8);
});
test('a quiet star stays quiet, a hidden planet comes back, an Earth does not', async () => {
  const lc = await star(10959701); lc.star.rad = 1.045; const plant = (P, R) => { const ar = Math.cbrt(0.9 * (P / 365.25) ** 2) * 215 / 1.045, T = 150, f = new Float32Array(lc.f), id = [], dt = []; lc.t.forEach((t, i) => { const g = (t - T) / P, d = (g - Math.round(g)) * P; if (Math.abs(d) < 1) { id.push(i); dt.push(d); } }); const m = E.curve(dt, P, { k: R / 109.076 / 1.045, b: 0.2, ar, limb: limbOf(5763), texp: 0.0204 }); id.forEach((i, j) => { f[i] *= m[j]; }); return { ...lc, f }; };
  assert.equal((await hunt(E, lc, { max: 1 })).planets.length, 0); assert.ok(near((await hunt(E, plant(20, 2), { max: 1 })).planets[0].P, 20, 1e-3)); assert.equal((await hunt(E, plant(365.25, 1), { max: 1 })).planets.length, 0);
});
test('two signals too close together are doubted', () => { const mk = (P, mes) => ({ P, mes, ok: true, depth: 1, depthErr: 0.01, tests: [{ id: 'alone', ok: true }, { id: 'steady', ok: true }] }), l = [mk(1.4, 11), mk(1.405, 9), mk(20, 12)]; company(l); assert.deepEqual(l.map(p => p.ok), [false, false, true]); });
test('small copies keep the light', async () => { const n = 500, t = Float64Array.from({ length: n }, (_, i) => 131 + i * 0.0204), f = Float32Array.from({ length: n }, (_, i) => 1 + 1e-4 * Math.sin(i)); const q = join([{ head: {}, quarter: 1, level: 1, t: [...t], f: [...f], cx: Array(n).fill(0), cy: Array(n).fill(0) }]), back = await unpack(await pack(q)); assert.equal(back.t.length, n); back.f.forEach((v, i) => assert.ok(Math.abs(v - f[i]) < 1e-5)); });
