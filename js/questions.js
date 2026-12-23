// The impostor tests. question() asks the light one thing at a time and keeps a number,
// the line it must not cross, and what a "no" would mean.

/** Every crossing measured on its own: how deep, how sure, how early or late. */
export function crossings({ P, T, D, mes, seen }, t, y, w) {
  const n = t.length, out = []; let i = 0;
  const typical = mes / Math.sqrt(Math.max(1, seen)), reach = typical > 25 ? 1.8 * D : 0.9 * D, wide = reach + D;
  for (let k = Math.ceil((t[0] - D - T) / P); ; k++) {
    const c = T + k * P; if (c > t[n - 1] + D) break;
    while (i < n && t[i] < c - wide) i++;
    let e = i; while (e < n && t[e] < c + wide) e++;
    const sum = (at, h) => { let a = 0, b = 0, m = 0; for (let j = i; j < e; j++) if (w[j] > 0 && Math.abs(t[j] - c - at) < h) { a += w[j] * (1 - y[j]); b += w[j]; m++; } return { d: b ? a / b : 0, b, m }; };
    let late = 0;
    if (typical > 6 && e - i > 6) {
      const s = [], step = D / 24; let top = 0;
      for (let o = -reach; o <= reach; o += step) { const r = sum(o, D / 2), v = r.b ? r.d * Math.sqrt(r.b) : 0; s.push(v); if (v > top) top = v; }
      let a = 0, z = 0; s.forEach((v, j) => { const g = Math.max(0, v - 0.8 * top); a += g * (j * step - reach); z += g; });
      if (top > 0.6 * typical && z) late = a / z;
    }
    const q = sum(late, D * 0.42); if (q.m) out.push({ c, i: k, d: q.d, s: 1 / Math.sqrt(q.b), late });
  }
  return out;
}

/** How sure are we of a second dip exactly half an orbit later? */
export function opposite(E, p, t, x, iv) {
  const sc = E.scorer(t, x, iv), r = sc.at(p.P, p.T + p.P / 2, p.D); sc.free(); return without(r) / p.noise;
}
/** Strength of a signal after its single best moment is thrown away. */
const without = r => { const A = r.A - r.top * Math.sqrt(r.topB), B = r.B - r.topB; return B > 0 && r.seen > 1 ? Math.min(r.snr, 1.1 * A / B * Math.sqrt(r.B)) : 0; };

