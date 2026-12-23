import { ask } from '../lab.js'; import { River } from '../river.js'; import { drawStar, drawPlanet } from '../sky.js'; import { el, paper, engine } from '../app.js';
const TRUE = 4.726744, LO = 3.6, HI = 6.2, GAP = 13;                 // days, and pixels per hundredth of a day
export default {
  id: 'dial', name: 'Turn the dial', title: 'Turn the dial. Find a planet.',
  async mount(c) {
    const wide = innerWidth > 700, rc = el('canvas', { style: `inset:0;width:100%;height:100%` }), river = new River(rc); c.root.append(rc);
    c.root.append(el('h1', {}, el('span', {}, 'Turn the dial. Find a planet.')));
    const dial = paper(c.root, 'left:0;right:0;bottom:0;width:100%;height:46vh;cursor:grab;outline:none'); dial.e.tabIndex = 0; dial.e.setAttribute('role', 'slider'); dial.e.setAttribute('aria-label', 'Length of one orbit in days'); 
    const auto = el('button', { className: 'btn', style: wide ? 'position:absolute;right:var(--pad);bottom:24px;z-index:4' : 'position:absolute;left:var(--pad);top:172px;z-index:4', onclick: () => c.go('open/11442793') }, 'Let the engine do it'); auto.dataset.touch = ''; c.root.append(auto);
    let P = LO + 0.38, v = 0, held = false, px = 0, found = false, T = 0, ready = false, still = 0, lit = 0, moved = 0;
    const star = { teff: 5669, rad: 0.919 };
    c.on(dial.e, 'pointerdown', e => { if (found) return; held = true; px = e.clientX; v = 0; dial.e.setPointerCapture(e.pointerId); dial.e.style.cursor = 'grabbing'; });
    c.on(dial.e, 'pointermove', e => { if (!held) return; const d = -(e.clientX - px); px = e.clientX; moved += Math.abs(d); push(d / GAP / 100, true); });
    c.on(dial.e, 'pointerup', () => { held = false; dial.e.style.cursor = 'grab'; }); c.on(dial.e, 'pointercancel', () => { held = false; });
    c.on(window, 'wheel', e => { push((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / GAP / 260, false); moved += 5; }, { passive: true });
    c.on(window, 'keydown', e => { const s = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1 }[e.key]; if (s && !found) { P += s * (e.shiftKey ? 0.02 : 0.001); v = 0; moved += 9; } });
    function push(d, direct) { if (found) return; const near = Math.abs(P - TRUE), heavy = near < 0.012 ? 0.4 : 1; if (direct) { P += d * heavy; v = v * 0.6 + d * heavy * 60 * 0.4; } else v += d * heavy * 9; }
    ask('load', { id: '3544595', url: new URL('../../data/stars/3544595.lc', import.meta.url).href }).then(async lc => {
      const { x, sig } = await ask('clean', { id: '3544595', win: 2 }); if (!c.live) return; const y = x.map((a, i) => a / sig[i]); river.set(lc.t, y);
      const E = await engine; T = 1.9 ; const best = locate(river, TRUE); T = best; ready = true;
    });
    // the dip should stand in the middle when the period is right
    function locate(r, P0) { const n = 400, p = r.profile(P0, 0, n); let b = 0, bi = 0; for (let i = 0; i < n; i++) { const s = p[i] + p[(i + 1) % n] + p[(i + 2) % n] + p[(i + n - 1) % n]; if (s > b) { b = s; bi = i; } } let t0 = ((bi + 1) / n - 0.5) * P0; return t0 + Math.round((r.mid - t0) / P0) * P0; }
    c.loop((time, dt) => {
      if (!held && !found) { P += v * dt; v *= Math.exp(-dt * 3.2); }
      if (P < LO) { P += (LO - P) * 0.2; v *= 0.5; } if (P > HI) { P += (HI - P) * 0.2; v *= 0.5; }
      const off = Math.abs(P - TRUE);
      if (ready && !found && off < 0.0045 && (held || Math.abs(v) < 0.02)) { P += (TRUE - P) * Math.min(1, dt * (held ? 5 : 7)); still += off < 0.0012 ? dt : 0; if (still > 0.35) win(); } else if (!found) still = 0;
      if (found) P += (TRUE - P) * 0.2;
      river.draw(P, T, { gain: 0.115 }); drawDial(time); if (found) shine(time, dt);
      if (ready && !found) hint(time, off);
      dial.e.setAttribute('aria-valuenow', P.toFixed(3)); dial.e.setAttribute('aria-valuetext', P.toFixed(3) + ' days');
    });
    let told = '', since = 0;
    function hint(time, off) {
      since ||= time; const m = moved < 30 ? (time - since > 2.5 ? 'Drag the ring' : '') : off < 0.0045 ? 'Hold it' : off < 0.05 ? 'A slanted line. Stand it up straight' : off < 0.14 ? 'Slower. Something is there' : ''; if (m !== told) { told = m; c.say(m); }
    }
    function drawDial() {
      const g = dial.fit(), w = dial.w, h = dial.h, R = Math.max(w * 0.62, 460), cx = w / 2, cy = h * 0.42 + R, ang = GAP / R;
      const veil = g.createLinearGradient(0, h * 0.18, 0, h * 0.42); veil.addColorStop(0, 'rgba(231,230,220,0)'); veil.addColorStop(1, 'rgba(231,230,220,.96)');
      g.fillStyle = '#e7e6dc'; g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fill(); g.lineWidth = 1.5; g.strokeStyle = '#12161a'; g.stroke(); g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, R - 7, 0, 7); g.stroke();
      // average of every column, drawn just above the ring
      if (ready) {
        const n = Math.min(240, Math.round(w / 5)), prof = river.profile(P, T, n); g.beginPath();
        for (let i = 0; i < n; i++) { const x = (i + 0.5) / n * w, arc = cy - Math.sqrt(Math.max(0, R * R - (x - cx) ** 2)); g.lineTo(x, arc - 62 + prof[i] * 8); }
        g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
      }
      const a0 = Math.round(P * 100), span = Math.ceil(Math.min(w * 0.55, R * 0.95) / GAP) + 4; g.fillStyle = '#12161a'; g.textAlign = 'center'; g.font = '13px B612'; g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip();
      for (let k = a0 - span; k <= a0 + span; k++) {
        const a = (k - P * 100) * ang; if (Math.abs(a) > 1.2 || k < LO * 100 - 40 || k > HI * 100 + 40) continue; const big = k % 10 === 0, mid = k % 5 === 0, r1 = R - 7, r2 = r1 - (big ? 26 : mid ? 17 : 10), s = Math.sin(a), q = -Math.cos(a);
        g.lineWidth = big ? 2 : 1; g.beginPath(); g.moveTo(cx + s * r1, cy + q * r1); g.lineTo(cx + s * r2, cy + q * r2); g.stroke();
        if (big) { g.save(); g.translate(cx + s * (r2 - 16), cy + q * (r2 - 16)); g.rotate(a); g.fillText((k / 100).toFixed(1), 0, 4); g.restore(); }
      }
      g.restore(); const top = h * 0.42; g.beginPath(); g.moveTo(cx, top + 2); g.lineTo(cx - 8, top - 16); g.lineTo(cx + 8, top - 16); g.fill();
      g.font = `${wide ? 64 : 50}px Fell`; g.fillText(P.toFixed(3), cx, top + (wide ? 128 : 116)); g.font = '14px B612'; g.fillText('days in a year there', cx, top + (wide ? 162 : 146));
    }
    function win() {
      found = true; v = 0; c.say(''); auto.remove(); c.positive(true, innerWidth / 2, innerHeight * 0.45); navigator.vibrate?.(30);
      setTimeout(() => { if (!c.live) return; c.front.append(el('div', { className: 'found' }, el('b', {}, 'Kepler-93 b'), el('span', {}, 'A rocky world, 313 light years away. You just found it.'))); c.done(); }, 1300);
    }
    function shine(time, dt) {
      lit = Math.min(1, lit + dt / 1.6); const g = c.sky.g, W = innerWidth, H = innerHeight; g.clearRect(0, 0, W, H); if (lit < 0.35) return; const k = (lit - 0.35) / 0.65, e = 1 - (1 - k) ** 3, R = Math.min(W * 0.26, H * 0.25), x = wide ? W * 0.68 : W * 0.6, y = H * 0.36;
      g.globalAlpha = Math.min(1, k * 1.6); drawStar(g, x, y, R * (0.7 + 0.3 * e), star.teff); const p = (time * 0.16 % 1) * 2.8 - 1.4, py = y - R * 0.2, pr = R * 0.0155;
      if (Math.abs(p) < 1.4) { drawPlanet(g, x + p * R, py, Math.max(2.4, pr), star.teff); g.strokeStyle = 'rgba(7,8,12,.9)'; g.lineWidth = 1.5; if (Math.abs(p) > 0.98) g.strokeStyle = 'rgba(236,234,223,.8)'; g.beginPath(); g.arc(x + p * R, py, 13, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    }
  },
};
