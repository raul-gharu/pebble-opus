import Phaser from 'phaser';
import { Px, Ramp } from './px';
const G = '0000000000 00005F0000 0007000700 147F147F14 242A7F2A12 2313086462 3649552250 0005030000 001C224100 0041221C00 082A1C2A08 08083E0808 0050300000 0808080808 0060600000 2010080402 3E5149453E 00427F4000 4261514946 2141454B31 1814127F10 2745454539 3C4A494930 0171090503 3649494936 064949291E 0036360000 0056360000 0814224100 1414141414 0041221408 0201510906 324979413E 7E1111117E 7F49494936 3E41414122 7F4141221C 7F49494941 7F09090901 3E4149497A 7F0808087F 00417F4100 2040413F01 7F08142241 7F40404040 7F020C027F 7F0408107F 3E4141413E 7F09090906 3E4151215E 7F09192946 4649494931 01017F0101 3F4040403F 1F2040201F 3F4038403F 6314081463 0708700807 6151494543'.split(' ');
export const glyph = (ch: string, bold = false): Px => {
  const p = new Px(bold ? 6 : 5, 7), g = G[ch.charCodeAt(0) - 32] || G[0];
  for (let i = 0; i < 5; i++) { const b = parseInt(g.substr(i * 2, 2), 16); for (let j = 0; j < 7; j++) if ((b >> j) & 1) { p.set(i, j, 1); if (bold) p.set(i + 1, j, 1); } }
  return p;
};
const CH = Array.from({ length: 59 }, (_, i) => String.fromCharCode(32 + i)).join('');
function makeFont(sc: Phaser.Scene, key: string, bold: boolean, ramp: Ramp, out: number) {
  const cw = bold ? 9 : 7, chh = 10, t = sc.textures.createCanvas('tx_' + key, 16 * cw, 4 * chh)!;
  [...CH].forEach((c, i) => {
    const g = glyph(c, bold), p = new Px(cw, chh);
    for (let y = 0; y < 7; y++) for (let x = 0; x < g.w; x++) if (g.get(x, y) >= 0) p.set(x + 1, y + 1, ramp[Math.floor((y / 7) * ramp.length)]);
    p.outline(out, 0); if (bold) for (let x = 0; x < cw; x++) for (let y = chh - 1; y > 0; y--) if (p.get(x, y) < 0 && p.get(x, y - 1) === out) { p.set(x, y, out); break; }
    p.toImage(t.context, (i % 16) * cw, Math.floor(i / 16) * chh);
  });
  t.refresh();
  sc.cache.bitmapFont.add(key, Phaser.GameObjects.RetroFont.Parse(sc, { image: 'tx_' + key, width: cw, height: chh, chars: CH, charsPerRow: 16, 'offset.x': 0, 'offset.y': 0, 'spacing.x': 0, 'spacing.y': 0, lineSpacing: 2 } as any));
}
export function makeFonts(sc: Phaser.Scene) {
  makeFont(sc, 'small', false, [0xffffff, 0xffffff, 0xd8ecff], 0x141a38);
  makeFont(sc, 'gold', false, [0xfff6b0, 0xffd84a, 0xff9d2e], 0x3a1420);
  makeFont(sc, 'big', true, [0xffffff, 0xf4fbff, 0xc4ecff, 0x8fd0ff], 0x141a48);
  makeFont(sc, 'hot', true, [0xfff8c0, 0xffe066, 0xffb02e, 0xf4662a], 0x481028);
}
/** Large display lettering made by twice-smoothing the bitmap glyphs, then lighting and extruding them. */
export function logo(txt: string, ramp: Ramp, edge: number, side: Ramp, steps = 2, wave = 0): Px {
  const n = txt.length, src = new Px(n * 7 + 1, 9 + wave);
  [...txt].forEach((c, i) => { const g = glyph(c, true), oy = 1 + Math.round(wave * (0.5 + 0.5 * Math.cos(i * 1.3))); for (let y = 0; y < 7; y++) for (let x = 0; x < 6; x++) if (g.get(x, y) >= 0) src.set(i * 7 + x + 1, y + oy, 1); });
  let s = src; for (let i = 0; i < steps; i++) s = s.scale2x();
  const k = 2 ** steps, D = k, o = new Px(s.w + 6, s.h + 6 + D);
  const inside = (x: number, y: number) => s.get(x - 3, y - 3) >= 0;
  for (let y = 0; y < o.h; y++) for (let x = 0; x < o.w; x++) {
    let near = false, ex = -1;
    for (let j = -2; j <= 2 && !near; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j < 6 && inside(x + i, y + j)) { near = true; break; }
    if (!near) for (let q = 1; q <= D; q++) { for (let i = -2; i <= 2 && ex < 0; i++) if (inside(x + i, y - q - (Math.abs(i) > 1 ? 1 : 2))) ex = q; if (ex >= 0) break; }
    if (inside(x, y)) {
      const top = !inside(x, y - 1) || !inside(x - 1, y), bot = !inside(x, y + 1) || !inside(x + 1, y);
      const col = Math.floor((x - 3) / (7 * k)), oy = (1 + Math.round(wave * (0.5 + 0.5 * Math.cos(col * 1.3)))) * k + 3, t = (y - oy) / (7 * k);
      o.set(x, y, top ? 0xffffff : bot ? ramp[0] : ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor((1 - t) * ramp.length + ((x + y) & 1 ? 0.25 : -0.05))))]);
    } else if (near) o.set(x, y, edge); else if (ex >= 0) o.set(x, y, side[Math.min(side.length - 1, Math.floor(((ex - 1) / D) * side.length))]);
  }
  return o.outline(0x0c1030, 0);
}
