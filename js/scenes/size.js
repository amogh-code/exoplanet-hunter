import { drawStar, starColour } from '../sky.js'; import { el, paper, engine, calm } from '../app.js'; import { limbOf } from '../engine.js';
const TEFF = 5669, PER = 100.24;                                // Kepler-93's star is 100.24 Earths across
const WORLDS = [['Moon', 0.273], ['Mars', 0.532], ['Earth', 1], ['Neptune', 3.88], ['Jupiter', 11.2]];
const LO = Math.log(0.25), HI = Math.log(12);
export default {
  id: 'size', name: 'Match the shadow', title: 'Slide the planet across',
  async mount(c) {
    c.positive(true, innerWidth / 2, innerHeight / 2); const [E, data] = await Promise.all([engine, fetch('data/size.json').then(r => r.json())]); if (!c.live) return;
    c.root.append(el('h1', { className: 'wide' }, 'Slide the planet across. Match its shadow.'));
    const wide = innerWidth > 760, chart = paper(c.root, wide ? 'right:var(--pad);top:24vh;width:44vw;height:38vh' : 'left:18px;right:18px;top:50vh;width:calc(100vw - 36px);height:21vh');
    const slide = paper(c.root, wide ? 'right:var(--pad);bottom:86px;width:44vw;height:22vh;cursor:ew-resize' : 'left:18px;bottom:96px;width:calc(100vw - 36px);height:17vh;cursor:ew-resize');
    const hit = el('canvas', { style: wide ? 'left:0;top:20vh;width:50vw;height:70vh;cursor:grab' : 'left:0;top:14vh;width:100vw;height:35vh;cursor:grab' }); c.root.append(hit);
    const geo = () => wide ? { x: innerWidth * 0.26, y: innerHeight * 0.57, R: Math.min(innerWidth * 0.19, innerHeight * 0.29) } : { x: innerWidth / 2, y: innerHeight * 0.33, R: Math.min(innerWidth * 0.3, innerHeight * 0.145) };
    let size = Math.log(4.2), aim = { x: -1.25, y: -0.7 }, p = { x: -1.25, y: -0.7, vx: 0, vy: 0 }, held = false, sizing = false, won = false, hold = 0, seen = new Float32Array(240).fill(NaN), touched = 0, close = 9, model = null, key = '';
    const ar = data.P / Math.PI / data.T14 * Math.sqrt((1 + data.k) ** 2 - data.b ** 2), limb = limbOf(TEFF), half = 0.2, dts = Float64Array.from({ length: 240 }, (_, i) => (i + 0.5) / 240 * 2 * half - half), speed = ar * 2 * Math.PI / data.P; // star radii per day
    const curve = () => { const k = Math.exp(size) / PER, b = Math.min(1 + k, Math.abs(p.y)), q = k.toFixed(5) + b.toFixed(3); if (q !== key) { key = q; model = E.curve(dts, data.P, { k, b, ar, limb, texp: 0.0204 }); const m = E.curve(data.dt, data.P, { k, b, ar, limb, texp: 0.0204 }); let s = 0, w = 0, o = 0; data.dt.forEach((_, i) => { o += data.w[i] * (data.y[i] - m[i]); w += data.w[i]; }); o /= w; data.dt.forEach((_, i) => { s += data.w[i] * (data.y[i] - m[i] - o) ** 2; }); close = Math.sqrt(s / w) * 1e6; } return model; };
    const move = e => { const g = geo(); aim.x = Math.max(-1.6, Math.min(1.6, (e.clientX - g.x) / g.R)); aim.y = Math.max(-1.15, Math.min(1.15, (e.clientY - g.y) / g.R)); touched++; };
    c.on(hit, 'pointerdown', e => { held = true; hit.setPointerCapture(e.pointerId); hit.style.cursor = 'grabbing'; move(e); }); c.on(hit, 'pointermove', e => held && move(e)); c.on(window, 'pointerup', () => { held = sizing = false; hit.style.cursor = 'grab'; });
    const pick = e => { const b = slide.e.getBoundingClientRect(); size = Math.max(LO, Math.min(HI, LO + (e.clientX - b.left - 16) / (b.width - 32) * (HI - LO))); touched++; };
    c.on(slide.e, 'pointerdown', e => { sizing = true; slide.e.setPointerCapture(e.pointerId); pick(e); }); c.on(slide.e, 'pointermove', e => sizing && pick(e));
    c.on(window, 'wheel', e => { size = Math.max(LO, Math.min(HI, size - e.deltaY * 0.001)); }, { passive: true });
    c.on(window, 'keydown', e => { const d = { ArrowRight: [0.05, 0], ArrowLeft: [-0.05, 0], ArrowUp: [0, -0.04], ArrowDown: [0, 0.04] }[e.key]; if (d) { aim.x += d[0]; aim.y += d[1]; touched++; } if (e.key === '+' || e.key === '=') size += 0.04; if (e.key === '-') size -= 0.04; if ('+-='.includes(e.key)) touched++; });
    let auto = -1.45;
    c.loop((time, dt) => {
      if (!touched && !won) { auto += dt * 0.55; if (auto > 1.5) auto = -1.5; aim.x = auto; } if (won && !held) { auto += dt * 0.4; if (auto > 1.5) auto = -1.5; aim.x = auto; aim.y = -data.b; }
      const heavy = 1 + Math.exp(size) * 0.12, K = 190 / heavy, D = 15 / Math.sqrt(heavy); for (let i = 0; i < 4; i++) { const h = dt / 4; p.vx += ((aim.x - p.x) * K - p.vx * D) * h; p.x += p.vx * h; p.vy += ((aim.y - p.y) * K - p.vy * D) * h; p.y += p.vy * h; }
      const m = curve(), at = (p.x / speed + half) / (2 * half) * 240 | 0; for (let i = Math.max(0, at - 5); i < Math.min(240, at + 5); i++) seen[i] = 1;
      if (!won && touched > 3) { if (close < 7.2) { hold += dt; if (hold > 0.5) win(); } else hold = 0; }
      const word = won ? '' : touched < 2 ? 'Drag the planet' : p.y && Math.exp(size) / PER > data.k * 1.12 ? 'Too dark. Shrink it' : Math.exp(size) / PER < data.k * 0.9 ? 'Too faint. Grow it' : close > 7.2 ? 'Right size. Now find its path, higher or lower' : 'Hold it'; if (!won) c.say(word);
      star(); plot(m); sizes();
    });
    function star() {
      const g = c.sky.g, q = geo(); g.clearRect(0, 0, innerWidth, innerHeight); drawStar(g, q.x, q.y, q.R, TEFF); const r = Math.exp(size) / PER * q.R, x = q.x + p.x * q.R, y = q.y + p.y * q.R, on = Math.hypot(p.x, p.y) < 1;
      g.strokeStyle = on ? 'rgba(7,8,12,.35)' : 'rgba(236,234,223,.3)'; g.setLineDash([2, 6]); g.beginPath(); g.moveTo(q.x - q.R * 1.5, y); g.lineTo(q.x + q.R * 1.5, y); g.stroke(); g.setLineDash([]);
      g.fillStyle = on ? '#07080c' : '#2a2c36'; g.beginPath(); g.arc(x, y, Math.max(1.6, r), 0, 7); g.fill(); g.lineWidth = 1.5; g.strokeStyle = on ? 'rgba(7,8,12,.9)' : 'rgba(236,234,223,.85)'; g.beginPath(); g.arc(x, y, Math.max(15, r + 7), 0, 7); g.stroke();
    }
    function plot(m) {
      const g = chart.fit(), { w, h } = chart, X = d => (d + half) / (2 * half) * w, lo = 1 - 0.00052, Y = v => 14 + (1.00006 - v) / (1.00006 - lo) * (h - 20), base = 1; g.fillStyle = '#12161a';
      data.dt.forEach((d, i) => { if (Math.abs(d) < half) { g.beginPath(); g.arc(X(d), Y(data.y[i]), wide ? 3.2 : 2.4, 0, 7); g.fill(); } });
      g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); let up = true; for (let i = 0; i < 240; i++) { if (seen[i] !== seen[i]) { up = true; continue; } const x = X(dts[i]), y = Math.min(h - 3, Y(m[i])); up ? g.moveTo(x, y) : g.lineTo(x, y); up = false; } g.stroke();
      const i = Math.max(0, Math.min(239, (p.x / speed + half) / (2 * half) * 240 | 0)); g.beginPath(); g.arc(X(dts[i]), Math.min(h - 6, Y(m[i])), 7, 0, 7); g.fillStyle = '#e7e6dc'; g.fill(); g.stroke();
      g.fillStyle = '#12161a'; g.font = '13px B612'; g.textAlign = 'left'; g.fillText('real starlight', 0, 10); g.textAlign = 'right'; const dark = 1 - Math.min(...m); g.fillText(`${(dark * 100).toFixed(3)}% darker`, w, 10);
    }
    function sizes() {
      const g = slide.fit(), { w, h } = slide, x = s => 16 + (Math.log(s) - LO) / (HI - LO) * (w - 32), y = h - 42, unit = Math.max(0.1, Math.min((h - 48) / 23, w / 95)); g.strokeStyle = g.fillStyle = '#12161a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(16, y + 8); g.lineTo(w - 16, y + 8); g.stroke(); g.font = '13px B612'; g.textAlign = 'center';
      for (const [n, s] of WORLDS) { const X = Math.min(w - 11.2 * unit, x(s)); g.lineWidth = 1.2; g.beginPath(); g.arc(X, y - s * unit - 2, s * unit, 0, 7); g.stroke(); g.fillText(n, X, h - 10); }
      const s = Math.exp(size), X = x(s); g.beginPath(); g.arc(X, y - s * unit - 2, Math.max(1.5, s * unit), 0, 7); g.fill(); g.beginPath(); g.arc(X, y + 8, 11, 0, 7); g.fillStyle = '#e7e6dc'; g.fill(); g.lineWidth = 2; g.stroke();
    }
    function win() {
      won = true; seen.fill(1); size = Math.log(data.k * PER); aim.y = -data.b; c.say(''); navigator.vibrate?.(30);
      const b = el('div', { className: 'found', style: wide ? 'left:auto;right:var(--pad);bottom:88px;width:44vw;max-width:none' : 'bottom:100px' }, el('b', {}, `${(data.k * PER).toFixed(2)} Earths wide`), el('span', {}, 'You measured a world 313 light years away with its shadow.')); slide.e.remove(); c.front.append(b); c.done();
    }
  },
};
