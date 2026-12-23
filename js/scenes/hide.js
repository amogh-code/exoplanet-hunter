import { ask } from '../lab.js'; import { drawStar } from '../sky.js'; import { el, paper } from '../app.js'; import { skyline, days, across, PMIN, PMAX } from '../skyline.js';
// Star 10959701 is nearly the Sun: 5,763 K, 1.05 Suns wide, and nothing was ever found around it.
const KIC = 10959701, RAD = 1.045, RHO = 0.79, MASS = RHO * RAD ** 3, RLO = 0.35, RHI = 15, HOME = [['Mercury', 88, 0.383], ['Venus', 224.7, 0.95], ['Earth', 365.25, 1]];
/** The faintest planet this engine still hears in this star, from its own noise (measured by planting planets). */
export const edge = P => P > 490 ? 99 : Math.sqrt((P > 290 ? 9.5 : 7.1) / 12.2 * Math.cbrt(P / 10));
export default {
  id: 'hide', name: 'Hide a planet', title: 'Hide a planet. See if it gets found.',
  async mount(c) {
    const wide = innerWidth > 760, pg = paper(c.root, 'inset:0;width:100%;height:100%;cursor:none'), title = el('span', {}, 'Hide a planet. See if it gets found.'); c.root.append(el('h1', { className: 'wide' }, title));
    const X0 = 24, W = () => innerWidth - 48, top = () => innerHeight * (wide ? 0.2 : 0.23), bot = () => innerHeight * 0.66, base = () => innerHeight - (wide ? 96 : 120), X = P => X0 + across(P) * W(), Y = R => bot() - Math.log(R / RLO) / Math.log(RHI / RLO) * (bot() - top());
    const Pof = x => Math.max(PMIN * 1.05, Math.min(PMAX * 0.99, PMIN * (PMAX / PMIN) ** ((x - X0) / W()))), Rof = y => Math.max(RLO, Math.min(RHI, RLO * (RHI / RLO) ** ((bot() - y) / (bot() - top())))), px = R => Math.max(2, R * (wide ? 5.2 : 3.4));
    const marks = []; let cur = null, live = null, held = false, score = null, seen = null, scale = 12, won = false, line = 0, on = 0, ready = false, call = null;
    ask('load', { id: String(KIC), url: new URL(`../../data/stars/${KIC}.lc`, import.meta.url).href, star: { rad: RAD, teff: 5763 } }).then(() => { ready = true; }); c.leave = () => call?.cancel();
    const set = e => { cur = { P: Pof(e.clientX), R: Rof(e.clientY - (e.pointerType === 'touch' ? 54 : 0)), x: e.clientX }; };
    c.on(pg.e, 'pointerdown', e => { if (live || won) return; held = true; pg.e.setPointerCapture(e.pointerId); set(e); }); c.on(pg.e, 'pointermove', e => { if (!live && !won && (held || e.pointerType === 'mouse')) set(e); }); c.on(pg.e, 'pointerup', () => { if (held && cur && !live) { held = false; plant(cur); } held = false; }); c.on(pg.e, 'pointerleave', () => { if (!held && !live) cur = null; });
    c.on(window, 'keydown', e => { if (live || won) return; const k = { ArrowLeft: [0.94, 1], ArrowRight: [1.06, 1], ArrowUp: [1, 1.07], ArrowDown: [1, 0.935] }[e.key]; if (k) { cur ||= { P: 20, R: 3 }; cur.P = Math.max(PMIN * 1.05, Math.min(PMAX * 0.99, cur.P * k[0])); cur.R = Math.max(RLO, Math.min(RHI, cur.R * k[1])); } if ((e.key === 'Enter' || e.key === ' ') && cur && e.target === document.body) plant(cur); });
    async function plant({ P, R }) {
      if (!ready) return; const m = live = { P, R, at: performance.now(), s: 0, pop: 0 }; marks.push(m); cur = null; score = null; const ar = Math.cbrt(MASS * (P / 365.25) ** 2) * 215.03 / RAD; c.say('Planted. The engine has no idea');
      call = ask('hunt', { id: String(KIC), max: 1, plant: { P, T: 140 + (P * 0.61803 * marks.length) % P, k: R / 109.076 / RAD, b: 0.2, ar, reach: P / Math.PI / ar * 1.4 + 0.05 } }, d => { if (d.kind === 'search') { score = d.score; seen ||= new Float32Array(score.length); if (d.done === d.of) c.say('Sifting'); } });
      const r = await call, p = r.planets[0], ok = p && [1, 0.5, 2].some(h => Math.abs(p.P / P / h - 1) < 0.004); if (!c.live) return; m.s = ok ? 1 : -1; m.pop = 1; live = null; navigator.vibrate?.(ok ? 30 : [15, 50, 15]);
      const secs = ((performance.now() - m.at) / 1000).toFixed(1), hit = marks.filter(q => q.s > 0).length, miss = marks.filter(q => q.s < 0).length;
      c.say(ok ? `Found in ${secs} seconds. ${miss ? 'Hide another' : 'Hide a smaller one'}` : `Missed. ${hit ? 'Hide another' : 'Now try a bigger one'}`); if (hit && miss && marks.length >= 4) setTimeout(() => c.live && !live && finish(), 1100);
    }
    c.loop((time, dt) => {
      const g = pg.fit(); g.fillStyle = g.strokeStyle = '#12161a'; g.lineWidth = 1; if (won) line = Math.min(1, line + dt / 1.4);
      if (score) { let mx = 10; for (let i = 0; i < score.length; i++) { seen[i] += (score[i] - seen[i]) * Math.min(1, dt * 10); if (score[i] > mx) mx = score[i]; } if (won) mx *= 3; scale += (mx - scale) * Math.min(1, dt * 8); skyline(g, seen, X0, W(), base(), base() - bot() - 26, scale); } else { g.fillRect(X0, base() - 1.5, W(), 1.5); if (seen) for (let i = 0; i < seen.length; i++) seen[i] *= 0.9; }
      days(g, X0, W(), base());
      g.setLineDash([2, 4]); for (const [n, P, R] of HOME) { const x = X(P), y = Y(R), r = px(R); if (won && n === 'Earth') continue; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.stroke(); g.font = '13px B612'; const e = n === 'Earth'; g.textAlign = e && wide ? 'left' : 'right'; g.fillText(n, e ? (wide ? x + r + 8 : innerWidth - 14) : x - r - 8, y + (e ? (wide ? 5 : -14) : n === 'Venus' ? 16 : 5)); } g.setLineDash([]);
      for (const m of marks) {
        const x = X(m.P), y = Y(m.R), r = px(m.R); m.pop *= Math.exp(-dt * 5); if (m === live) { const q = (time * 0.9) % 1; g.globalAlpha = 1 - q; g.beginPath(); g.arc(x, y, r + q * 46, 0, 7); g.stroke(); g.globalAlpha = 1; }
        g.beginPath(); g.arc(x, y, r * (1 + m.pop * 0.5), 0, 7); if (m.s >= 0) { g.fill(); if (m.s > 0) { g.globalAlpha = 0.55; g.beginPath(); g.moveTo(x, y + r + 4); g.lineTo(x, base()); g.stroke(); g.globalAlpha = 1; g.beginPath(); g.arc(x, y, r + 6, 0, 7); g.stroke(); } } else { g.fillStyle = '#e7e6dc'; g.fill(); g.fillStyle = '#12161a'; g.lineWidth = 2; g.stroke(); const q = r + 7; g.beginPath(); g.moveTo(x - q, y + q); g.lineTo(x + q, y - q); g.stroke(); g.lineWidth = 1; }
      }
      if (cur && !live && !won) { const x = X(cur.P), y = Y(cur.R), r = px(cur.R); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 0.4; g.beginPath(); g.moveTo(x, y + r + 5); g.lineTo(x, base()); g.stroke(); g.globalAlpha = 1; g.font = '14px B612'; const right = x > innerWidth - 190; g.textAlign = right ? 'right' : 'left'; const tx = x + (right ? -r - 12 : r + 12); g.fillText(`${cur.R.toFixed(1)} Earths wide`, tx, y - 2); g.fillText(`${cur.P < 10 ? cur.P.toFixed(1) : Math.round(cur.P)} day year`, tx, y + 17); }
      if (won) { // everything under this line stays hidden
        g.save(); const P1 = 490, end = PMIN * (P1 / PMIN) ** line; g.beginPath(); for (let i = 0; i <= 160; i++) { const P = PMIN * (end / PMIN) ** (i / 160); g.lineTo(X(P), Y(edge(P))); } g.lineWidth = 3; g.stroke(); g.lineTo(X(end), bot()); g.lineTo(X0, bot()); g.closePath(); g.clip(); g.lineWidth = 1; g.globalAlpha = 0.35; g.beginPath(); for (let x = -innerHeight; x < innerWidth; x += 11) { g.moveTo(x, bot()); g.lineTo(x + innerHeight, bot() - innerHeight); } g.stroke(); g.restore(); gold(time);
      }
      if (!marks.length && !held && ready) c.say(cur ? 'Up is bigger. Right is a longer year. Let go to plant' : wide ? 'Up is bigger. Right is a longer year' : 'Press, slide, let go');
    });
    function gold(time) { on = Math.min(1, on + 0.012); const g = c.sky.g, x = X(365.25), y = Y(1); g.clearRect(0, 0, innerWidth, innerHeight); g.globalAlpha = on; const q = (time * 0.5) % 1; g.strokeStyle = `rgba(159,200,255,${1 - q})`; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 8 + q * 40, 0, 7); g.stroke(); g.fillStyle = '#9fc8ff'; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.font = '15px B612'; g.textAlign = 'right'; g.fillText('You are here', innerWidth - 22, y + 46); g.globalAlpha = 1; }
    function finish() { won = true; cur = null; pg.e.style.cursor = 'default'; c.say(''); c.positive(true, X(365.25), Y(1)); setTimeout(() => { if (!c.live) return; title.textContent = 'Earth stays hidden.'; c.front.append(el('div', { className: 'found', style: `top:${wide ? 'calc(clamp(16px,3.6vh,40px) + clamp(38px,7.2vw,104px))' : '104px'};bottom:auto;max-width:min(430px,86vw)` }, el('span', {}, 'Four years of staring at a star like the Sun, and the shaded worlds make no sound. Kepler never found a true twin of Earth.'))); c.done(); }, 800); }
  },
};
