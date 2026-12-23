/* The planet hunting engine.
 *
 * Freestanding C, compiled to a small WebAssembly file with SIMD (see build.sh).
 * Everything the browser does to a star's light goes through this file:
 *
 *   detrend     take out the star's own slow flicker (Tukey biweight in a sliding window)
 *   ses_grid    how much does each moment look like the start of a dip of a given length?
 *   search      stack those moments at every possible orbit (fast folding)
 *   box_stat    exact-time score of one orbit
 *   transit     how dark a star with a dark limb gets behind a planet
 */
#include <stdint.h>
#include <stddef.h>
#include <wasm_simd128.h>

#define EXPORT __attribute__((visibility("default")))
#define PI 3.14159265358979323846

/* ---------- memory: one bump arena, reset by the caller ---------- */
extern uint8_t __heap_base;
static uintptr_t brk_ = 0;
EXPORT void reset(void) { brk_ = ((uintptr_t)&__heap_base + 15) & ~(uintptr_t)15; }
EXPORT void *alloc(size_t bytes) {
  if (!brk_) reset();
  uintptr_t p = brk_;
  brk_ = (brk_ + bytes + 31) & ~(uintptr_t)15;
  size_t have = __builtin_wasm_memory_size(0) * 65536u;
  if (brk_ > have) {
    if (__builtin_wasm_memory_grow(0, (brk_ - have + 65535u) / 65536u) == (size_t)-1) return 0;
  }
  return (void *)p;
}
EXPORT uintptr_t mark(void) { if (!brk_) reset(); return brk_; }
EXPORT void release(uintptr_t m) { brk_ = m; }

void *memset(void *d, int c, size_t n) { uint8_t *p = d; while (n--) *p++ = (uint8_t)c; return d; }
void *memcpy(void *d, const void *s, size_t n) {
  uint8_t *p = d; const uint8_t *q = s;
  while (n >= 16) { wasm_v128_store(p, wasm_v128_load(q)); p += 16; q += 16; n -= 16; }
  while (n--) *p++ = *q++;
  return d;
}
static inline double dsqrt(double x) { return __builtin_sqrt(x); }
static inline double dabs(double x) { return __builtin_fabs(x); }

/* arc cosine, good to about 1e-15 after one Newton step on the usual polynomial */
static double dsin(double x), dcos(double x);
static double dacos(double x) {
  if (x >= 1) return 0; if (x <= -1) return PI;
  double a = dabs(x);
  double r = dsqrt(1 - a) * (1.5707963050 + a * (-0.2145988016 + a * (0.0889789874 + a * (-0.0501743046 +
             a * (0.0308918810 + a * (-0.0170881256 + a * (0.0066700901 + a * -0.0012624911)))))));
  double s = dsin(r);
  if (s > 1e-9) r += (dcos(r) - a) / s;
  return x < 0 ? PI - r : r;
}
static double dsin(double x) {
  double k = __builtin_floor(x / PI + 0.5); x -= k * PI;
  double y = x * x, s = x * (1 + y * (-1.0 / 6 + y * (1.0 / 120 + y * (-1.0 / 5040 + y * (1.0 / 362880 +
             y * (-1.0 / 39916800 + y * (1.0 / 6227020800.0 + y * -1.0 / 1307674368000.0)))))));
  return ((long)k & 1) ? -s : s;
}
static double dcos(double x) { return dsin(x + PI / 2); }

/* k-th smallest, destroys the array */
static float kth(float *a, int n, int k) {
  int lo = 0, hi = n - 1;
  while (lo < hi) {
    float p = a[(lo + hi) >> 1]; int i = lo, j = hi;
    while (i <= j) { while (a[i] < p) i++; while (a[j] > p) j--; if (i <= j) { float t = a[i]; a[i] = a[j]; a[j] = t; i++; j--; } }
    if (k <= j) hi = j; else if (k >= i) lo = i; else break;
  }
  return a[k];
}
EXPORT float median(float *a, int n) { return n ? kth(a, n, n >> 1) : 0; }

