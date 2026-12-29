import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1860, height: 1380 } });
p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text()));
await p.goto('http://127.0.0.1:5199/sheet.html?m=' + (process.argv[2] || '')); await p.waitForFunction(() => document.title === 'ready', null, { timeout: 20000 });
await p.screenshot({ path: 'shots/sheet.png' }); await b.close();