export function question(E, p, { t, y, w, x, iv, lc, cad, span, rho }) {
  const { P, T, D } = p, n = t.length, tests = [], k = p.noise;
  for (const q of p.each) q.e = q.s * k;
  const each = p.each;
  const mean = l => { let a = 0, b = 0; for (const q of l) { a += q.d / q.e ** 2; b += 1 / q.e ** 2; } return b ? { d: a / b, e: Math.sqrt(1 / b), n: l.length } : { d: 0, e: 1, n: 0 }; };
  const odd = mean(each.filter(q => q.i & 1)), even = mean(each.filter(q => !(q.i & 1))), all = mean(each);
  p.depth = all.d; p.depthErr = all.e;
  // for a binary star the scatter IS the odd-even difference, so it only softens the verdict when both groups are messy
  const inner = g => { const m = mean(g); let c = 0; for (const q of g) c += ((q.d - m.d) / q.e) ** 2; return Math.sqrt(Math.max(1, c / Math.max(1, g.length - 1))); };
  const mess = Math.max(inner(each.filter(q => q.i & 1)), inner(each.filter(q => !(q.i & 1))));
  // tiny real differences are allowed when the dips are enormous
  const oe = Math.abs(odd.d - even.d) / Math.hypot(odd.e * mess, even.e * mess, 0.015 * all.d);
  tests.push({ id: 'odd', ok: !(oe > 4 && odd.n > 1 && even.n > 1), v: oe, lim: 4, odd: odd.d, even: even.d });

  // anything else happening elsewhere in the orbit?
  const sc = E.scorer(t, x, iv), S = Math.max(24, Math.min(400, Math.round(P / D * 4))), scan = [];
  for (let i = 0; i < S; i++) { const ph = i / S, r = sc.at(P, T + ph * P, D); scan.push({ ph, s: (r.snr > 0 ? without(r) : r.snr) / k, d: r.depth }); }
  sc.free();
  const far = scan.filter(q => Math.min(q.ph, 1 - q.ph) * P > 1.6 * D); let sec = { s: 0, d: 0, ph: 0.5 };
  for (const q of far) if (q.s > sec.s) sec = q;
  const sep = q => { const g = Math.abs(q.ph - sec.ph); return Math.min(g, 1 - g) * P; };
  const third = Math.max(0, ...far.filter(q => sep(q) > 1.6 * D).map(q => q.s)), up = Math.max(0, ...far.map(q => -q.s)), rest = Math.max(third, up);
  p.scan = scan; p.second = sec;
  // a hot giant planet can glow a little on its own: faint second dips are fine
  const glow = p.fit.k ** 2 * (p.fit.ar ? 1.3 * Math.exp(-1 / Math.max(0.1, p.temp * 1.3 / 6000) * 2.9 + 2.9 / Math.max(0.5, (p.star.teff || 5700) / 6000)) + 1 / p.fit.ar ** 2 : 0);
  tests.push({ id: 'second', ok: !(sec.s > 7 && sec.s - rest > 3 && sec.d > 1.5 * glow && sec.d > 0.004 * all.d), v: sec.s, lim: 7, at: sec.ph, d: sec.d });
  tests.push({ id: 'alone', ok: !(p.mes < 15 && p.mes - rest < 1.5) && !(p.mes < 40 && rest > 5 && rest > 0.55 * p.mes), v: p.mes, lim: rest + 1.5, rest });

  tests.push({ id: 'big', ok: p.rp < 22, v: p.rp, lim: 22 });
  const V = p.fit.k + p.fit.b; tests.push({ id: 'vee', ok: !(V > 1.04 && p.fit.k > 0.12), v: V, lim: 1.04 });

  // does it take as long as gravity says it should?
  const full = 13 / 24 * Math.cbrt(P / 365.25 / rho), q = p.fit.T14 / full;
  tests.push({ id: 'time', ok: q < 2.6 && D / P < 0.32, v: q, lim: 2.6 });

  // do the crossings agree with each other?
  let chi = 0; for (const e of each) chi += ((e.d - all.d) / Math.hypot(e.e, 0.08 * all.d)) ** 2; chi /= Math.max(1, each.length - 1);
  const alive = each.filter(e => e.d > 0.3 * all.d - 2 * e.e).length / Math.max(1, each.length);
  tests.push({ id: 'steady', ok: !(chi > 4 && p.mes < 40) && alive > 0.6 && p.seen >= 3, v: chi, lim: 4 });

  // does the light itself shift sideways? Then the dip belongs to a neighbour.
  if (lc.cx && Number.isFinite(lc.cx[n >> 1])) {
    const shift = c => {
      let a = 0, na = 0, b = 0, nb = 0; const v = [];
      const f = Float32Array.from(c, z => Number.isFinite(z) ? 1 + z : 1), tr = E.trend(t, f, Math.max(1, D * 4), Uint8Array.from(t, u => { const g = (u - T) / P; return Math.abs(g - Math.round(g)) * P < D * 0.7 ? 1 : 0; }));
      for (let i = 0; i < n; i++) { if (!(w[i] > 0) || !Number.isFinite(c[i])) continue; const g = (t[i] - T) / P, h = Math.abs(g - Math.round(g)) * P, z = f[i] - tr[i];
        if (h < D * 0.42) { a += z; na++; } else if (h > D * 0.75 && h < D * 2.5) { b += z; nb++; v.push(Math.abs(z)); } }
      if (na < 3 || nb < 10) return [0, 1]; v.sort((q, r) => q - r); const s = 1.4826 * v[v.length >> 1];
      return [a / na - b / nb, 1.5 * s * Math.sqrt(1 / na + 1 / nb)];
    };
    const [dx, ex] = shift(lc.cx), [dy, ey] = shift(lc.cy), sig = Math.hypot(dx / ex, dy / ey), scale = 3.98 / Math.max(1e-6, all.d);
    const off = Math.hypot(dx, dy) * scale; p.shift = { dx: -dx * scale, dy: -dy * scale, off, err: Math.hypot(ex, ey) * scale, sig };
    tests.push({ id: 'moves', ok: !(sig > 5 && off > 4), v: off, lim: 4, sig });
  }
  p.tests = tests; p.ok = tests.every(q => q.ok && Number.isFinite(q.v)) && each.length > 2;
}
