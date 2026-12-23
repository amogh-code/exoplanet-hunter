import { ask } from '../lab.js'; import { drawStar } from '../sky.js'; import { el, paper, known, calm } from '../app.js'; import { skyline, days, across } from '../skyline.js';
const LOCAL = { 3544595: 1, 11442793: 1, 11554435: 1 }, nice = v => v < 10 ? v.toFixed(2) : v < 100 ? v.toFixed(1) : Math.round(v).toLocaleString('en');
let sky = null, dropped = null;
const loadSky = () => sky ||= fetch('data/sky.bin').then(async r => {
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new Uint32Array(b, 0, 1)[0], kic = new Uint32Array(b.slice(4, 4 + 4 * n)); for (let i = 1; i < n; i++) kic[i] += kic[i - 1];
  let a = 4 + 4 * n; const x = new Uint16Array(b.slice(a, a += 2 * n)), y = new Uint16Array(b.slice(a, a += 2 * n)), m = new Uint8Array(b, a, n), t = new Uint8Array(b, a + n, n), f = new Uint8Array(b, a + 2 * n, n); return { n, kic, x, y, m, t, f };
}).catch(e => { sky = null; throw e; });
export default {
  id: 'open', name: 'Search the sky', title: 'Pick a star. Any star.',
  async mount(c, arg) { c.on(window, 'dragover', e => e.preventDefault()); c.on(window, 'drop', async e => { e.preventDefault(); dropped = await Promise.all([...e.dataTransfer.files].map(f => f.arrayBuffer())); if (dropped.length) c.go('open/file' + Date.now() % 1e6); }); return arg ? hunt(c, arg) : map(c); },
};

