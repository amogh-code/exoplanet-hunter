import { el, calm } from '../app.js';
const G = { flat: '<path d="M4 18c8-10 12 9 20 3s12-10 18-1 7 3 10 0"/><path d="M4 42h48" stroke-width="3.4"/>', fold: '<path d="M6 12h44M6 22h44M6 32h44M6 42h44" stroke-dasharray="17 9 40"/><path d="M28 6v44" stroke-width="1.2"/>', fit: '<circle cx="28" cy="20" r="13"/><circle cx="33" cy="17" r="3.5" fill="currentColor"/><path d="M4 42h12l4 9h16l4-9h12"/>', ask: '<circle cx="24" cy="24" r="17"/><path d="M37 37l13 13" stroke-width="4"/><path d="M15 21h5v9h8v-9h5"/>', nasa: '<circle cx="18" cy="28" r="13"/><circle cx="38" cy="28" r="13"/>' };
const step = (g, h, p) => { const d = el('div'); d.innerHTML = `<svg viewBox="0 0 56 56" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${G[g]}</svg><b>${h}</b><p>${p}</p>`; return d; };
export default {
  id: 'proof', name: 'Check my work', title: 'Check my work',
  async mount(c) {
    c.root.classList.add('long'); const d = await fetch('data/proof.json').then(r => r.json()); if (!c.live) return; const s = d.sum, box = el('div', { className: 'proof' }), jars = el('div', { className: 'jars' }); c.root.append(box);
    box.append(el('h1', { className: 'wide' }, 'Check my work.'), jars);
    const sets = [
      { dots: d.A.map(a => ({ kic: a[0], r: Math.max(0.35, Math.min(1.25, Math.sqrt(a[2] || 1) / 2.6)), ok: a[3] > 0, t: `${a[4]}, ${a[3] ? 'found' : 'missed'}` })), big: `${s.found} of ${s.planets}`, small: 'known planets found, blind' },
      { dots: d.B.map(a => ({ kic: a[0], r: 0.8, ok: a[3] !== 2, t: `Star ${a[0]}, ${a[3] === 2 ? 'fooled me' : a[3] ? 'caught' : 'never noticed'}` })), big: `${s.fakes - s.fooled} of ${s.fakes}`, small: 'impostors kept out' },
      { dots: d.C.map(a => ({ kic: a[0], r: 0.7, ok: !a[1], t: `Star ${a[0]}, ${a[1] ? 'false alarm' : 'left in peace'}` })), big: `${s.quiet - s.alarms} of ${s.quiet}`, small: 'quiet stars left in peace' },
    ];
    let said = null;
    for (const j of sets) {
      const cv = el('canvas'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', `${j.big} ${j.small}`); jars.append(el('div', {}, cv, el('b', {}, j.big), el('span', {}, j.small))); j.cv = cv; j.dots.sort((a, b) => b.ok - a.ok || b.r - a.r); j.t = 0; j.hot = -1;
      const find = e => { const b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let k = -1, m = 26 ** 2; j.dots.forEach((q, i) => { const v = (q.x - x) ** 2 + (q.y - y) ** 2; if (v < m) { m = v; k = i; } }); return k; };
      c.on(cv, 'pointermove', e => { if (e.pointerType !== 'mouse') return; j.hot = find(e); if (j.hot >= 0) c.say(j.dots[j.hot].t + '. Click to run it again'); }); c.on(cv, 'pointerleave', () => { j.hot = -1; c.say(''); });
      c.on(cv, 'click', e => { const k = find(e); if (k < 0) return; const q = j.dots[k]; if (e.pointerType === 'mouse' || said === q) return c.go('open/' + q.kic); said = q; j.hot = k; c.say(q.t + '. Tap again to run it'); });
    }
    c.loop((time, dt) => { for (const j of sets) {
      const D = Math.min(2, devicePixelRatio || 1), S = j.cv.clientWidth; if (!S || j.cv.getBoundingClientRect().bottom < 0) continue; if (j.cv.width !== Math.round(S * D)) j.cv.width = j.cv.height = Math.round(S * D); const g = j.cv.getContext('2d'); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, S, S); j.t = calm ? 9 : j.t + dt; const n = j.dots.length, R = S / 2 - 6, u = R * 0.94 / Math.sqrt(n); g.fillStyle = g.strokeStyle = '#12161a'; g.lineWidth = 2; g.beginPath(); g.arc(S / 2, S / 2, S / 2 - 2, 0, 7); g.stroke();
      j.dots.forEach((q, i) => { const a = i * 2.399963, r = u * Math.sqrt(i + 0.6), k = Math.max(0, Math.min(1, (j.t - i / n * 0.9) * 2.6)), e = k === 1 ? 1 : 1 - (1 - k) ** 3 * Math.cos(k * 6); q.x = S / 2 + Math.cos(a) * r; q.y = S / 2 + Math.sin(a) * r; const z = Math.max(0, u * 0.74 * q.r * e * (j.hot === i ? 1.5 : 1)); g.beginPath(); g.arc(q.x, q.y, z, 0, 7); if (q.ok) g.fill(); else { g.lineWidth = 1.8; g.stroke(); } });
    } });
    const p = v => Math.round(v * 100), links = (l) => el('ul', {}, ...l.map(([t, h]) => el('li', {}, el('a', { href: h, target: '_blank', rel: 'noopener' }, t))));
    box.append(el('div', { className: 'how' },
      step('flat', 'Flatten', 'A sliding, outlier-proof average follows the star’s own moods and divides them out.'), step('fold', 'Fold', 'Billions of orbits are tried. The light is stacked at each one until dips line up.'), step('fit', 'Fit', 'A round planet crossing a star with a dim edge is matched to the dip. That gives its size.'), step('ask', 'Doubt', 'Eight questions, each one a trick that pairs of stars use to look like planets.'), step('nasa', 'Compare', 'Only then is NASA’s table opened, to see who was right.')),
    el('div', { className: 'fine' },
      el('div', {}, el('h2', {}, 'The trial'), el('p', {}, `${s.hosts + s.fakes + s.quiet} stars the engine had never been adjusted on. It was given only the light. Its planet sizes sit ${Math.abs(s.size - 1) < 0.005 ? 'right on' : `${p(Math.abs(s.size - 1))}% ${s.size > 1 ? 'above' : 'below'}`} NASA’s on average, and ${p(s.within)}% of them agree within 15%. ${s.found - s.passed} real planets were found but wrongly doubted, and ${s.extra} extra signals passed by mistake.`)),
      el('div', {}, el('h2', {}, 'What it can’t do'), el('ul', {}, ...['Confirm a planet. That takes other telescopes.', 'Hear an Earth around a star like the Sun.', 'Catch worlds that crossed fewer than three times.', 'Cope with young, heavily spotted stars.', 'Spot every blended pair of stars.'].map(t => el('li', {}, t)))),
      el('div', {}, el('h2', {}, 'Where it comes from'), links([['Light: NASA’s Kepler archive at MAST', 'https://archive.stsci.edu/kepler/'], ['Answers: NASA Exoplanet Archive', 'https://exoplanetarchive.ipac.caltech.edu/'], ['Fast folding: Shahaf and others, 2022', 'https://arxiv.org/abs/2204.02398'], ['Smoothing: Hippke and others, 2019', 'https://arxiv.org/abs/1906.00966'], ['Transit shape: Mandel and Agol, 2002', 'https://arxiv.org/abs/astro-ph/0210099'], ['Doubting: Thompson and others, 2018', 'https://arxiv.org/abs/1710.06758'], ['The code', 'https://github.com/amogh-code/exoplanet-hunter']]))));
    const end = el('div', { className: 'end' }); end.innerHTML = '<now-you-know><p>A planet is a shadow that keeps its appointments.</p><p>Half of the best shadows are two stars pretending.</p><p>Nobody has found a true twin of Earth. Yet.</p></now-you-know>'; box.append(end);
    const seen = new IntersectionObserver(e => { if (e[0].isIntersecting) c.done(); }); seen.observe(end); const nav = document.querySelector('#plates'); c.on(c.root, 'scroll', () => { nav.style.opacity = c.root.scrollTop > 60 ? 0 : ''; nav.style.pointerEvents = c.root.scrollTop > 60 ? 'none' : ''; }, { passive: true }); c.leave = () => { seen.disconnect(); nav.style.opacity = nav.style.pointerEvents = ''; };
  },
};
