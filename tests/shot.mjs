// node tests/shot.mjs '#hash' out.jpg [WxH] [script]   opens the page in Chrome and takes a picture
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire('/opt/node-tools/node_modules/'); const { chromium } = require('playwright');
const root = path.resolve(new URL('..', import.meta.url).pathname), type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json' };
export const serve = () => new Promise(ok => { const s = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': type[path.extname(f)] || 'application/octet-stream' }); r.end(b); }); }).listen(0, () => ok([s, `http://localhost:${s.address().port}/play.html`])); });
export async function open(hash, size = '1440x900', opts = {}) {
  const [s, url] = await serve(), [width, height] = size.split('x').map(Number), b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined });
  const cx = await b.newContext({ viewport: { width, height }, hasTouch: width < 700, isMobile: width < 700, ignoreHTTPSErrors: true, deviceScaleFactor: +process.env.DPR || 1, ...opts }), page = await cx.newPage(); if (process.env.PHOTO) await page.route('**/signature.js', r => r.abort()); page.errors = [];
  page.on('pageerror', e => { page.errors.push(e.message); console.log('ERR', e.message, (e.stack || '').split('\n')[1]); }); page.on('console', m => { if (m.type() === 'error') console.log('console', m.text()); });
  await page.goto(url + hash); return { page, close: async () => { await b.close(); s.close(); } };
}
if (process.argv[1].endsWith('shot.mjs')) {
  const [, , hash, out, size, script] = process.argv, { page, close } = await open(hash, size); await page.waitForTimeout(2500);
  if (script) await (new (Object.getPrototypeOf(async () => {}).constructor)('page', 'shot', script))(page, n => page.screenshot({ path: n, quality: 80 }));
  await page.screenshot({ path: out, quality: 80 }); await close();
}
