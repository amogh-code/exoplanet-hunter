// node tools/atlas.mjs census.jsonl koi.csv planets.csv   builds data/sky.bin (every star) and data/known.json (every known answer)
import fs from 'node:fs'; import zlib from 'node:zlib';
const [, , census, koiFile, planetFile] = process.argv, root = new URL('../data/', import.meta.url);
const csv = f => { const L = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).filter(l => l[0] !== '#'), cut = l => { const o = []; let q = false, s = ''; for (const c of l) c === '"' ? q = !q : c === ',' && !q ? (o.push(s), s = '') : s += c; o.push(s); return o; }, h = cut(L[0]); return L.slice(1).map(l => Object.fromEntries(cut(l).map((v, i) => [h[i], v]))); };
const koi = csv(koiFile), arch = new Map(csv(planetFile).map(p => [p.planet, p])), known = {}, num = (v, d = 5) => v === '' || v == null ? null : +(+v).toPrecision(d);
const code = { CONFIRMED: 1, CANDIDATE: 2, 'FALSE POSITIVE': 3 };
for (const r of koi) {
  const a = r.kepler_name && arch.get(r.kepler_name), k = known[+r.kepid] ||= { s: [num(r.koi_steff), num(r.koi_srad, 4), num(r.koi_slogg, 4), num(r.koi_smass, 4)], p: [] };
  if (a?.distance_parsecs) k.ly = Math.round(a.distance_parsecs * 3.2616);
  k.p.push([code[r.koi_disposition], num(r.koi_period, 9), num(r.koi_prad, 4), r.kepler_name || r.kepoi_name.replace(/^K0*/, 'KOI-'), +(r.koi_fpflag_nt + '') | r.koi_fpflag_ss << 1 | r.koi_fpflag_co << 2 | r.koi_fpflag_ec << 3, num(r.koi_ror, 5), num(r.koi_depth, 4), num(r.koi_model_snr, 3)]);
}
const S = fs.readFileSync(census, 'utf8').trim().split('\n').map(JSON.parse).filter(s => s[1] && s[2]).sort((a, b) => a[0] - b[0]), n = S.length;
// Confirmed planets missing from the candidate table: match by star name, else by place in the sky (4 arcseconds)
const home = new Map(), have = new Set(koi.map(r => r.kepler_name).filter(Boolean)); for (const r of koi) if (r.kepler_name) home.set(r.kepler_name.replace(/ [a-z]$/, ''), +r.kepid);
const cells = new Map(); for (const q of S) { const c = `${Math.round(q[1] * 50)},${Math.round(q[2] * 50)}`; (cells.get(c) || cells.set(c, []).get(c)).push(q); }
let added = 0;
for (const a of arch.values()) {
  if (have.has(a.planet) || !+a.orbital_period_days || a.discovery_method === 'Microlensing' || a.discovery_method === 'Imaging') continue;
  let kic = home.get(a.host_star); const ra = +a.ra_degrees, de = +a.dec_degrees;
  if (!kic) { let d = 4 / 3600; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of cells.get(`${Math.round(ra * 50) + i},${Math.round(de * 50) + j}`) || []) { const g = Math.hypot((q[1] - ra) * Math.cos(de * Math.PI / 180), q[2] - de); if (g < d) { d = g; kic = q[0]; } } }
  if (!kic) continue; const k = known[kic] ||= { s: [num(a.star_temperature_k), num(a.star_radius_suns, 4), null, num(a.star_mass_suns, 4)], p: [] };
  const twin = k.p.find(p => Math.abs(p[1] / a.orbital_period_days - 1) < 2e-3);
  if (twin) { twin[0] = 1; if (a.planet[0] !== 'K' || !twin[3].startsWith('Kepler')) twin[3] = a.planet; continue; }
  if (a.distance_parsecs) k.ly ||= Math.round(a.distance_parsecs * 3.2616);
  k.p.push([1, num(a.orbital_period_days, 9), num(a.radius_earths, 4), a.planet, 0, null, null, null, a.discovery_method === 'Transit' ? 0 : 1]); added++;
}
console.log('added from the planet archive', added); fs.writeFileSync(new URL('known.json', root), JSON.stringify(known));
const x = new Uint16Array(n), y = new Uint16Array(n), id = new Uint32Array(n), m = new Uint8Array(n), T = new Uint8Array(n), f = new Uint8Array(n);
S.forEach(([kic, ra, dec, mag, teff], i) => { id[i] = kic; x[i] = Math.round((ra - 279) / 23.5 * 65535); y[i] = Math.round((dec - 36) / 17 * 65535); m[i] = Math.min(255, Math.max(0, Math.round(((mag ?? 16) - 5) * 16))); T[i] = Math.min(255, Math.round((teff || 5500) / 60)); const k = known[kic]; f[i] = !k ? 0 : Math.min(...k.p.map(p => p[0])); });
const edge = i => S.reduce((o, s) => [Math.min(o[0], s[i]), Math.max(o[1], s[i])], [999, -999]); console.log(n, 'stars', edge(1), edge(2), 'known', Object.keys(known).length);
let last = 0; const dl = id.map(v => { const d = v - last; last = v; return d; });
fs.writeFileSync(new URL('sky.bin', root), zlib.gzipSync(Buffer.concat([new Uint32Array([n]), dl, x, y, m, T, f].map(a => Buffer.from(a.buffer))), { level: 9 }));
