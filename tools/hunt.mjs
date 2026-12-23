// node tools/hunt.mjs file.lc [...]   run the full hunt on saved stars and print what it finds
import fs from 'node:fs'; import { loadEngine, hunt } from '../js/engine.js'; import { unpack } from '../js/archive.js';
const E = await loadEngine(fs.readFileSync(new URL('../engine/engine.wasm', import.meta.url)));
for (const f of process.argv.slice(2)) {
  const lc = await unpack(fs.readFileSync(f)), t0 = performance.now();
  const r = await hunt(E, lc, { tell: (k, d) => process.env.V && k !== 'search' && k !== 'planet' && console.log('  ', k, d.round ?? '', d.best ? d.best.mes.toFixed(2) + ' P' + d.best.P.toFixed(3) : d.mes?.toFixed(1) ?? '') });
  console.log(`${lc.star.name} Kp${lc.star.mag} T${lc.star.teff} R${lc.star.rad} n=${lc.t.length}  ${((performance.now() - t0) / 1000).toFixed(2)}s  ${(r.tested / 1e9).toFixed(2)}e9 tried, glitches ${r.glitches}`);
  for (const p of r.planets) console.log(`  P=${p.P.toFixed(5)} mes=${p.mes.toFixed(1)} D=${(p.fit.T14 * 24).toFixed(2)}h depth=${(p.depth * 1e6).toFixed(0)} k=${p.fit.k.toFixed(4)} b=${p.fit.b.toFixed(2)} Rp=${p.rp.toFixed(2)} n=${p.seen} red=${p.noise.toFixed(2)} ${p.ok ? 'OK' : p.tests.filter(q => !q.ok).map(q => q.id + ':' + q.v.toFixed(1)).join(' ')} ${p.shift ? 'off=' + p.shift.off.toFixed(1) + '"/' + p.shift.sig.toFixed(1) + 's' : ''}`);
}
