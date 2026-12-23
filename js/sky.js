// Stars and planets, drawn: a glowing disc in the star's true colour, darker at its edge.
/** Colour of a glowing body at a temperature in kelvin, as the eye sees it. */
export function starColour(T = 5700, a = 1) {
  T = Math.max(2300, Math.min(12000, T)) / 100;
  const r = T <= 66 ? 255 : 329.7 * (T - 60) ** -0.1332, g = T <= 66 ? 99.47 * Math.log(T) - 161.12 : 288.12 * (T - 60) ** -0.0755, b = T >= 66 ? 255 : T <= 19 ? 0 : 138.52 * Math.log(T - 10) - 305.04;
  // lift saturation a little: a screen washes these colours out
  const m = (r + g + b) / 3, k = v => Math.round(Math.max(0, Math.min(255, m + (v - m) * 1.35))); return `rgba(${k(r)},${k(g)},${k(b)},${a})`;
}
const cache = new Map();
function disc(T) {
  if (cache.has(T)) return cache.get(T);
  const S = 720, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), R = S / 2;
  const [r0, g0, b0] = starColour(T).match(/\d+/g).map(Number), im = g.createImageData(S, S), d = im.data; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const cells = Array.from({ length: 900 }, () => [rnd() * 2 - 1, rnd() * 2 - 1]), grid = new Map(); cells.forEach(p => { const k = `${Math.floor(p[0] * 12)},${Math.floor(p[1] * 12)}`; (grid.get(k) || grid.set(k, []).get(k)).push(p); });
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = (x + .5 - R) / R, v = (y + .5 - R) / R, q = u * u + v * v, i = (y * S + x) * 4; if (q > 1) continue;
    const mu = Math.sqrt(1 - q), I = 1 - 0.55 * (1 - mu) - 0.2 * (1 - mu) ** 2; // limb darkening
    const s = Math.asin(Math.min(1, Math.sqrt(q))) / Math.max(1e-6, Math.sqrt(q)) * 0.62, a = u * s, b = v * s; let n1 = 9, n2 = 9; const gx = Math.floor(a * 12), gy = Math.floor(b * 12);
    for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const p of grid.get(`${gx + j},${gy + k}`) || []) { const e = (p[0] - a) ** 2 + (p[1] - b) ** 2; if (e < n1) { n2 = n1; n1 = e; } else if (e < n2) n2 = e; }
    const gr = 0.955 + 0.6 * Math.min(0.08, Math.sqrt(n2) - Math.sqrt(n1)), L = I * gr;
    d[i] = Math.min(255, r0 * L * 1.04 + 18 * mu); d[i + 1] = Math.min(255, g0 * (0.75 * L + 0.25 * L * L) * 1.04 + 14 * mu); d[i + 2] = Math.min(255, b0 * (0.5 * L + 0.5 * L * L)); d[i + 3] = 255 * Math.min(1, (1 - Math.sqrt(q)) * R);
  }
  g.putImageData(im, 0, 0); cache.set(T, c); return c;
}
export function drawStar(g, x, y, R, T, glow = 1) {
  if (glow > 0) { const h = g.createRadialGradient(x, y, R * 0.9, x, y, R * 2.4); h.addColorStop(0, starColour(T, 0.34 * glow)); h.addColorStop(0.25, starColour(T, 0.1 * glow)); h.addColorStop(1, starColour(T, 0)); g.fillStyle = h; g.fillRect(x - R * 2.4, y - R * 2.4, R * 4.8, R * 4.8); }
  g.imageSmoothingQuality = 'high'; g.drawImage(disc(T), x - R, y - R, R * 2, R * 2);
}
export function drawPlanet(g, x, y, r, T, away = false) {
  g.beginPath(); g.arc(x, y, Math.max(1.2, r), 0, 7); g.fillStyle = '#07080c'; g.fill();
  if (away) { const q = g.createRadialGradient(x, y, r * 0.2, x, y, r); q.addColorStop(0, 'rgba(255,255,255,.02)'); q.addColorStop(1, starColour(T, 0.28)); g.fillStyle = q; g.fill(); }
}
