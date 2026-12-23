// node tools/prove.mjs list.txt out.jsonl [shard/of]   run the hunt blind on many stars, one JSON line each
import fs from 'node:fs'; import { loadEngine, hunt } from '../js/engine.js'; import { unpack, fetchKepler, pack } from '../js/archive.js';
const [listFile, out, sh = '0/1'] = process.argv.slice(2), [k, of] = sh.split('/').map(Number), dir = process.env.DIR || 'stars';
const E = await loadEngine(fs.readFileSync(new URL('../engine/engine.wasm', import.meta.url)));
const have = new Set(fs.existsSync(out) ? fs.readFileSync(out, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).kic) : []);
const list = fs.readFileSync(listFile, 'utf8').split(/\s+/).filter(Boolean).map(Number).filter((_, i) => i % of === k);
const r4 = v => +(+v).toPrecision(5); fs.mkdirSync(dir, { recursive: true });
for (const kic of list) {
  if (have.has(kic)) continue;
  try {
    const f = `${dir}/${kic}.lc`; let lc;
    if (fs.existsSync(f)) lc = await unpack(fs.readFileSync(f)); else { lc = await fetchKepler(kic); fs.writeFileSync(f, await pack(lc, true)); lc = await unpack(fs.readFileSync(f)); }
    if (process.env.FLIP) for (let i = 0; i < lc.f.length; i++) lc.f[i] = 2 - lc.f[i];     // upside down: no planet can be real
    const t0 = performance.now(), r = await hunt(E, lc);
    fs.appendFileSync(out, JSON.stringify({ kic, star: lc.star, n: lc.t.length, sec: r4((performance.now() - t0) / 1000), tested: r.tested, glitches: r.glitches,
      found: r.planets.map(p => ({ P: +p.P.toFixed(6), T: +p.T.toFixed(4), D: r4(p.fit.T14 * 24), mes: r4(p.mes), depth: r4(p.depth * 1e6), k: r4(p.fit.k), b: r4(p.fit.b), rp: r4(p.rp), n: p.seen, ok: p.ok, fail: p.tests.filter(q => !q.ok).map(q => q.id), v: Object.fromEntries(p.tests.map(q => [q.id, r4(q.v)])), glows: p.glows || undefined })) }) + '\n');
  } catch (e) { fs.appendFileSync(out + '.err', kic + ' ' + e.message + '\n'); }
}
