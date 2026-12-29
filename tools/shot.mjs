// usage: node tools/shot.mjs <name> [WxH] <script.js-expression run in page, async (P)=>...>
import { chromium } from 'playwright';
const [, , name, size, ...acts] = process.argv; const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log('PAGEERR', e.message, e.stack?.split('\n').slice(0, 4).join('|')));
await p.goto(process.env.URL || 'http://127.0.0.1:5199'); await p.waitForFunction(() => window.__ready, null, { timeout: 60000 });
let n = 0; for (const a of acts) { if (a.startsWith('wait')) await p.waitForTimeout(+a.slice(4)); else if (a === 'shot') { await p.screenshot({ path: `shots/${name}_${n++}.png` }); } else { const r = await p.evaluate(a); if (r !== undefined) console.log(r); } } await b.close();
