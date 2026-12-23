import { drawStar } from '../sky.js'; import { el, calm } from '../app.js';
// Real planets and real impostors from NASA's own list, folded the same way. One in three lies.
const ASK = { odd: 'Is every dip as deep as the last?', second: 'Is there a small second dip?', vee: 'A planet leaves a flat floor', moves: 'Watch the star. Does it jump when it dims?' };
const TELL = { odd: 'Two stars, taking turns', second: 'A small star that still glows', vee: 'Two stars, only grazing', moves: 'The star next door did it' };
export default {
  id: 'liar', name: 'Catch the liar', title: 'One of these is lying',
  async mount(c) {
    const rounds = await fetch('data/liar.json').then(r => r.json()); if (!c.live) return; const wide = innerWidth > 760, ink = '#12161a', pale = '#e7e6dc'; let k = 0, open = false, t0 = 0, born = 0;
    c.root.append(el('h1', { className: 'wide' }, 'One of these is lying.')); const dots = el('div', { className: 'rounds' }, ...rounds.map(() => el('i'))); c.root.append(dots);
    const cards = [0, 1, 2].map(i => { const cv = el('canvas'), b = el('button', { className: 'lens', onclick: () => tap(i) }, cv, el('span')); b.style.setProperty('--i', i); b.setAttribute('aria-label', `Suspect ${i + 1}`); c.root.append(b); return { b, cv, g: cv.getContext('2d'), tag: b.lastChild, shake: 0, lit: 0 }; });
    function deal() { open = false; born = 0; dots.querySelectorAll('i').forEach((d, i) => { d.className = i < k ? 'on' : i === k ? 'now' : ''; }); cards.forEach((q, i) => { q.tag.textContent = ''; q.lit = 0; q.shake = 0; q.b.classList.remove('out'); q.d = shape(rounds[k].items[i], rounds[k].test); if (!calm) q.b.animate([{ transform: `translateY(${60 + i * 20}vh) rotate(${(i - 1) * 9}deg)` }, { transform: 'none' }], { duration: 700, delay: i * 90, fill: 'backwards', easing: 'cubic-bezier(.2,1.25,.4,1)' }); }); c.say(ASK[rounds[k].test]); }
    function shape(s, test) {
      const fix = a => { let last = 0; return a.map(v => last = v ?? last); };
      if (test === 'second') { const w = fix(s.whole), m = Math.max(...w); return { s, y: w.map(v => v / m), loop: 1 }; }
      if (test === 'odd') { const a = fix(s.pair[0]), b = fix(s.pair[1]), m = Math.max(...a, ...b), gap = Array(26).fill(0); return { s, y: [...a, ...gap, ...b, ...gap].map(v => v / m), loop: 1 }; }
      const a = fix(s.pair[0]), b = fix(s.pair[1]), v = a.map((x, i) => (x + b[i]) / 2), m = Math.max(...v.slice(24, 48)) * 0.99; const o = { s, y: v.map(x => x / m) }; if (test === 'moves') { const sm = q => { const z = fix(q); return z.map((_, i) => { let a = 0, n = 0; for (let j = -2; j < 3; j++) if (z[i + j] !== undefined) { a += z[i + j]; n++; } return a / n; }); }; o.x = sm(s.cx); o.yy = sm(s.cy); } return o;
    }
    function tap(i) {
      const r = rounds[k]; if (open) return next(); if (cards[i].b.classList.contains('out')) return;
      if (i !== r.liar) { cards[i].shake = 1; cards[i].tag.textContent = `${r.items[i].name} is real`; cards[i].b.classList.add('out'); navigator.vibrate?.([20, 40, 20]); return; }
      open = true; t0 = performance.now() / 1000; navigator.vibrate?.(30); cards.forEach((q, j) => { q.b.classList.toggle('out', j !== i); if (j !== i) q.tag.textContent = `${r.items[j].name}, a real planet`; else q.tag.textContent = r.items[j].name.replace(/^K0*(\d+)\..*/, 'KOI-$1'); }); c.say(TELL[r.test]); cards[i].lit = 0.01; k === rounds.length - 1 ? setTimeout(() => c.live && finish(), 3600) : setTimeout(() => c.live && open && next(), 4200);
    }
    function next() { if (k < rounds.length - 1) { k++; deal(); } }
    function finish() {
      const q = cards[rounds[k].liar].b.getBoundingClientRect(); c.say(''); c.positive(true, q.x + q.width / 2, q.y + q.height / 2); cards.forEach(q => { q.gone = 1; });
      setTimeout(() => { if (!c.live) return; c.root.querySelectorAll('.lens,.rounds,h1').forEach(e => e.remove()); c.front.append(el('div', { className: 'found', style: `top:${wide ? 'clamp(16px,3.6vh,40px)' : '58px'};bottom:auto;max-width:min(640px,88vw)` }, el('b', {}, 'Half of them lie'), el('span', {}, '4,839 of Kepler’s 9,564 signals turned out to be impostors. Real hunters spend most of their time saying no.'))); swarm(); c.done(); }, 900);
    }
    function swarm() { // one dot for each signal ever listed
      const n = 9564, a = 4839, order = Uint16Array.from({ length: n }, (_, i) => i); for (let i = n - 1, r = 11; i > 0; i--) { r = r * 48271 % 2147483647; const j = r % (i + 1); [order[i], order[j]] = [order[j], order[i]]; } let s = 0; c.loop((_, dt) => { if (s >= 1) return; s = Math.min(1, s + dt / 1.8); const g = c.sky.g, W = innerWidth - (wide ? 112 : 36), y0 = innerHeight * (wide ? 0.38 : 0.44), H = innerHeight * (wide ? 0.88 : 0.86) - y0, q = Math.sqrt(W * H / n), cols = Math.floor(W / q), x0 = wide ? 56 : 18; g.clearRect(0, 0, innerWidth, innerHeight); for (let i = 0; i < n * s; i++) { const o = i, x = x0 + (o % cols + 0.5) * q, y = y0 + (Math.floor(o / cols) + 0.5) * q; g.beginPath(); g.arc(x, y, q * 0.33, 0, 7); if (order[i] < a) { g.strokeStyle = 'rgba(236,234,223,.42)'; g.lineWidth = 1; g.stroke(); } else { g.fillStyle = '#ffe2b0'; g.fill(); } } }); }
    c.loop((time, dt) => {
      born += dt; for (const q of cards) {
        if (q.gone || !q.b.isConnected) continue; const d = Math.min(2, devicePixelRatio || 1), S = q.cv.clientWidth; if (q.cv.width !== Math.round(S * d)) q.cv.width = q.cv.height = Math.round(S * d); const g = q.g, R = S / 2 - 3; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, S, S); q.shake *= Math.exp(-dt * 5); q.cv.style.translate = q.shake > 0.01 ? Math.sin(time * 50) * q.shake * 14 + 'px 0' : 'none';
        g.save(); g.beginPath(); g.arc(S / 2, S / 2, R, 0, 7); g.clip(); lens(g, q, S, time); if (q.lit) { q.lit = Math.min(1, q.lit + dt * 1.6); reveal(g, q, S, time); } g.restore(); g.lineWidth = 3; g.strokeStyle = ink; g.beginPath(); g.arc(S / 2, S / 2, R, 0, 7); g.stroke();
      }
    });
    function lens(g, q, S, time) {
      const { y, x, yy, loop } = q.d, n = y.length, t = calm ? 0.2 : time * 0.16; g.fillStyle = ink; g.strokeStyle = ink; g.lineJoin = 'round';
      if (x) { // a star in the telescope, and where its light sits
        const i = (time * 0.22 % 1) * n, j = Math.floor(i), v = Math.max(0, y[j]), r = S * 0.105, m = S * 0.085; g.save(); g.translate(S / 2, S * 0.36); g.lineWidth = 1; g.globalAlpha = 0.6; for (const e of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { g.beginPath(); g.moveTo(e[0] * S * 0.13, e[1] * S * 0.13); g.lineTo(e[0] * S * 0.23, e[1] * S * 0.23); g.stroke(); } g.globalAlpha = 1; const X = x[j] * m * 0.5, Y = -yy[j] * m * 0.5, h = g.createRadialGradient(X, Y, 0, X, Y, r * 1.5); h.addColorStop(0, `rgba(18,22,26,${1 - v * 0.25})`); h.addColorStop(0.55, `rgba(18,22,26,${0.95 - v * 0.35})`); h.addColorStop(1, 'rgba(18,22,26,0)'); g.fillStyle = h; g.fillRect(X - r * 2, Y - r * 2, r * 4, r * 4); g.restore();
        g.lineWidth = S * 0.012; g.beginPath(); for (let a = 0; a < n; a++) g.lineTo(S * 0.12 + a / n * S * 0.76, S * 0.62 + y[a] * S * 0.17); g.stroke(); g.beginPath(); g.arc(S * 0.12 + i / n * S * 0.76, S * 0.62 + y[j] * S * 0.17, S * 0.024, 0, 7); g.fill(); return;
      }
      const top = S * 0.36, H = S * 0.34; g.beginPath(); g.moveTo(-9, -9); if (loop) { const V = q.d.y.length === 260 ? 300 : 210, off = t * n % n; for (let a = 0; a <= V; a++) g.lineTo(a / V * S, top + y[Math.floor(a + off) % n] * H); } else for (let a = 0; a < n; a++) g.lineTo(a / (n - 1) * S, top + y[a] * H); g.lineTo(S + 9, -9); g.closePath(); g.fill();
    }
    function reveal(g, q, S, time) {
      const e = 1 - (1 - q.lit) ** 3, test = rounds[k].test; g.save(); g.beginPath(); g.arc(S / 2, S / 2, S * 0.72 * e, 0, 7); g.clip(); g.fillStyle = '#0d0e14'; g.fillRect(0, 0, S, S); const a = time * 1.7, T = q.d.s.teff || 5800;
      const set = { odd: [[0.2, T, 0.13], [0.17, T * 0.86, 0.15]], second: [[0.21, T, 0.05], [0.1, T * 0.72, 0.28]], vee: [[0.2, T, 0.08], [0.15, T * 0.8, 0.26]], moves: [[0.19, T, 0], [0, 0, 0]] }[test], tilt = test === 'vee' ? 0.62 : 0.1; let L = [];
      if (test === 'moves') { drawStar(g, S * 0.42, S * 0.42, S * 0.19, T, 0.7); const b = [[0.075, 4300, 0.04], [0.055, 3600, 0.1]]; L = b.map(([r, t2, o], i) => ({ x: S * 0.74 + (i ? 1 : -1) * Math.cos(a * 1.4) * o * S, y: S * 0.68, z: (i ? 1 : -1) * Math.sin(a * 1.4), r: r * S, t: t2 })); }
      else L = set.map(([r, t2, o], i) => ({ x: S / 2 + (i ? 1 : -1) * Math.cos(a) * o * S * 1.1, y: S / 2 + (i ? 1 : -1) * Math.sin(a) * o * S * tilt * 1.5, z: (i ? 1 : -1) * Math.sin(a), r: r * S, t: t2 }));
      L.sort((p, r) => p.z - r.z).forEach(o => drawStar(g, o.x, o.y, o.r, o.t, 0.5)); g.restore();
    }
    deal(); c.on(window, 'keydown', e => { if ('123'.includes(e.key)) tap(+e.key - 1); });
  },
};
