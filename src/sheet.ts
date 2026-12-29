// dev-only contact sheet
import { Atlas } from './art/atlas'; import { makePebble } from './art/pebble'; import { Px } from './art/px'; import { logo } from './art/font';
const S = (new URLSearchParams(location.search).get('m')) || '';
(async () => {
  const items: { n: string; p: Px }[] = []; const fake = { add: (n: string, p: Px) => items.push({ n, p }), anim: (n: string, c: number, f: any) => { for (let i = 0; i < c; i++) items.push({ n: n + i, p: f(i, i / c) }); } } as unknown as Atlas;
  if (!S) { makePebble(fake); items.push({ n: 'logo', p: logo('PEBBLE', [0x1a4ed0, 0x2a8cf0, 0x54d0ff, 0xc8f8ff], 0xffffff, [0xe83a4a, 0x9c1c4c], 2, 2) }); }
  else { const mods = import.meta.glob('./art/*.ts'); const m: any = await mods['./art/' + S + '.ts'](); for (const k of Object.keys(m)) if (k.startsWith('make')) m[k](fake); }
  const cv = document.createElement('canvas'); cv.width = 620; cv.height = 460; const ctx = cv.getContext('2d')!; ctx.fillStyle = '#7fb6d8'; ctx.fillRect(0, 0, 620, 460);
  let x = 2, y = 2, r = 0; for (const { p } of items) { if (x + p.w > 618) { x = 2; y += r + 2; r = 0; } const t = document.createElement('canvas'); t.width = p.w; t.height = p.h; p.toImage(t.getContext('2d')!, 0, 0); ctx.drawImage(t, x, y); x += p.w + 1; r = Math.max(r, p.h); }
  cv.style.cssText = 'width:1860px;image-rendering:pixelated;position:fixed;left:0;top:0'; document.body.innerHTML = ''; document.body.append(cv); document.title = 'ready';
})();