/* ---------- 1. detrend ----------
 * For every moment: the biweight centre of all brightness within +-win/2 days.
 * Points with skip!=0 (known transits) do not vote, but still get a trend value.
 * The window never reaches across a gap longer than `gap` days. */
EXPORT void detrend(const double *t, const float *f, const uint8_t *skip, int n, double win, double gap, float *trend) {
  double half = win / 2;
  float *buf = alloc(4 * (n + 4));
  int s0 = 0;
  while (s0 < n) {
    int s1 = s0 + 1;
    while (s1 < n && t[s1] - t[s1 - 1] <= gap) s1++;
    int lo = s0, hi = s0; double loc = f[s0]; double scale = 0; int since = 999;
    for (int i = s0; i < s1; i++) {
      /* near an edge the window slides inward so it keeps its full width */
      double a = t[i] - half, b = t[i] + half;
      if (a < t[s0]) { b += t[s0] - a; a = t[s0]; }
      if (b > t[s1 - 1]) { a -= b - t[s1 - 1]; b = t[s1 - 1]; }
      while (lo < s1 && t[lo] < a) lo++;
      while (lo > s0 && t[lo - 1] >= a) lo--;
      while (hi < s1 && t[hi] <= b) hi++;
      int m = 0;
      if (since > 6 || scale <= 0) {          /* refresh centre and spread now and then */
        for (int j = lo; j < hi; j++) if (!skip || !skip[j]) buf[m++] = f[j];
        if (m < 5) { m = 0; for (int j = lo; j < hi; j++) buf[m++] = f[j]; }
        float med = kth(buf, m, m >> 1);
        for (int j = 0; j < m; j++) buf[j] = __builtin_fabsf(buf[j] - med);
        scale = kth(buf, m, m >> 1); if (scale < 1e-7) scale = 1e-7;
        loc = med; since = 0;
      }
      since++;
      double c = 5 * scale;
      for (int it = 0; it < 12; it++) {
        double sw = 0, sx = 0;
        for (int j = lo; j < hi; j++) {
          if (skip && skip[j]) continue;
          double u = (f[j] - loc) / c; u = 1 - u * u;
          if (u > 0) { u *= u; sw += u; sx += u * f[j]; }
        }
        if (sw <= 0) break;
        double nl = sx / sw, d = dabs(nl - loc); loc = nl;
        if (d < 1e-3 * scale) break;
      }
      trend[i] = (float)loc;
    }
    s0 = s1;
  }
}

/* local noise: 1.4826 * MAD in blocks of `block` days, spread to every point */
EXPORT void local_noise(const double *t, const float *x, int n, double block, float *sig) {
  float *buf = alloc(4 * (n + 4));
  int i = 0;
  float all; { for (int j = 0; j < n; j++) buf[j] = __builtin_fabsf(x[j]); all = 1.4826f * kth(buf, n, n >> 1); }
  while (i < n) {
    int j = i, m = 0;
    while (j < n && t[j] < t[i] + block) { buf[m++] = __builtin_fabsf(x[j]); j++; }
    float s = m > 40 ? 1.4826f * kth(buf, m, m >> 1) : all;
    if (s < 0.3f * all) s = 0.3f * all;
    for (int k = i; k < j; k++) sig[k] = s;
    i = j;
  }
}

/* ---------- 2. single dips ----------
 * On a grid of start times (step days), add up the weighted darkness inside a
 * window of `dur` days. Then measure how noisy those sums really are, month by
 * month, so slow leftover wobble is not mistaken for evidence.
 * Out: A = weighted darkness, B = weight; A/sqrt(B) is "how many sigma". */
