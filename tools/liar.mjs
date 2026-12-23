// node tools/liar.mjs stars.json out.json   fold real planets and real impostors the same way, so they can be told apart by eye
import fs from 'node:fs'; import { loadEngine } from '../js/engine.js'; import { unpack, fetchKepler, pack } from '../js/archive.js';
const [, , list, out, cache = 'stars'] = process.argv, E = await loadEngine(fs.readFileSync(new URL('../engine/engine.wasm', import.meta.url))), res = [];
const med = a => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : NaN; }, r = (a, d) => a.map(v => Number.isFinite(v) ? +(+v).toFixed(d) : null); fs.mkdirSync(cache, { recursive: true });
for (const s of JSON.parse(fs.readFileSync(list, 'utf8'))) {
  const f = `${cache}/${s.kic}.lc`; if (!fs.existsSync(f)) fs.writeFileSync(f, await pack(await fetchKepler(s.kic), true)); const lc = await unpack(fs.readFileSync(f)), { t } = lc, n = t.length, D = s.D / 24, P = s.P;
  const ph = i => { const g = (t[i] - s.T) / P, k = Math.round(g); return [(g - k) * P, k]; }, mask = Uint8Array.from(t, (_, i) => { const q = Math.abs(ph(i)[0]); return q < D * 0.75 || Math.abs(q - P / 2) < D * 0.75 ? 1 : 0; });
  const flat = c => { const tr = E.trend(t, c, Math.max(1.2, Math.min(3, D * 5)), mask); return Float64Array.from(c, (v, i) => v / tr[i]); }, y = flat(lc.f);
  // two dips next to each other: the odd ones and the even ones
  const B = 72, pair = [0, 1].map(o => { const b = Array.from({ length: B }, () => []); for (let i = 0; i < n; i++) { const [d, k] = ph(i); if ((k & 1) !== o) continue; const j = Math.floor((d / D + 1.8) / 3.6 * B); if (j >= 0 && j < B) b[j].push(y[i]); } return r(b.map(med).map(v => (1 - v) * 1e6), 0); });
  const W = 260, whole = Array.from({ length: W }, () => []); for (let i = 0; i < n; i++) { const j = Math.floor(((ph(i)[0] / P + 1.25) % 1) * W); whole[j].push(y[i]); }
  const c = {}; if (lc.cx) for (const k of ['cx', 'cy']) { const z = flat(Float32Array.from(lc[k], v => 1 + (Number.isFinite(v) ? v : 0))), b = Array.from({ length: B }, () => []); for (let i = 0; i < n; i++) { const j = Math.floor((ph(i)[0] / D + 1.8) / 3.6 * B); if (j >= 0 && j < B && Number.isFinite(lc[k][i])) b[j].push(z[i] - 1); } c[k] = r(b.map(med).map(v => v * 3980), 3); }
  res.push({ ...s, teff: lc.star.teff, rad: lc.star.rad, mag: lc.star.mag, pair, whole: r(whole.map(med).map(v => (1 - v) * 1e6), 0), ...c });
}
fs.writeFileSync(out, JSON.stringify(res));