// ---------- the whole field, 207,617 stars ----------
async function map(c) {
  const cv = el('canvas', { className: 'map' }), wide = innerWidth > 760; c.root.append(cv, el('h1', { className: 'wide' }, el('span', {}, 'Pick a star. Any star.')));
  const over = paper(c.root, 'inset:0;width:100%;height:100%;pointer-events:none'), S = await loadSky(); if (!c.live) return;
  const gl = cv.getContext('webgl2', { alpha: false, antialias: true }), KX = 23.5 * Math.cos(44.5 * Math.PI / 180), KY = 17;
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, `#version 300 es
in vec2 a; in float m; in float f; uniform vec2 c,k; uniform vec3 v; uniform float z; flat out float r, q; void main(){ vec2 d=(vec2(.5-a.x,a.y-.5)*k-c)*v.z; gl_Position=vec4(d/v.xy*2.,0,1); float g=m/16.+5.; r=clamp((17.2-g)*(17.2-g)*.05,.42,5.5)*z; q=f; if(f==1.) r=max(r,2.2*z); gl_PointSize=2.*r+2.; }`));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `#version 300 es
precision mediump float; flat in float r,q; out vec4 o; void main(){ float d=length(gl_PointCoord-.5)*(2.*r+2.); float a=clamp(r+.5-d,0.,1.); if(q==1.) a*=clamp(abs(d-r*.0)-r*.42,0.,1.); o=vec4(.07,.086,.1,a*(r<.8?.55:.94)); }`));
  gl.linkProgram(p); gl.useProgram(p); const buf = (n, d, s, t, norm) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); const l = gl.getAttribLocation(p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, s, t, norm, 0, 0); };
  const xy = new Uint16Array(S.n * 2); for (let i = 0; i < S.n; i++) { xy[i * 2] = S.x[i]; xy[i * 2 + 1] = S.y[i]; } buf('a', xy, 2, gl.UNSIGNED_SHORT, true); buf('m', S.m, 1, gl.UNSIGNED_BYTE, false); buf('f', S.f, 1, gl.UNSIGNED_BYTE, false);
  const U = n => gl.getUniformLocation(p, n), u = { c: U('c'), k: U('k'), v: U('v'), z: U('z') }; gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(0.906, 0.902, 0.863, 1);
  const fit = Math.min(innerWidth / 15, innerHeight / (wide ? 15 : 22)), cam = { x: wide ? -2.2 : 0, y: 0, s: fit * 0.8 }, to = { x: wide ? -2.2 : 0, y: 0, s: fit }; let vx = 0, vy = 0, pick = -1, lup = null, moved = 0; const ptr = new Map(); let pinch = 0;
  const px = i => { const X = (0.5 - S.x[i] / 65535) * KX, Y = (S.y[i] / 65535 - 0.5) * KY; return [innerWidth / 2 + (X - cam.x) * cam.s, innerHeight / 2 - (Y - cam.y) * cam.s, X, Y]; };
  const zoom = (f, x, y) => { const s = Math.max(fit * 0.8, Math.min(fit * 90, to.s * f)), wx = to.x + (x - innerWidth / 2) / to.s, wy = to.y - (y - innerHeight / 2) / to.s; to.s = s; to.x = wx - (x - innerWidth / 2) / s; to.y = wy + (y - innerHeight / 2) / s; };
  c.on(cv, 'wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0022), e.clientX, e.clientY); }, { passive: false });
  c.on(cv, 'pointerdown', e => { ptr.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); if (ptr.size === 1) moved = 0; pinch = 0; vx = vy = 0; document.activeElement?.blur?.(); });
  c.on(cv, 'pointermove', e => { const o = ptr.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); if (ptr.size === 1) { to.x -= dx / to.s; to.y += dy / to.s; vx = dx; vy = dy; } else { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; } });
  c.on(window, 'pointerup', e => { if (!ptr.delete(e.pointerId)) return; pinch = 0; if (moved < 9 && !ptr.size) tap(e.clientX, e.clientY); });
  function tap(x, y) { let b = -1, bd = 40 * 40; for (let i = 0; i < S.n; i++) { const q = px(i), d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + S.m[i] * 0.4 - (S.f[i] === 1 ? 30 : 0); if (d < bd) { bd = d; b = i; } } if (b >= 0) choose(b); }
  function choose(i) {
    pick = i; const q = px(i), T = S.t[i] * 60; to.x = q[2]; to.y = q[3]; to.s = Math.max(to.s, fit * 9); lup?.remove(); const b = el('button', { className: 'btn', onclick: () => c.go('open/' + S.kic[i]) }, 'Hunt here'); b.dataset.touch = '';
    lup = el('div', { className: 'lup' }, el('div', {}, el('b', {}, String(S.kic[i])), el('span', {}, [T ? `${T.toLocaleString('en')} K` : '', S.f[i] === 1 ? 'planets known' : S.f[i] === 3 ? 'a known impostor' : S.f[i] === 2 ? 'suspected' : 'no planet found yet'].filter(Boolean).join(', ')), b)); c.root.append(lup);
  }
  const input = el('input', { placeholder: 'Star number', inputMode: 'numeric', autocomplete: 'off' }); input.setAttribute('aria-label', 'Kepler star number');
  const go = el('form', { onsubmit: e => { e.preventDefault(); const k = +input.value.replace(/\D/g, ''), i = S.kic.indexOf(k); if (i >= 0) { choose(i); input.blur(); } else { input.value = ''; input.placeholder = 'Kepler never watched it'; } } }, input), any = el('button', { className: 'btn', onclick: () => choose(Math.random() * S.n | 0) }, 'Surprise me'); any.dataset.touch = '';
  c.root.append(el('div', { className: 'pick' }, go, any));
  c.on(window, 'keydown', e => { if (e.target === input) return; const d = 60 / to.s; if (e.key === 'ArrowLeft') to.x -= d; if (e.key === 'ArrowRight') to.x += d; if (e.key === 'ArrowUp') to.y += d; if (e.key === 'ArrowDown') to.y -= d; if (e.key === '+' || e.key === '=') zoom(1.3, innerWidth / 2, innerHeight / 2); if (e.key === '-') zoom(1 / 1.3, innerWidth / 2, innerHeight / 2); if (e.key === 'Enter' && pick >= 0 && e.target === document.body) c.go('open/' + S.kic[pick]); });
  c.loop((time, dt) => {
    if (!ptr.size) { to.x -= vx / to.s; to.y += vy / to.s; vx *= Math.exp(-dt * 5); vy *= Math.exp(-dt * 5); } to.x = Math.max(-9, Math.min(9, to.x)); to.y = Math.max(-9, Math.min(9, to.y));
    const e = calm ? 1 : 1 - Math.exp(-dt * (ptr.size ? 30 : 7)); cam.s *= (to.s / cam.s) ** e; cam.x += (to.x - cam.x) * e; cam.y += (to.y - cam.y) * e;
    const d = Math.min(2, devicePixelRatio || 1), w = Math.round(innerWidth * d), h = Math.round(innerHeight * d); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(u.c, cam.x, cam.y); gl.uniform2f(u.k, KX, KY); gl.uniform3f(u.v, w, h, cam.s * d); gl.uniform1f(u.z, d * Math.min(4.2, (cam.s / fit) ** 0.52) * Math.min(1.15, (fit / 60) ** 0.75)); gl.drawArrays(gl.POINTS, 0, S.n);
    const g = over.fit(); if (pick >= 0) { const q = px(pick), r = 30 + Math.sin(time * 3) * 2; g.strokeStyle = '#12161a'; g.lineWidth = 2; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.stroke(); g.lineWidth = 1; for (const a of [0, 1, 2, 3]) { const x = Math.cos(a * Math.PI / 2), y = Math.sin(a * Math.PI / 2); g.beginPath(); g.moveTo(q[0] + x * (r + 4), q[1] + y * (r + 4)); g.lineTo(q[0] + x * (r + 18), q[1] + y * (r + 18)); g.stroke(); } lup.style.transform = `translate(${q[0]}px,${q[1]}px)`; lup.classList.toggle('left', q[0] > innerWidth - 270); }
  });
}

