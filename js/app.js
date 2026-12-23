import { loadEngine } from './engine.js';
import start from './scenes/start.js'; import dial from './scenes/dial.js'; import size from './scenes/size.js'; import spots from './scenes/spots.js'; import peel from './scenes/peel.js'; import liar from './scenes/liar.js'; import hide from './scenes/hide.js'; import open from './scenes/open.js'; import proof from './scenes/proof.js';
export const SCENES = [start, dial, size, spots, peel, liar, hide, open, proof];
const $ = s => document.querySelector(s), plate = $('#plate'), flip = $('#flip'), sky = $('#sky'), front = $('#front'), say = $('#say'), next = $('#next'), nav = $('#plates');
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const el = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) k.startsWith('on') ? e.addEventListener(k.slice(2), v) : k in e && k !== 'style' ? e[k] = v : e.setAttribute(k, v); e.append(...kids); return e; };
export const engine = loadEngine(new URL('../engine/engine.wasm', import.meta.url));
export const known = fetch('data/known.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
let done = {}; try { done = JSON.parse(localStorage.getItem('plates') || '{}'); } catch {}
let now = null, at = -1, sayTimer = 0;

/** Everything a plate may use. All of it is undone when the plate leaves. */
function context(scene, root) {
  const c = { root, front, live: true, frames: new Set(), offs: [] };
  c.on = (target, type, fn, o) => { target.addEventListener(type, fn, o); c.offs.push(() => target.removeEventListener(type, fn, o)); };
  c.loop = fn => { c.frames.add(fn); return () => c.frames.delete(fn); };
  c.say = (text, ms = 0) => { clearTimeout(sayTimer); say.textContent = text || say.textContent; say.classList.toggle('on', !!text); if (ms) sayTimer = setTimeout(() => say.classList.remove('on'), ms); };
  c.positive = (on, x = innerWidth / 2, y = innerHeight / 2) => { if (on) { flip.style.setProperty('--x', x + 'px'); flip.style.setProperty('--y', y + 'px'); } flip.classList.toggle('on', on); document.body.classList.toggle('positive', on); c.isPositive = on; setTimeout(() => window.Amogh?.refresh(), on ? 700 : 60); $('meta[name=theme-color]').content = on ? '#181923' : '#e7e6dc'; };
  c.sky = (() => { const g = sky.getContext('2d'); return { get g() { const d = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight; if (sky.width !== Math.round(w * d) || sky.height !== Math.round(h * d)) { sky.width = Math.round(w * d); sky.height = Math.round(h * d); } g.setTransform(d, 0, 0, d, 0, 0); return g; }, clear() { this.g.clearRect(0, 0, innerWidth, innerHeight); } }; })();
  c.done = () => { done[scene.id] = 1; try { localStorage.setItem('plates', JSON.stringify(done)); } catch {} marks(); if (at < SCENES.length - 1) next.hidden = false; };
  c.go = id => { location.hash = id; };
  return c;
}
/** A 2D canvas sized to its box, in CSS pixels. */
export function paper(parent, style) {
  const e = el('canvas', { style }); parent.append(e); const g = e.getContext('2d');
  return { e, g, fit() { const d = Math.min(2, devicePixelRatio || 1), w = e.clientWidth, h = e.clientHeight; if (e.width !== Math.round(w * d) || e.height !== Math.round(h * d)) { e.width = Math.round(w * d); e.height = Math.round(h * d); } g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h); this.w = w; this.h = h; return g; } };
}
function marks() {
  nav.replaceChildren(...SCENES.map((s, i) => { const b = el('button', { title: s.name, onclick: () => { location.hash = s.id; } }); b.setAttribute('aria-label', `Plate ${i + 1}: ${s.name}`); b.style.setProperty('--s', [12, 11, 7, 9, 6, 12, 7, 10, 8][i] + 'px'); if (i === at) b.setAttribute('aria-current', 'page'); if (done[s.id]) b.classList.add('done'); return b; }));
}
async function show() {
  const [id, arg] = location.hash.slice(1).split('/'); let i = SCENES.findIndex(s => s.id === id); if (i < 0) i = 0;
  if (now) { now.live = false; now.frames.clear(); now.offs.forEach(f => f()); now.leave?.(); now.positive(false); now.say(''); now.sky.clear(); }
  at = i; const scene = SCENES[i], root = el('section'), old = plate.firstElementChild; front.replaceChildren(); next.hidden = !done[scene.id] || i === SCENES.length - 1; marks();
  plate.append(root); const c = now = context(scene, root);
  if (old) { if (calm) old.remove(); else { root.animate([{ transform: 'translateX(100vw)' }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.2,1.12,.35,1)' }).finished.finally(() => old.remove()); } }
  document.title = scene.title || document.title; await scene.mount(c, arg);
}
let last = 0; requestAnimationFrame(function tick(t) { const dt = Math.min(0.05, (t - last) / 1000); last = t; now?.frames.forEach(f => f(t / 1000, dt)); requestAnimationFrame(tick); });
next.onclick = () => { location.hash = SCENES[at + 1].id; };
addEventListener('hashchange', show); show();
