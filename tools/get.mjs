// node tools/get.mjs outdir kic [kic...]   fetch stars from the archive into small files
import { fetchKepler, pack } from '../js/archive.js';
import fs from 'node:fs';
const [dir, ...ids] = process.argv.slice(2); fs.mkdirSync(dir, { recursive: true });
const list = ids[0]?.startsWith('@') ? fs.readFileSync(ids[0].slice(1), 'utf8').split(/\s+/).filter(Boolean) : ids;
let at = 0, ok = 0, bad = 0; const t0 = Date.now();
await Promise.all(Array.from({ length: +(process.env.LANES || 8) }, async () => {
  while (at < list.length) {
    const id = list[at++], out = `${dir}/${id}.lc`; if (fs.existsSync(out)) { ok++; continue; }
    try { fs.writeFileSync(out, await pack(await fetchKepler(id), true)); ok++; } catch (e) { bad++; console.log(id, e.message); }
    if ((ok + bad) % 50 === 0) console.log(ok, bad, ((Date.now() - t0) / 1000 | 0) + 's');
  }
}));
console.log('done', ok, 'bad', bad, ((Date.now() - t0) / 1000).toFixed(1) + 's');
