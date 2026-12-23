// The page's side of the engine: ask() runs something in the background worker.
const lead = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
const waiting = new Map(); let n = 0;
lead.onmessage = ({ data: m }) => { const w = waiting.get(m.call); if (!w) return; if (m.say) return w.say?.(m.say); waiting.delete(m.call); m.err ? w.no(new Error(m.err)) : w.yes(m.ok); };
export const threads = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
let staffed = false;
function staff() {
  if (staffed || threads < 2) return; staffed = true; const ports = [];
  for (let i = 0; i < threads; i++) { const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), c = new MessageChannel(); w.postMessage({ kind: 'port' }, [c.port1]); ports.push(c.port2); }
  lead.postMessage({ kind: 'helpers' }, ports);
}
export function ask(kind, args = {}, say) {
  if (kind === 'hunt') staff();
  const call = ++n, p = new Promise((yes, no) => waiting.set(call, { yes, no, say })); lead.postMessage({ kind, call, ...args });
  p.cancel = () => { lead.postMessage({ kind: 'cancel', call }); const w = waiting.get(call); if (w) w.say = null; }; return p;
}
