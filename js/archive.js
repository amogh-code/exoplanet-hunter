// Fetches stars straight from NASA's public archive (MAST, on Amazon's open data bucket),
// and packs or unpacks the small copies that ship with this site.
import { readFits } from './fits.js';

export const BUCKET = 'https://stpubdata.s3.amazonaws.com/';
const WANT = ['TIME', 'PDCSAP_FLUX', 'SAP_QUALITY', 'QUALITY', 'MOM_CENTR1', 'MOM_CENTR2', 'POS_CORR1', 'POS_CORR2'];
// spacecraft turning, safe mode, thruster kicks, known detector faults
const BAD = 1 | 2 | 4 | 8 | 32 | 256 | 8192 * 2 | 65536 | 1048576;

async function get(url, tries = 3) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (r.ok) return r;
      if (r.status === 404 || r.status === 403 || i >= tries - 1) throw Object.assign(new Error('The archive said ' + r.status), { status: r.status });
    } catch (e) { if (e.status || i >= tries - 1) throw e; }
    await new Promise(k => setTimeout(k, 400 * 2 ** i));
  }
}

export async function listKepler(kic) {
  const id = String(kic).padStart(9, '0');
  const prefix = `kepler/public/lightcurves/${id.slice(0, 4)}/${id}/`;
  const xml = await (await get(`${BUCKET}?list-type=2&prefix=${prefix}`)).text();
  return [...xml.matchAll(/<Key>([^<]+_llc\.fits)<\/Key>/g)].map(m => m[1]).sort();
}

const med = a => { const b = Float64Array.from(a).sort(); return b.length ? b[b.length >> 1] : NaN; };

/** One quarter of FITS data -> clean arrays, brightness divided by its own median. */
export function quarter(buffer) {
  const { primary: h, cols } = readFits(buffer, WANT);
  const T = cols.TIME, F = cols.PDCSAP_FLUX, Q = cols.SAP_QUALITY || cols.QUALITY;
  const t = [], f = [], cx = [], cy = [];
  for (let i = 0; i < T.length; i++) {
    if (!(T[i] > 0) || !(F[i] > 0) || (Q && Q[i] & BAD)) continue;
    t.push(T[i]); f.push(F[i]);
    cx.push(cols.MOM_CENTR1 ? cols.MOM_CENTR1[i] - (cols.POS_CORR1 ? cols.POS_CORR1[i] : 0) : NaN);
    cy.push(cols.MOM_CENTR2 ? cols.MOM_CENTR2[i] - (cols.POS_CORR2 ? cols.POS_CORR2[i] : 0) : NaN);
  }
  const m = med(f), mx = med(cx.filter(Number.isFinite)), my = med(cy.filter(Number.isFinite));
  return {
    head: h, quarter: h.QUARTER ?? h.SECTOR ?? h.CAMPAIGN ?? 0, level: m, t,
    f: f.map(v => v / m), cx: cx.map(v => v - mx), cy: cy.map(v => v - my),
  };
}

export function join(parts) {
  parts = parts.filter(p => p.t.length > 20).sort((a, b) => a.t[0] - b.t[0]);
  if (!parts.length) throw new Error('This star has no usable measurements.');
  const n = parts.reduce((s, p) => s + p.t.length, 0);
  const lc = { t: new Float64Array(n), f: new Float32Array(n), cx: new Float32Array(n), cy: new Float32Array(n), segs: [] };
  let at = 0;
  for (const p of parts) {
    lc.t.set(p.t, at); lc.f.set(p.f, at); lc.cx.set(p.cx, at); lc.cy.set(p.cy, at);
    lc.segs.push({ q: p.quarter, at, n: p.t.length, level: p.level }); at += p.t.length;
  }
  const h = parts[parts.length - 1].head;
  lc.star = { kic: h.KEPLERID || null, name: h.OBJECT, mag: h.KEPMAG ?? h.TESSMAG, teff: h.TEFF, logg: h.LOGG, rad: h.RADIUS, ra: h.RA_OBJ, dec: h.DEC_OBJ };
  return lc;
}

/** Any Kepler star, live from the archive. onpart(done, total, quarter) as pieces land. */
export async function fetchKepler(kic, onpart) {
  const keys = await listKepler(kic);
  if (!keys.length) throw new Error(`Kepler never watched star ${kic}.`);
  let done = 0;
  const parts = await Promise.all(keys.map(async k => {
    const q = quarter(await (await get(BUCKET + k)).arrayBuffer());
    onpart?.(++done, keys.length, q); return q;
  }));
  return join(parts);
}

// ---------- small copies ----------
const pipe = async (data, S) => new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(S)).arrayBuffer());

export async function pack(lc, withCentroid = false) {
  const n = lc.t.length, d = new Float32Array(n - 1);
  for (let i = 1; i < n; i++) d[i - 1] = Math.abs(lc.f[i] - lc.f[i - 1]);
  const noise = 1.05 * med(d); let lo = Infinity, hi = -Infinity;
  for (const v of lc.f) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const unit = Math.max(noise / 24, Math.max(hi - 1, 1 - lo) / 32700);
  const T = new Int32Array(n), F = new Int16Array(n); let prev = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.round(lc.t[i] * 1e5); T[i] = v - prev; prev = v;
    F[i] = Math.round((lc.f[i] - 1) / unit);
  }
  const head = { v: 1, n, unit, star: lc.star, segs: lc.segs, c: 0 };
  const chunks = [T, F];
  if (withCentroid) {
    head.c = 5e-6 * Math.max(1, Math.round(med(Float32Array.from(lc.cx.filter(Number.isFinite), Math.abs)) * 60));
    for (const c of [lc.cx, lc.cy]) chunks.push(Int16Array.from(c, v => Number.isFinite(v) ? Math.max(-32767, Math.min(32767, Math.round(v / head.c))) : -32768));
  }
  let js = JSON.stringify(head); while ((js.length + 4) % 8) js += ' ';
  const hb = new TextEncoder().encode(js), len = new Uint32Array([hb.length]);
  return pipe(new Blob([len, hb, ...chunks]), new CompressionStream('gzip'));
}

export async function unpack(bytes) {
  const raw = (await pipe(bytes, new DecompressionStream('gzip'))).buffer, L = new Uint32Array(raw, 0, 1)[0];
  const h = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, L))), n = h.n; let at = 4 + L;
  const T = new Int32Array(raw, at, n); at += 4 * n;
  const F = new Int16Array(raw, at, n); at += 2 * n;
  const lc = { t: new Float64Array(n), f: new Float32Array(n), segs: h.segs, star: h.star };
  let s = 0; for (let i = 0; i < n; i++) { s += T[i]; lc.t[i] = s / 1e5; lc.f[i] = 1 + F[i] * h.unit; }
  if (h.c) for (const k of ['cx', 'cy']) { const C = new Int16Array(raw, at, n); at += 2 * n; lc[k] = Float32Array.from(C, v => v === -32768 ? NaN : v * h.c); }
  return lc;
}
