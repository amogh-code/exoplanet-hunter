// The skyline: how well every possible orbit explains the light. Real orbits stand up like needles.
import { EDGES } from './engine.js';
export const PMIN = 0.5, PMAX = EDGES[EDGES.length - 1];
export const across = P => Math.log(P / PMIN) / Math.log(PMAX / PMIN);
export function skyline(g, score, x0, w, base, H, scale) {
  const N = score.length, step = Math.max(1, N / w); g.beginPath(); g.moveTo(x0, base);
  for (let i = 0; i < N; i += step) { let v = 0; for (let j = Math.floor(i); j < i + step && j < N; j++) if (score[j] > v) v = score[j]; g.lineTo(x0 + i / N * w, base - Math.min(1.25, v / scale) * H); }
  g.lineTo(x0 + w, base); g.closePath(); g.fill();
}
export function days(g, x0, w, base) {
  g.textAlign = 'center'; g.font = '13px B612'; for (const [P, s] of [[1, '1 day'], [10, '10'], [100, '100'], [365, 'a year']]) { const x = x0 + across(P) * w; g.fillText(s, x, base + 20); g.fillRect(x - 0.5, base, 1, 6); }
}
