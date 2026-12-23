// node tools/census.mjs out.jsonl   one line per star Kepler watched: id, place, brightness, warmth, size
// Lists the public archive, then reads only the first 6 KB (the label) of one file per star.
import fs from 'node:fs';
const B = 'https://stpubdata.s3.amazonaws.com/', out = process.argv[2] || 'census.jsonl', list = out + '.keys';
const get = async (u, h) => { for (let i = 0; ; i++) try { const r = await fetch(u, { headers: h }); if (!r.ok) throw Error(r.status); return r; } catch (e) { if (i > 5) throw e; await new Promise(k => setTimeout(k, 500 * 2 ** i)); } };
const lanes = async (items, n, fn) => { let at = 0; await Promise.all(Array.from({ length: n }, async () => { while (at < items.length) await fn(items[at++]); })); };
if (!fs.existsSync(list)) {
  const tops = [...(await (await get(`${B}?list-type=2&delimiter=/&prefix=kepler/public/lightcurves/`)).text()).matchAll(/<Prefix>(kepler\/public\/lightcurves\/\d+\/)<\/Prefix>/g)].map(m => m[1]);
  const best = new Map(); let pages = 0;
  await lanes(tops, 32, async p => {
    let tok = '';
    do {
      const x = await (await get(`${B}?list-type=2&prefix=${p}${tok && '&continuation-token=' + encodeURIComponent(tok)}`)).text();
      for (const m of x.matchAll(/<Key>([^<]+\/(\d{9})\/[^<]+_llc\.fits)<\/Key>/g)) { const b = best.get(m[2]) || { k: m[1], n: 0 }; b.n++; b.k = m[1]; best.set(m[2], b); }
      tok = (x.match(/<NextContinuationToken>([^<]+)/) || [])[1] || ''; pages++;
    } while (tok);
  });
  fs.writeFileSync(list, [...best].map(([id, b]) => `${id} ${b.n} ${b.k}`).join('\n')); console.log('stars', best.size, 'pages', pages);
}
const have = new Set(fs.existsSync(out) ? fs.readFileSync(out, 'utf8').split('\n').map(l => l.slice(2, l.indexOf(','))) : []);
const todo = fs.readFileSync(list, 'utf8').split('\n').map(l => l.split(' ')).filter(([id]) => !have.has(String(+id)));
const w = fs.createWriteStream(out, { flags: 'a' }), t0 = Date.now(); let n = 0;
await lanes(todo, 64, async ([id, q, k]) => {
  const s = new TextDecoder('latin1').decode(await (await get(B + k, { Range: 'bytes=0-5759' })).arrayBuffer());
  const v = key => { const m = s.match(new RegExp(`${key.padEnd(8)}=\\s*([-+0-9.E]+)\\s*/`)); return m ? +m[1] : null; };
  w.write(JSON.stringify([+id, v('RA_OBJ'), v('DEC_OBJ'), v('KEPMAG'), v('TEFF'), v('LOGG'), v('RADIUS'), +q]) + '\n');
  if (++n % 10000 === 0) console.log(n, 'of', todo.length, ((Date.now() - t0) / 1000 | 0) + 's');
});
w.end(); console.log('done', n);
