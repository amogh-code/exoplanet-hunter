import { drawStar, drawPlanet } from '../sky.js'; import { el, paper } from '../app.js';
export default {
  id: 'peel', name: 'Pull out the needles', title: 'Pull out the tallest needle',
  async mount(c) {
    const d = await fetch('data/peel.json').then(r => r.json()); if (!c.live) return; const wide = innerWidth > 760, N = d.planets.length;
    c.root.append(el('h1', { className: 'wide' }, 'Pull out the tallest needle.')); const pg = paper(c.root, 'inset:0;width:100%;height:100%');
    let k = 0, held = false, lift = 0, v = 0, y0 = 0, scale = d.planets[0].mes, sv = 0, shown = d.rows[0].slice(), out = [], over = false, t0 = 0, wob = 0, sink = 1;
    const L = Math.log(d.pmax / d.pmin), X = P => 24 + Math.log(P / d.pmin) / L * (innerWidth - 48), base = () => innerHeight - (wide ? 96 : 118), H = () => innerHeight * 0.36;
    const starAt = () => ({ x: wide ? -40 : -30, y: innerHeight * (wide ? 0.36 : 0.33), R: innerHeight * 0.15 }), orbit = au => starAt().x + starAt().R + 34 + Math.sqrt(au) * (innerWidth - starAt().R - (wide ? 90 : 40)) / Math.sqrt(1.12);
    const top = () => { const p = d.planets[k]; return { x: X(p.P), y: base() - p.bars[k] / scale * H() }; };
    c.on(pg.e, 'pointerdown', e => { if (over) return; const p = top(); if (Math.abs(e.clientX - p.x) < 44 && e.clientY > p.y - 60) { held = true; y0 = e.clientY; pg.e.setPointerCapture(e.pointerId); } else wob = 1; });
    c.on(pg.e, 'pointermove', e => { pg.e.style.cursor = held ? 'grabbing' : !over && Math.abs(e.clientX - top().x) < 44 && e.clientY > top().y - 60 ? 'grab' : 'default'; if (held) { lift = Math.max(0, y0 - e.clientY); if (lift > (wide ? 120 : 90)) pull(); } });
    c.on(window, 'pointerup', () => { held = false; }); c.on(window, 'keydown', e => { if ((e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') && !over && e.target.tagName !== 'BUTTON') { e.preventDefault(); pull(); } });
    function pull() { const p = d.planets[k], q = top(); out.push({ p, x: q.x, y: q.y - lift, tx: orbit(p.au), t: 0 }); held = false; lift = 0; k++; navigator.vibrate?.(15); if (k >= N) finish(); }
    c.loop((time, dt) => {
      t0 ||= time; if (!held) { v += (-lift * 260 - v * 16) * dt; lift += v * dt; } else v = 0; wob *= Math.exp(-dt * 6);
      const goal = k < N ? d.planets[k].bars[k] : 9; sv += ((goal - scale) * 60 - sv * 11) * dt; scale = Math.max(goal * 0.9, scale + sv * dt); const row = d.rows[Math.min(k, d.rows.length - 1)]; for (let i = 0; i < shown.length; i++) shown[i] += (row[i] - shown[i]) * Math.min(1, dt * 9);
      if (!over) c.say(k === 0 ? (time - t0 > 1 ? 'Each needle is an orbit that keeps repeating' : '') : k === N - 1 ? 'One more. Barely above the noise' : ''); draw(time);
    });
    function draw(time) {
      const g = pg.fit(), w = pg.w, B = base(), S = starAt(); g.strokeStyle = g.fillStyle = '#12161a'; g.lineWidth = 1.2;
      // orbits already found
      for (const o of out) { o.t = Math.min(1, o.t + 0.022); const e = 1 - (1 - o.t) ** 3, r = o.tx - S.x; g.globalAlpha = e * 0.5; g.lineWidth = 1; g.beginPath(); g.arc(S.x, S.y, r, -0.62, 0.62); g.stroke(); g.globalAlpha = 1; if (!over) { const x = o.x + (o.tx - o.x) * e, y = o.y + (S.y - o.y) * e - Math.sin(e * Math.PI) * 60; g.beginPath(); g.arc(x, y, Math.max(3, o.p.rp * (wide ? 2.3 : 1.5)), 0, 7); g.fill(); } }
      if (!over) { g.beginPath(); g.arc(S.x, S.y, S.R, 0, 7); g.fill(); }
      // the skyline
      if (over) sink += (0.06 - sink) * 0.05; const h = H() * sink, n = shown.length; g.beginPath(); g.moveTo(24, B); for (let i = 0; i < n; i++) { const x = 24 + (i + 0.5) / n * (w - 48); g.lineTo(x, B - Math.min(1.6, shown[i] / scale) * h); } g.lineTo(w - 24, B); g.closePath(); g.fill();
      if (k < N) { const p = d.planets[k], q = top(), sh = Math.sin(time * 40) * wob * 6, y = q.y - lift; g.clearRect(q.x - 3, B - h * 1.7, 6, 0); g.lineWidth = 4; g.beginPath(); g.moveTo(q.x + sh, B); g.lineTo(q.x + sh, y); g.stroke(); const bob = held ? 0 : Math.sin(time * 3) * 3; g.beginPath(); g.arc(q.x + sh, y - 12 + bob, 12, 0, 7); g.fillStyle = '#e7e6dc'; g.fill(); g.lineWidth = 3; g.stroke(); g.fillStyle = '#12161a'; g.font = '14px B612'; g.textAlign = q.x > w - 130 ? 'right' : 'center'; g.fillText(`${p.P < 20 ? p.P.toFixed(1) : Math.round(p.P)} days`, q.x, y - 34 + bob); }
      g.font = '13px B612'; for (const [P, s] of [[1, '1 day'], [10, '10'], [100, '100'], [365, 'a year']]) { g.textAlign = 'center'; g.fillText(s, X(P), B + 20); g.fillRect(X(P) - 0.5, B, 1, 6); }
      if (over) system(time);
    }
    let on = 0; function system(time) {
      const g = c.sky.g, S = starAt(); g.clearRect(0, 0, innerWidth, innerHeight); on = Math.min(1, on + 0.012); if (on < 0.2) return; g.globalAlpha = Math.min(1, (on - 0.2) * 2); drawStar(g, S.x, S.y, S.R, 6080);
      for (const o of out) { const r = o.tx - S.x, a = 0.6 * Math.sin(time * 1.1 * (12 / o.p.P) ** 0.6 + o.p.P), x = S.x + r * Math.cos(a), y = S.y + r * Math.sin(a), R = Math.max(3, o.p.rp * (wide ? 2.3 : 1.5)); g.beginPath(); g.arc(x, y, R, 0, 7); const q = g.createRadialGradient(x - R * 0.7, y, 0, x, y, R * 1.5); q.addColorStop(0, '#fff3dc'); q.addColorStop(1, '#4d4a50'); g.fillStyle = q; g.fill(); } g.globalAlpha = 1;
    }
    function finish() { over = true; c.say(''); const S = starAt(); c.positive(true, 0, S.y); setTimeout(() => { if (c.live) { c.front.append(el('div', { className: 'found', style: `bottom:${wide ? 132 : 150}px` }, el('b', {}, 'Eight planets'), el('span', {}, 'Kepler-90, a match for our own family. Nobody saw the eighth until 2017.'))); c.done(); } }, 1200); }
  },
};