static float noise_k = 1;
EXPORT float last_noise(void) { return noise_k; }
EXPORT void ses_grid(const double *t, const float *x, const float *iv, int n, double t0, double step, double dur,
                    double cad, int N, float *A, float *B) {
  double need = 0.5 * dur / cad; if (need < 1) need = 1;
  int lo = 0, hi = 0; double sa = 0, sb = 0; int cnt = 0;
  for (int i = 0; i < N; i++) {
    double a = t0 + i * step, b = a + dur;
    while (hi < n && t[hi] < b) { sa += (double)iv[hi] * x[hi]; sb += iv[hi]; if (iv[hi] > 0) cnt++; hi++; }
    while (lo < hi && t[lo] < a) { sa -= (double)iv[lo] * x[lo]; sb -= iv[lo]; if (iv[lo] > 0) cnt--; lo++; }
    if (cnt >= need && sb > 0) { A[i] = (float)sa; B[i] = (float)sb; } else { A[i] = 0; B[i] = 0; }
    if (lo == hi) { sa = sb = 0; cnt = 0; }
  }
  int blk = (int)(30.0 / step); if (blk < 64) blk = 64;
  float *buf = alloc(4 * (N + 8));
  { int m = 0; for (int j = 0; j < N; j++) if (B[j] > 0) buf[m++] = __builtin_fabsf(A[j]) / __builtin_sqrtf(B[j]);
    noise_k = m > 48 ? 1.4826f * kth(buf, m, m >> 1) : 1.3f; if (noise_k < 1) noise_k = 1; }
  for (int i = 0; i < N; i += blk) {
    int e = i + blk < N ? i + blk : N, m = 0;
    for (int j = i; j < e; j++) if (B[j] > 0) buf[m++] = __builtin_fabsf(A[j]) / __builtin_sqrtf(B[j]);
    float k = m > 48 ? 1.4826f * kth(buf, m, m >> 1) : 1.3f;
    if (k < 1) k = 1;
    float q = 1 / (k * k);
    for (int j = i; j < e; j++) { A[j] *= q; B[j] *= q; }
  }
}

/* ---------- 3. fast folding ----------
 * One pass at base period p (grid steps) folds the whole light curve at every
 * period from p to p+1, reusing partial sums, instead of folding each on its own.
 * Three things ride along: sum of A, sum of B, and the single best A, so a
 * signal that rests on one lucky dip can be marked down. */
typedef struct { float *a, *b, *m; } Tri;

static void join(Tri h, int nh, Tri q, int nq, int p, Tri o) {
  int m = nh + nq;
  double kh = m > 1 ? (double)(nh - 1) / (m - 1) : 0, kq = m > 1 ? (double)(nq - 1) / (m - 1) : 0;
  for (int s = 0; s < m; s++) {
    int ih = (int)(kh * s + 0.5), iq = (int)(kq * s + 0.5), sh = (s - iq) % p;
    const float *ha = h.a + (size_t)ih * p, *hb = h.b + (size_t)ih * p, *hm = h.m + (size_t)ih * p;
    const float *qa = q.a + (size_t)iq * p, *qb = q.b + (size_t)iq * p, *qm = q.m + (size_t)iq * p;
    float *oa = o.a + (size_t)s * p, *ob = o.b + (size_t)s * p, *om = o.m + (size_t)s * p;
    for (int part = 0; part < 2; part++) {
      int j = part ? p - sh : 0, e = part ? p : p - sh, d = part ? sh - p : sh;
      /* the last step may spill up to three values past e; whatever it spills on is
       * written afterwards (rows are made in order), so no slow one-by-one tail */
      for (; j < e; j += 4) {
        wasm_v128_store(oa + j, wasm_f32x4_add(wasm_v128_load(ha + j), wasm_v128_load(qa + j + d)));
        wasm_v128_store(ob + j, wasm_f32x4_add(wasm_v128_load(hb + j), wasm_v128_load(qb + j + d)));
        wasm_v128_store(om + j, wasm_f32x4_pmax(wasm_v128_load(hm + j), wasm_v128_load(qm + j + d)));
      }
    }
  }
}
static Tri off(Tri x, size_t k) { Tri r = { x.a + k, x.b + k, x.m + k }; return r; }
/* result lands in `out` unless rows==1, where the input itself is the answer */
static Tri ffa(Tri in, int rows, int p, Tri out, Tri tmp) {
  if (rows == 1) return in;
  int h = rows >> 1, q = rows - h; size_t k = (size_t)h * p;
  Tri a = ffa(in, h, p, tmp, out), b = ffa(off(in, k), q, p, off(tmp, k), off(out, k));
  join(a, h, b, q, p, out);
  return out;
}

