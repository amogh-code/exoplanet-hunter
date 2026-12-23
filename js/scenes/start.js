import { drawStar, drawPlanet, starColour } from '../sky.js'; import { el, paper, calm } from '../app.js';
// The whole trick of planet hunting, felt with one finger, then a map of what is ahead.
const STEPS = [
  ['dial', 'Turn the dial', '<path d="M4 40a28 28 0 0 1 48 0M28 26v-9M12 32l-5-6M44 32l5-6M19 27l-3-8M37 27l3-8"/><path d="M28 38v8" stroke-width="4"/>'],
  ['size', 'Match the shadow', '<circle cx="28" cy="28" r="20"/><circle cx="35" cy="23" r="5" fill="currentColor"/>'],
  ['spots', 'Rub out spots', '<path d="M4 22c8-14 12 12 20 4s12-14 18-2 8 4 10 0"/><path d="M20 6v44M36 6v44" stroke-width="1.2"/>'],
  ['peel', 'Pull the needles', '<path d="M4 46l5-4 4 3 5-5 4 5 6-3 4 4 5-5 5 4 6-3M20 42V14M40 42V26"/><circle cx="20" cy="11" r="3.4"/><circle cx="40" cy="23" r="3.4"/>'],
  ['liar', 'Catch the liar', '<circle cx="19" cy="28" r="12" fill="currentColor"/><circle cx="41" cy="28" r="9"/>'],
  ['hide', 'Hide a planet', '<circle cx="28" cy="28" r="20" stroke-dasharray="3 5"/><circle cx="28" cy="28" r="4" fill="currentColor"/>'],
  ['open', 'Search the sky', '<g fill="currentColor"><circle cx="12" cy="14" r="2.4"/><circle cx="26" cy="9" r="1.3"/><circle cx="42" cy="16" r="3.4"/><circle cx="18" cy="30" r="1.6"/><circle cx="33" cy="28" r="2"/><circle cx="47" cy="37" r="1.4"/><circle cx="11" cy="44" r="3"/><circle cx="30" cy="46" r="1.6"/></g>'],
  ['proof', 'Check my work', '<circle cx="15" cy="28" r="7" fill="currentColor"/><circle cx="34" cy="28" r="7"/><path d="M43 30l4 5 6-14"/>'],
];
export default {
  id: 'start', name: 'Start here', title: 'Exoplanet hunter: find real planets in real starlight',
  async mount(c) {
    const wide = innerWidth > 760, pg = paper(c.root, 'inset:0;width:100%;height:100%;cursor:grab'), head = el('h1', {}, 'Drag the planet across the star.'); c.root.append(head);
    const geo = () => wide ? { x: innerWidth * 0.66, y: innerHeight * 0.36, R: Math.min(innerHeight * 0.25, innerWidth * 0.18) } : { x: innerWidth * 0.5, y: innerHeight * 0.44, R: Math.min(innerWidth * 0.3, innerHeight * 0.17) };
    const K = 0.17, p = { x: -1.75, y: 0.15, vx: 0, vy: 0 }; let aim = null, held = false, won = false, passes = 0, dark = 0, touched = 0, ox = 0, oy = 0, on = 0, calmT = 0;
    const N = 420, tape = new Float32Array(N); let carry = 0;
    const at = e => { const g = geo(); return { x: (e.clientX - g.x) / g.R, y: (e.clientY - g.y) / g.R }; };
    c.on(pg.e, 'pointerdown', e => { const a = at(e); held = true; touched ||= 1; pg.e.setPointerCapture(e.pointerId); pg.e.style.cursor = 'grabbing'; const near = Math.hypot(a.x - p.x, a.y - p.y) < 0.6; ox = near ? p.x - a.x : 0; oy = near ? p.y - a.y : 0; aim = { x: a.x + ox, y: a.y + oy }; });
    c.on(pg.e, 'pointermove', e => { if (held) { const a = at(e); aim = { x: a.x + ox, y: a.y + oy }; } }); c.on(window, 'pointerup', () => { held = false; aim = null; pg.e.style.cursor = 'grab'; });
    c.on(window, 'keydown', e => { const d = { ArrowRight: 3.6, ArrowLeft: -3.6 }[e.key]; if (d) { p.vx += d; touched = 1; } });
    // light lost behind a dark disc, with the star dimmer at its edge
    function lost() { const d = Math.hypot(p.x, p.y); if (d >= 1 + K) return 0; let s = 0; for (let i = 0; i < 40; i++) { const r = K * Math.sqrt((i + 0.5) / 40), a = i * 2.39996, q = (p.x + r * Math.cos(a)) ** 2 + (p.y + r * Math.sin(a)) ** 2; if (q < 1) s += 0.45 + 0.55 * Math.sqrt(1 - q); } return s / 40 * 1.22; }
    c.loop((time, dt) => {
      const g0 = geo(), edge = (innerWidth - g0.x) / g0.R - 0.3, left = -g0.x / g0.R + 0.3;
      if (aim) { p.vx += ((aim.x - p.x) * 190 - p.vx * 22) * dt; p.vy += ((aim.y - p.y) * 190 - p.vy * 22) * dt; }
      else if (won) { p.vx += (0.75 - p.vx) * dt * 2; p.vy += (-p.y * 3 - p.vy * 3) * dt; if (p.x > edge + 0.6) { p.x = Math.max(left, -2.2); } }
      else { p.vx *= Math.exp(-dt * 0.9); p.vy *= Math.exp(-dt * 2); if (!touched) { const s = Math.sin(time * 2.2) * 0.05; p.x = -1.75 + s; } }
      p.x += p.vx * dt; p.y += p.vy * dt; if (p.x > edge && !won) { p.x = edge; p.vx *= -0.6; } if (p.x < left) { p.x = left; p.vx *= -0.6; } if (p.y > 1.7) { p.y = 1.7; p.vy *= -0.6; } if (p.y < -1.5) { p.y = -1.5; p.vy *= -0.6; }
      const L = lost(); carry += dt * 110; while (carry >= 1) { carry--; tape.copyWithin(0, 1); tape[N - 1] = L + (Math.sin(time * 91) + Math.sin(time * 57.3)) * 0.012; }
      if (L > 0.5) { dark = 1; } if (dark && L === 0) { dark = 0; passes++; }
      if (!won) { c.say(!touched ? '' : L > 0.3 ? 'Look down. The star got darker' : passes ? 'Again' : ''); if (passes >= 2 && !L) win(); }
      draw(L); if (won) glow(time, dt);
    });
    function draw() {
      const g = pg.fit(), q = geo(), x = q.x + p.x * q.R, y = q.y + p.y * q.R, r = K * q.R; g.fillStyle = g.strokeStyle = '#12161a';
      if (!won) { g.beginPath(); g.arc(q.x, q.y, q.R, 0, 7); g.fill(); g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#e7e6dc'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#12161a'; g.stroke(); g.restore(); }
      const top = wide ? innerHeight * 0.7 : innerHeight * 0.66, H = innerHeight * (wide ? 0.16 : 0.13), W = pg.w, w = Math.min(W, q.x + q.R * 1.2); if (won) return;
      g.lineWidth = 3; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < N; i++) g.lineTo(i / (N - 1) * w, top + tape[i] * H); g.stroke(); g.beginPath(); g.arc(w, top + tape[N - 1] * H, 7, 0, 7); g.fill();
      g.font = '13px B612'; g.textAlign = 'left'; g.fillText('starlight', wide ? 58 : 18, top - 14);
    }
    function glow(time, dt) {
      on = Math.min(1, on + dt / 1.2); const g = c.sky.g, q = geo(); g.clearRect(0, 0, innerWidth, innerHeight); g.globalAlpha = Math.max(0, on * 1.5 - 0.5); drawStar(g, q.x, q.y, q.R, 5300); const x = q.x + p.x * q.R, y = q.y + p.y * q.R; if (Math.hypot(p.x, p.y) > 1 + K) { g.fillStyle = '#33353f'; g.beginPath(); g.arc(x, y, K * q.R, 0, 7); g.fill(); } else drawPlanet(g, x, y, K * q.R, 5300, true); g.globalAlpha = 1;
    }
    function win() {
      won = true; c.say(''); const q = geo(); c.positive(true, q.x, q.y); navigator.vibrate?.(30); head.remove();
      setTimeout(() => { if (!c.live) return; c.front.append(guide()); c.done(); }, calm ? 100 : 900);
    }
    const guide = () => el('div', { className: 'guide' },
      el('div', {}, el('b', {}, 'That dip was a planet.'), el('span', {}, 'A telescope called Kepler stared at 207,617 stars for four years, waiting for dips like it. Its light is all here. Your hands first, then the engine.')),
      (() => { const row = el('div', { className: 'steps' }); STEPS.forEach(([id, name, svg], i) => { const b = el('button', { onclick: () => c.go(id) }); b.dataset.touch = ''; b.innerHTML = `<svg viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${svg}</svg><span>${name}</span>`; b.animate([{ transform: 'translateY(50px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: calm ? 1 : 620, delay: calm ? 0 : i * 60, fill: 'backwards', easing: 'cubic-bezier(.2,1.4,.4,1)' }); row.append(b); }); return row; })());
    if (location.hash === '#start/map') { won = true; passes = 2; win(); }
    const demo = el('button', { className: 'btn', style: `position:absolute;right:var(--pad);bottom:${wide ? 24 : 84}px;z-index:4`, onclick: () => c.go('open/11442793') }, 'Let the engine do it'); demo.dataset.touch = ''; c.root.append(demo); c.demo = demo;
  },
};