// ---------- one star, searched live ----------
const Q = { // [what a yes means, what a no means, picture]
  odd: ['Dips all match', 'Dips take turns', '<path d="M4 16h10v18h8V16h12v18h8V16h10"/>'], second: ['No second dip', 'A second dip', '<path d="M4 16h8v20h9V16h15v7h7v-7h9"/>'], alone: ['Stands out', 'Lost in noise', '<path d="M4 42l8-4 8 3 6-3V10v28l8 2 8-3 10 4"/>'],
  big: ['Planet sized', 'Star sized', '<circle cx="24" cy="28" r="16"/><circle cx="46" cy="28" r="4" fill="currentColor"/>'], vee: ['Flat floor', 'Only grazing', '<path d="M4 14h12l6 24h12l6-24h12"/>'], time: ['Right length', 'Wrong length', '<circle cx="28" cy="28" r="18"/><path d="M28 17v11l8 5"/>'],
  steady: ['Never misses', 'Comes and goes', '<path d="M8 14v24M18 14v24M28 14v24M38 14v24M48 14v24"/>'], moves: ['Star stays put', 'Star jumps', '<circle cx="28" cy="28" r="8" fill="currentColor"/><path d="M28 6v9M28 41v9M6 28h9M41 28h9"/>'],
};
async function hunt(c, arg) {
  const wide = innerWidth > 760, file = arg.startsWith('file'), id = file ? arg : String(+arg.replace(/\D/g, '')), H = () => innerHeight, title = el('span', {}, file ? 'Your star' : 'Star ' + id); c.root.append(el('h1', { className: 'wide' }, title));
  const X0 = wide ? 56 : 18, light = paper(c.root, `left:${X0}px;top:${wide ? 19 : 15}vh;width:calc(100vw - ${2 * X0}px);height:${wide ? 19 : 14}vh`), need = paper(c.root, 'left:0;right:0;bottom:0;width:100%;height:62vh'); need.e.style.pointerEvents = 'none';
  const M = wide ? Math.min(104, H() * 0.12) : 66, medals = [], base = () => H() * 0.62 - (wide ? 96 : 118), tall = () => H() * (wide ? 0.27 : 0.24);
  let lc = null, raw = null, flat = null, mix = 0, cols = 0, score = null, seen = null, scale = 12, land = [], planets = [], over = false, sink = 1, fade = 1, tested = 0, live = null, tick = null, star = { teff: 5700 };
  c.say('Fetching four years of light');
  const K = (await known)[id]; if (!c.live) return; const s = K?.s || []; const info = Object.fromEntries(['teff', 'rad', 'logg', 'mass'].map((k, i) => [k, s[i]]).filter(q => q[1]));
  c.leave = () => live?.cancel?.();
  try { lc = await ask('load', { id, ...(file ? { files: dropped } : LOCAL[id] ? { url: new URL(`../../data/stars/${id}.lc`, import.meta.url).href } : { kic: +id }), star: info }, m => { land.push(m); c.say(`${m.done} of ${m.of} pieces, straight from NASA’s archive`); }); }
  catch (e) { if (c.live) fail(file ? 'That is not a light file this engine can read' : navigator.onLine === false ? 'No internet. The archive is out of reach' : /never/.test(e.message) ? 'Kepler never watched this star' : 'The archive did not answer. Try again in a minute'); return; }
  if (!c.live) return; star = { ...lc.star, ...info }; const t0 = lc.t[0], t1 = lc.t[lc.t.length - 1]; const began = performance.now();
  function columns(a) { const W = cols, lo = new Float32Array(W).fill(NaN), hi = new Float32Array(W).fill(NaN); for (let i = 0; i < a.length; i++) { const x = Math.min(W - 1, (lc.t[i] - t0) / (t1 - t0) * W | 0), v = a[i]; if (!(lo[x] <= v)) lo[x] = v; if (!(hi[x] >= v)) hi[x] = v; } return { lo, hi }; }
  const rank = (a, q) => Float32Array.from(a).sort()[Math.floor(q * (a.length - 1))];
  cols = Math.round(innerWidth - 2 * X0); { const lo = rank(lc.f, 0.0002), hi = rank(lc.f, 0.9998); raw = columns(lc.f.map(v => (hi - v) / (hi - lo))); }
  c.say('Smoothing out the star’s own moods');
  const queue = []; let busy = false; const say = m => {
    if (m.kind === 'clean' && !flat) { const a = m.x, hi = Math.max(rank(a, 0.99995), 1e-5), lo = rank(a, 0.001); flat = columns(a.map(v => (v - lo * 1.5) / (hi - lo * 1.5))); }
    else if (m.kind === 'search') { score = m.score; tested = m.tested; seen ||= new Float32Array(score.length); if (!planets.length || !queue.length) c.say(`${(tested / 1e9).toFixed(1)} billion orbits tried`); }
    else if (m.kind === 'planet') { queue.push(m.p); pump(); } else if (m.kind === 'judged') planets[m.p.n - 1] = m.p;
  };
  function wait(ms) { return new Promise(k => setTimeout(k, ms)); }
  async function pump() { if (busy) return; busy = true; while (queue.length && c.live) { const p = queue.shift(); born(p); await wait(calm ? 60 : queue.length > 3 ? 260 : 480); } busy = false; }
  const slot = (i, n = medals.length) => { const per = wide ? 12 : 4, gap = wide ? 26 : 16, row = Math.floor(i / per), cnt = Math.min(per, n - row * per), w = cnt * M + (cnt - 1) * gap, y = over ? H() - (wide ? 206 : 234) - (Math.ceil(n / per) - 1 - row) * (M + 26) : H() * (wide ? 0.385 : 0.315) + row * (M + 24); return [(over && wide ? innerWidth - X0 - w : (innerWidth - w) / 2) + (i % per) * (M + gap), y]; };
  function place() { medals.forEach((m, i) => { const [x, y] = slot(i); m.b.style.setProperty('--x', x + 'px'); m.b.style.setProperty('--y', y + 'px'); m.b.style.setProperty('--k', 1); }); }
  function born(p) {
    const cv = el('canvas'), b = el('button', { className: 'medal', onclick: () => sheet(p.n - 1) }, cv, el('span', {}, (p.P < 10 ? p.P.toFixed(1) : Math.round(p.P)) + (p.n === 1 ? ' days' : ' d'))); b.style.setProperty('--m', M + 'px'); b.dataset.x = 1; const x = 24 + across(p.P) * (innerWidth - 48);
    b.style.setProperty('--x', x - M / 2 + 'px'); b.style.setProperty('--y', H() - (H() * 0.62 - base()) - tall() - M / 2 + 'px'); b.style.setProperty('--k', 0.1); c.root.append(b); medals.push({ b, cv, p }); tick = { p, at: performance.now() }; face(cv, p); requestAnimationFrame(() => requestAnimationFrame(place)); if (score) { score = score.slice(); const N = score.length, k = across(p.P) * N; for (let i = Math.max(0, k - 5 | 0); i < k + 6 && i < N; i++) score[i] = Math.min(score[i], 6); } navigator.vibrate?.(12);
    c.say(p.n === 1 ? 'Something keeps coming back' : `${['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][p.n] || p.n} of them`);
  }
  function face(cv, p) { // the folded dip inside a round glass
    const d = 2, S = M; cv.width = cv.height = S * d; const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.save(); g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.clip(); const m = p.model, { dt } = p.fold, r = p.mes < 12 ? 3 : p.mes < 20 ? 2 : p.mes < 40 ? 1 : 0, y = p.fold.y.map((_, i, a) => { let s = 0, n = 0; for (let j = -r; j <= r; j++) if (a[i + j] > 0) { s += a[i + j]; n++; } return s / n; }), half = Math.min(Math.max(...dt), p.D * 1.7), lo = Math.min(...m), top = S * 0.36; g.fillStyle = '#12161a'; g.beginPath(); g.moveTo(-5, -5); for (let i = 0; i < dt.length; i++) if (Math.abs(dt[i]) < half) g.lineTo(S / 2 + dt[i] / half * S / 2, top + Math.max(-0.2, Math.min(1.4, (1 - y[i]) / (1 - lo))) * S * 0.36); g.lineTo(S + 5, -5); g.fill(); g.restore(); g.lineWidth = 2; g.strokeStyle = '#12161a'; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.stroke();
  }
  c.loop((time, dt) => {
    const g = light.fit(), w = light.w, h = light.h; if (flat) mix = Math.min(1, mix + dt * 1.1); if (over) { sink += (0 - sink) * 0.08; fade = Math.max(0, fade - dt * 1.6); } light.e.style.opacity = fade; g.fillStyle = '#12161a';
    if (raw) { const e = mix * mix * (3 - 2 * mix); for (let i = 0; i < cols; i++) { if (raw.lo[i] !== raw.lo[i]) continue; const a = raw.lo[i] + ((flat ? flat.lo[i] : 0) - raw.lo[i]) * (flat ? e : 0), b = raw.hi[i] + ((flat ? flat.hi[i] : 0) - raw.hi[i]) * (flat ? e : 0); g.fillRect(i / cols * w, Math.max(0, a) * (h - 16), 1, Math.max(1.4, Math.min(1.05, b) * (h - 16) - Math.max(0, a) * (h - 16))); } }
    else for (const q of land) { const lo = Math.min(...sample(q.f)), hi = Math.max(...sample(q.f)); for (let i = 0; i < q.t.length; i += 6) { const x = (q.t[i] - 120) / 1480 * w; g.fillRect(x, 6 + (hi - q.f[i]) / Math.max(1e-6, hi - lo) * (h - 22), 1.3, 1.3); } }
    if (tick && raw && !over) { const p = tick.p, a = Math.min(1, (performance.now() - tick.at) / 450); for (let k = Math.ceil((t0 - p.T) / p.P), n = 0; p.T + k * p.P < t1 && n < 900; k++, n++) { const x = (p.T + k * p.P - t0) / (t1 - t0) * w; if (x > a * w) break; g.beginPath(); g.moveTo(x, h - 12); g.lineTo(x - 4, h - 2); g.lineTo(x + 4, h - 2); g.fill(); } }
    const n = need.fit(), W = need.w, B = base(), T = tall(); n.fillStyle = n.strokeStyle = '#12161a'; if (sink > 0.02 && seen) { for (let i = 0; i < seen.length; i++) seen[i] += (score[i] - seen[i]) * Math.min(1, dt * 10); let mx = 10; for (let i = 0; i < score.length; i++) if (score[i] > mx) mx = score[i]; scale += (mx - scale) * Math.min(1, dt * 7); skyline(n, seen, 24, W - 48, B, T * sink, scale); n.globalAlpha = sink; days(n, 24, W - 48, B); n.globalAlpha = 1; }
    if (over) system(time);
  });
  const sample = a => a.length > 400 ? a.filter((_, i) => i % 12 === 0) : a;
  let on = 0; const S = () => ({ x: wide ? -40 : -30, y: H() * (wide ? 0.44 : 0.4), R: H() * 0.17 });
  function system(time) {
    if (!c.isPositive) return; const g = c.sky.g, q = S(); g.clearRect(0, 0, innerWidth, H()); on = Math.min(1, on + 0.014); if (on < 0.25) return; const a = (on - 0.25) / 0.75; g.globalAlpha = a; const far = Math.max(...planets.map(p => p.au)); g.lineWidth = 1;
    for (const p of planets) { const r = (p.rx = q.R + 40 + Math.sqrt(p.au / far) * (innerWidth - q.R - (wide ? 150 : 60)) * (planets.length < 2 ? 0.55 : 1)); g.strokeStyle = 'rgba(236,234,223,.3)'; g.setLineDash(p.ok ? [] : [3, 7]); g.beginPath(); g.arc(q.x, q.y, r, -0.7, 0.7); g.stroke(); } g.setLineDash([]); drawStar(g, q.x, q.y, q.R, star.teff || 5700);
    planets.forEach((p, i) => { const low = H() - (wide ? 206 : 234) - (wide ? 0 : Math.ceil(planets.length / 4 - 1) * (M + 26)) - q.y - 56, f = Math.min(0.42, Math.asin(Math.min(1, Math.max(0.05, low / p.rx)))) * Math.sin(time * 1.1 * (12 / Math.max(2, p.P)) ** 0.5 + i * 1.9), x = q.x + p.rx * Math.cos(f), y = q.y + p.rx * Math.sin(f), R = Math.max(3, Math.min(46, p.rp * (wide ? 2.6 : 1.7))); g.beginPath(); g.arc(x, y, R, 0, 7); if (p.ok) { const l = g.createRadialGradient(x - R * 0.7, y, 0, x, y, R * 1.5); l.addColorStop(0, '#fff3dc'); l.addColorStop(1, '#4d4a50'); g.fillStyle = l; g.fill(); } else { g.setLineDash([3, 4]); g.strokeStyle = '#eceadf'; g.stroke(); g.setLineDash([]); } }); g.globalAlpha = 1;
  }
  const match = p => (K?.p || []).find(q => Math.abs(p.P / q[1] - 1) < 0.003) || (K?.p || []).find(q => [2, 0.5].some(h => Math.abs(p.P / q[1] / h - 1) < 0.003));
  function finish(r, secs) {
    const good = planets.filter(p => p.ok), list = K?.p || [], conf = list.filter(q => q[0] === 1 && !q[8]), got = conf.filter(q => planets.some(p => match(p) === q)), host = (conf[0]?.[3] || '').replace(/ [a-z]$/, ''), fake = planets.filter(p => !p.ok);
    let head, text; const T = `${(r.tested / 1e9).toFixed(1)} billion orbits in ${secs < 10 ? secs.toFixed(1) : Math.round(secs)} seconds.`;
    const fresh = good.filter(p => !match(p)); planets.forEach((p, i) => { p.fresh = !match(p); p.nasa = match(p); medals[i]?.b.classList.toggle('fake', !p.ok); if (medals[i]) medals[i].p = p; });
    if (!planets.length) { head = conf.length ? 'It slipped past' : 'Nothing here'; text = conf.length ? `${host} has ${conf.length === 1 ? 'a planet' : conf.length + ' planets'}, but too faint or too rare for this engine. ${T}` : `${T} Most planets never pass in front of their star, seen from here.`; c.say(''); again(); note(head, text, false); c.done(); return; }
    if (conf.length) { head = host; text = `${got.length === conf.length ? (conf.length === 1 ? 'The known planet, found' : `All ${conf.length} known planets, found`) : `${got.length} of ${conf.length} known planets found`} from the light alone. ${T}`; if (fresh.length) text += ` ${fresh.length === 1 ? 'One extra signal is' : fresh.length + ' extra signals are'} probably noise.`; }
    else if (!good.length) { head = 'An impostor'; text = list.some(q => q[0] === 3) ? `Something repeats, but it failed the tests. NASA’s list agrees. ${T}` : `Something repeats, but it failed the tests. ${T}`; }
    else if (fresh.length < good.length) { const q = good.map(match).find(Boolean); head = q[0] === 3 ? 'This one fooled me' : 'A suspect'; text = q[0] === 3 ? `It passed every test here, but NASA calls it an impostor. ${T}` : `NASA lists it as a candidate too. Nobody has confirmed it. ${T}`; }
    else { head = 'Something new?'; text = `Not on NASA’s list. That usually means noise, not a discovery. ${T}`; }
    c.say(''); over = true; place(); c.positive(true, 0, S().y); note(head, text, true); wide ? again() : setTimeout(() => c.live && again(), 6400); c.done(); c.hint = setTimeout(() => c.live && c.say('Tap a dip to question it', 3200), 2600);
  }
  function note(head, text, positive) { title.textContent = head; const b = el('div', { className: 'found', style: `top:${wide ? 'calc(clamp(16px,3.6vh,40px) + clamp(38px,7.2vw,104px))' : '104px'};bottom:auto;max-width:min(430px,86vw)` }, el('span', {}, text)); if (positive) c.front.append(b); else { b.classList.add('plain'); b.style.top = `calc(${wide ? 36 : 30}vh + 14px)`; b.style.marginTop = '20px'; c.root.append(b); } }
  function again() { const b = el('button', { className: 'btn again', onclick: () => c.go('open') }, 'Another star'); b.dataset.touch = ''; (over ? c.front : c.root).append(b); }
  function fail(text) { raw = null; land = []; title.textContent = 'No light'; c.say(text); again(); }
  function sheet(i) {
    if (!over) return; c.front.querySelector('.sheet')?.remove(); const p = planets[i]; if (!p) return; const n = p.nasa, cv = el('canvas'), F = (v, l) => el('div', {}, el('b', {}, v), l), asks = el('div', { className: 'asks' });
    for (const q of p.tests) { const w = Q[q.id], d = el('div', { className: q.ok ? '' : 'no' }); d.innerHTML = `<svg viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${q.ok ? '' : '<circle cx="28" cy="28" r="27" fill="#eceadf" stroke="none"/>'}<g transform="translate(5.6 5.6) scale(.8)" ${q.ok ? '' : 'color="#181923"'}>${w[2]}</g></svg>${w[q.ok ? 0 : 1]}`; if (q.ok) d.style.opacity = 0.8; asks.append(d); }
    const box = el('div', { className: 'sheet' }, el('button', { className: 'shut', onclick: () => box.remove() }, 'Close'), el('h2', {}, n?.[3] || (p.ok ? 'No name yet' : 'Impostor')), cv, el('div', { className: 'facts' }, F(nice(p.P), 'days a year'), F(nice(p.rp), 'Earths wide'), F(Math.round(p.temp - 273) + '°', 'Celsius, if airless')), asks, el('p', {}, n ? `NASA’s table: ${nice(n[1])} days${n[2] ? `, ${nice(n[2])} Earths wide` : ''}, ${['', 'confirmed', 'a candidate', 'an impostor'][n[0]]}.` : 'Not in NASA’s table.')); c.front.append(box); box.lastChild.scrollIntoView?.({ block: 'nearest' }); box.scrollTop = 0;
    const d = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight; cv.width = w * d; cv.height = h * d; const g = cv.getContext('2d'); g.scale(d, d); const half = Math.min(Math.max(...p.fold.dt), p.D * 2), lo = Math.min(...p.model), up = Math.max(0.12, 3 * (p.depthErr || 0) / (1 - lo)), Y = v => 14 + ((1 - v) / (1 - lo) + up) / (1 + 2 * up) * (h - 28), X = v => (v / half + 1) / 2 * w; g.fillStyle = '#b9b7ae'; p.fold.dt.forEach((v, j) => { if (Math.abs(v) < half) { g.beginPath(); g.arc(X(v), Y(p.fold.y[j]), 2.4, 0, 7); g.fill(); } }); g.strokeStyle = '#ffe2b0'; g.lineWidth = 2.5; g.lineJoin = 'round'; g.beginPath(); p.fold.dt.forEach((v, j) => { if (Math.abs(v) < half) g.lineTo(X(v), Y(p.model[j])); }); g.stroke(); if (!calm) box.animate([{ transform: 'translateX(60%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: 'cubic-bezier(.2,1.15,.35,1)' });
  }
  c.on(window, 'keydown', e => { if (e.key === 'Escape') c.front.querySelector('.sheet')?.remove(); });
  live = ask('hunt', { id }, say); let r; try { r = await live; } catch (e) { if (c.live) fail('The engine could not read this star'); return; } if (!c.live) return; planets = r.planets; const secs = (performance.now() - began) / 1000;
  while (queue.length || busy) { await wait(120); if (!c.live) return; } await wait(calm ? 50 : 650); if (c.live) finish(r, secs);
}