#define FLOOR 3.0f
/* Search base periods p0..p1 (grid steps). Best score per log-period bin goes to
 * score/per/pha; edges[i] is the longest period in bin i. Returns how many (period, start) pairs were tried. */
EXPORT double search(float *A, float *B, int N, int p0, int p1, double step,
                     int nb, float bmed, const float *edges, float *score, float *per, float *pha) {

  size_t cap = (size_t)N + p1 + 64;
  Tri o = { alloc(4 * cap), alloc(4 * cap), alloc(4 * cap) }, u = { alloc(4 * cap), alloc(4 * cap), alloc(4 * cap) };
  Tri in = { A, B, A };
  double tested = 0; int bin = 0;
  v128_t vb = wasm_f32x4_splat(bmed), half = wasm_f32x4_splat(0.5f * bmed), zero = wasm_f32x4_splat(0);
  for (int p = p0; p < p1; p++) {
    int rows = (N + p - 1) / p;                      /* A and B are padded with zeros */
    if (rows < 2) break;
    Tri r = ffa(in, rows, p, o, u);
    tested += (double)rows * p;
    for (int s = 0; s < rows; s++) {
      double P = (p + (double)s / (rows - 1)) * step;
      while (bin < nb - 1 && P > edges[bin]) bin++;
      while (bin > 0 && P <= edges[bin - 1]) bin--;
      const float *a = r.a + (size_t)s * p, *b = r.b + (size_t)s * p, *m = r.m + (size_t)s * p;
      /* Is anything here better than this bin's best so far? Asked without square
       * roots or divisions: a/sqrt(b) > q  is  a*a > q*q*b  when a > 0. */
      float q = score[bin] > FLOOR ? score[bin] : FLOOR;
      v128_t q2 = wasm_f32x4_splat(q * q), q3 = wasm_f32x4_splat(q * q / 1.44f), any = zero; int j = 0;
      for (; j < p; j += 4) {                        /* may read past p: harmless, checked again below */
        v128_t va = wasm_v128_load(a + j), vB = wasm_v128_load(b + j), d = wasm_f32x4_sub(va, wasm_v128_load(m + j));
        v128_t b2 = wasm_f32x4_pmax(wasm_f32x4_sub(vB, vb), half);
        v128_t hit = wasm_v128_and(wasm_f32x4_gt(wasm_f32x4_mul(va, va), wasm_f32x4_mul(q2, vB)),
                                   wasm_f32x4_gt(wasm_f32x4_mul(wasm_f32x4_mul(d, d), vB), wasm_f32x4_mul(q3, wasm_f32x4_mul(b2, b2))));
        any = wasm_v128_or(any, wasm_v128_and(hit, wasm_f32x4_gt(d, zero)));
      }
      if (!wasm_v128_any_true(any)) continue;
      int at = -1; float bb = q;
      for (j = 0; j < p; j++) {
        float full = a[j] / __builtin_sqrtf(b[j] + 1e-20f), b2 = b[j] - bmed; if (b2 < 0.5f * bmed) b2 = 0.5f * bmed;
        float loo = 1.2f * (a[j] - m[j]) / b2 * __builtin_sqrtf(b[j]); if (loo < full) full = loo;
        if (full > bb) { bb = full; at = j; }
      }
      if (at >= 0) { score[bin] = bb; per[bin] = (float)P; pha[bin] = (float)(at * step); }
    }
  }
  return tested;
}

/* ---------- 4. exact score of one orbit ----------
 * idx: lookup, first point at or after t0 + i*lstep. Returns sum A, sum B, transits seen, best single. */
