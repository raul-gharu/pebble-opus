import { backgrounds } from './art/backgrounds';
const cv = document.createElement('canvas'); cv.width = 1536; cv.height = 1040; const c = cv.getContext('2d')!; const t = document.createElement('canvas'); const tc = t.getContext('2d')!;
for (let w = 0; w < 6; w++) for (let a = 0; a < 2; a++) { const X = (w % 3) * 512, Y = (Math.floor(w / 3) * 2 + a) * 260; c.save(); c.beginPath(); c.rect(X, Y, 510, 256); c.clip(); for (const l of backgrounds(w, a).layers) { t.width = l.px.w; t.height = l.px.h; l.px.toImage(tc, 0, 0); c.drawImage(t, X, Y + l.y); } c.restore(); }
cv.style.cssText = 'position:fixed;left:0;top:0;width:1860px;image-rendering:pixelated'; document.body.append(cv); document.title = 'ready';
