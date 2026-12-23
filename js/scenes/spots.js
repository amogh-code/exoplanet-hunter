import { ask } from '../lab.js'; import { River } from '../river.js'; import { el, paper } from '../app.js';
const P = 9.434152, LO = Math.log(0.16), HI = Math.log(16);
export default {
  id: 'spots', name: 'Rub out the starspots', title: 'Rub out the starspots',
  async mount(c) {
    const wide = innerWidth > 760, rc = el('canvas', { style: 'left:0;right:0;bottom:0;width:100%;height:56vh' }), river = new River(rc); c.root.append(rc, el('h1', { className: 'wide' }, 'Rub out the starspots.'));
    const top = paper(c.root, `left:0;right:0;top:${wide ? 21 : 19}vh;width:100%;height:23vh;cursor:ew-resize`);
    let w = Math.log(12), aim = w, v = 0, lc, win = 0, busy = false, held = false, won = false, hold = 0, T = 0, res = null, fade = 0, touched = 0, tr = null, look = 300;
    lc = await ask('load', { id: '11554435', url: new URL('../../data/stars/11554435.lc', import.meta.url).href }); if (!c.live) return; const base = 0.0006;
    async function redo() { if (busy) return; busy = true; const want = w; const r = await ask('clean', { id: '11554435', win: Math.exp(want) }); busy = false; if (!c.live) return; res = r; tr = r.trend; river.set(lc.t, r.x.map(a => a / base)); if (!T) { T = 150; const r2 = await ask('clean', { id: '11554435', win: 1.4 }); const keep = river.x; river.set(lc.t, r2.x.map(a => a / base)); const n = 400, p = river.profile(P, 0, n); let b = 0, bi = 0; p.forEach((s, i) => { const q = s + p[(i + 1) % n] + p[(i + n - 1) % n]; if (q > b) { b = q; bi = i; } }); const t0 = ((bi + 0.5) / n - 0.5) * P; T = t0 + Math.round((river.mid - t0) / P) * P; river.set(lc.t, keep); } win = want; }
    redo(); const s0 = lc.t.findIndex(t => t > look), s1 = lc.t.findIndex(t => t > look + (wide ? 48 : 26));
    c.on(top.e, 'pointerdown', e => { held = true; top.e.setPointerCapture(e.pointerId); set(e); }); c.on(top.e, 'pointermove', e => held && set(e)); c.on(window, 'pointerup', () => { held = false; });
    c.on(window, 'keydown', e => { if (e.key === 'ArrowRight') aim += 0.08; if (e.key === 'ArrowLeft') aim -= 0.08; touched++; }); c.on(window, 'wheel', e => { aim -= e.deltaY * 0.0015; touched++; }, { passive: true });
    const px = () => top.w / (lc.t[s1] - lc.t[s0]); function set(e) { touched++; aim = Math.log(Math.max(0.16, Math.abs(e.clientX - top.w / 2) * 2 / px())); }
    c.loop((time, dt) => {
      aim = Math.max(LO, Math.min(HI, aim)); v += ((aim - w) * 160 - v * 15) * dt; w += v * dt; if (Math.abs(w - win) > 0.03) redo(); fade = Math.min(1, fade + dt * 2); if (res) river.draw(P, T, { gain: 0.09, fade });
      const W = Math.exp(w), good = W > 0.62 && W < 2.1; if (!won && res && touched) { if (good && Math.abs(v) < 0.3 && Math.abs(win - w) < 0.06) { hold += dt; if (hold > 0.9) finish(); } else hold = 0; }
      if (!won) c.say(!touched ? 'Pull the eraser narrower' : W < 0.62 ? 'Too narrow. You rubbed out the planet too' : good ? 'Hold it' : 'Narrower'); paint(W);
    });
    function paint(W) {
      const g = top.fit(), { w, h } = top; if (!tr) return; let lo = 9, hi = 0; for (let i = s0; i < s1; i++) { lo = Math.min(lo, lc.f[i]); hi = Math.max(hi, lc.f[i]); } const X = t => (t - lc.t[s0]) * px(), Y = f => 12 + (hi - f) / (hi - lo) * (h - 24);
      // the eraser: everything slower than this width gets rubbed out
      const e = W * px(); g.fillStyle = 'rgba(18,22,26,.09)'; g.fillRect(w / 2 - e / 2, 0, e, h); g.fillStyle = '#12161a'; for (const s of [-1, 1]) { g.fillRect(w / 2 + s * e / 2 - 0.75, 0, 1.5, h); g.beginPath(); g.arc(w / 2 + s * e / 2, h / 2, 10, 0, 7); g.fillStyle = '#e7e6dc'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#12161a'; g.stroke(); g.fillStyle = '#12161a'; }
      g.strokeStyle = 'rgba(18,22,26,.28)'; g.lineWidth = 9; g.lineJoin = 'round'; line(tr, 0.4); g.fillStyle = '#12161a'; for (let i = s0; i < s1; i++) { g.beginPath(); g.arc(X(lc.t[i]), Y(lc.f[i]), 1.25, 0, 7); g.fill(); }
      function line(a, gap) { g.beginPath(); for (let i = s0; i < s1; i++) i > s0 && lc.t[i] - lc.t[i - 1] < gap ? g.lineTo(X(lc.t[i]), Y(a[i])) : g.moveTo(X(lc.t[i]), Y(a[i])); g.stroke(); }
    }
    function finish() { won = true; aim = Math.log(1.3); c.say(''); c.positive(true, innerWidth / 2, innerHeight * 0.72); navigator.vibrate?.(30); setTimeout(() => { if (c.live) { c.front.append(el('div', { className: 'found' }, el('b', {}, 'Kepler-63 b'), el('span', {}, 'A giant that hid behind its star’s own freckles.'))); c.done(); } }, 1000); }
  },
};