EXPORT void box_stat(const double *t, const float *x, const float *iv, int n, const int *idx, int ni, double t0, double lstep,
                     double P, double T, double dur, double *out) {
  double A = 0, B = 0, top = 0, topb = 0; int seen = 0, pts = 0;
  double tend = t[n - 1];
  double k0 = __builtin_ceil((t[0] - dur / 2 - T) / P);
  for (double c = T + k0 * P; c - dur / 2 <= tend; c += P) {
    double a = c - dur / 2, b = c + dur / 2; int li = (int)((a - t0) / lstep); if (li < 0) li = 0; if (li >= ni) break;
    int i = idx[li]; while (i < n && t[i] < a) i++;
    double sa = 0, sb = 0; int m = 0;
    for (; i < n && t[i] < b; i++) { sa += (double)iv[i] * x[i]; sb += iv[i]; m += iv[i] > 0; }
    if (sb > 0) { A += sa; B += sb; seen++; pts += m; if (sa * dsqrt(sa * sa) / sb > top) { top = sa * dabs(sa) / sb; topb = sb; } }
  }
  out[0] = A; out[1] = B; out[2] = seen; out[3] = top > 0 ? dsqrt(top) : 0; out[4] = topb; out[5] = pts;
}

/* ---------- 5. a planet in front of a star ----------
 * z: centre distance, k: planet radius, both in star radii; quadratic limb darkening.
 * The hidden light is summed ring by ring; r = mid + half*cos(angle) tames both edges. */
static double transit1(double z, double k, double u1, double u2) {
  z = dabs(z);
  if (z >= 1 + k || k <= 0) return 1;
  double norm = PI * (1 - u1 / 3 - u2 / 6), hid = 0;
  if (z < k) {
    double a = k - z; if (a > 1) a = 1;
    double m = dsqrt(1 - a * a);
    hid += 2 * PI * ((1 - u1 - u2) * (1 - m * m) / 2 + (u1 + 2 * u2) * (1 - m * m * m) / 3 - u2 * (1 - m * m * m * m) / 4);
  }
  double r0 = dabs(z - k), r1 = z + k < 1 ? z + k : 1;
  if (r1 > r0 && z > 1e-12) {
    const int M = 24; double mid = (r0 + r1) / 2, h = (r1 - r0) / 2, s = 0;
    for (int i = 0; i < M; i++) {
      double th = PI * (i + 0.5) / M, r = mid + h * dcos(th), mu = 1 - r * r; mu = mu > 0 ? dsqrt(mu) : 0;
      double I = 1 - u1 * (1 - mu) - u2 * (1 - mu) * (1 - mu);
      s += 2 * r * I * dacos((r * r + z * z - k * k) / (2 * r * z)) * dsin(th);
    }
    hid += s * h * PI / M;
  }
  return 1 - hid / norm;
}
EXPORT void transit(const double *z, int n, double k, double u1, double u2, double *out) {
  for (int i = 0; i < n; i++) out[i] = transit1(z[i], k, u1, u2);
}

/* light curve at time offsets dt (days) from mid transit, blurred over the exposure */
static void curve(const double *dt, int n, double P, double k, double b, double ar, double u1, double u2, double texp, double *out) {
  int ss = texp > 0 ? 7 : 1; double w = 2 * PI / P, ci = b / ar;
  for (int i = 0; i < n; i++) {
    double s = 0;
    for (int j = 0; j < ss; j++) {
      double ph = w * (dt[i] + texp * ((j + 0.5) / ss - 0.5)), sn = ar * dsin(ph), cs = ar * ci * dcos(ph);
      s += transit1(dsqrt(sn * sn + cs * cs), k, u1, u2);
    }
    out[i] = s / ss;
  }
}
EXPORT void light_curve(const double *dt, int n, double P, double k, double b, double ar, double u1, double u2, double texp, double *out) {
  curve(dt, n, P, k, b, ar, u1, u2, texp, out);
}
/* chi-squared of folded data y (weights w), with the best flat baseline taken out */
EXPORT double curve_chi2(const double *dt, const double *y, const double *w, int n, double P, double k, double b, double ar,
                         double u1, double u2, double texp, double *tmp) {
  curve(dt, n, P, k, b, ar, u1, u2, texp, tmp);
  double sw = 0, sd = 0, c = 0;
  for (int i = 0; i < n; i++) { sw += w[i]; sd += w[i] * (y[i] - tmp[i]); }
  double base = sd / sw;
  for (int i = 0; i < n; i++) { double d = y[i] - tmp[i] - base; c += w[i] * d * d; }
  return c;
}
