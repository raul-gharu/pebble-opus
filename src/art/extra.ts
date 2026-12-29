import Phaser from 'phaser';
import { Atlas } from './atlas';
import { Px, Ramp } from './px';
import { baron } from './enemies';
import { TAU, noise } from '../core/util';
import { BLUE, GOLD, GRN, PINK, RED, STEEL } from './items';
const ICE: Ramp = [0x4c98dc, 0x90d4f8, 0xd8f6ff, 0xffffff], O = 0x141433;
/** Effects, liquids, machinery details and interface furniture. */
export function makeExtra(A: Atlas) {
  A.add('px', new Px(4, 4).rect(0, 0, 4, 4, 0xffffff));
  A.add('icicle1', new Px(14, 34).poly([[1, 0], [13, 0], [7, 33]], ICE, 0.1, 0.9, 0.1).outline(0x2850a0, 0.1));
  A.add('bubbleB', (() => { const p = new Px(18, 18); for (let y = 0; y < 18; y++) for (let x = 0; x < 18; x++) { const d = Math.hypot(x - 8.5, y - 8.5); if (d < 7.6) p.set(x, y, d > 6.2 ? 0xe0fcff : d > 5 ? 0x68c8e8 : (x + y) & 1 ? 0x3c9cd0 : 0x58b8e0); } p.rect(5, 4, 3, 2, 0xffffff).set(4, 6, 0xffffff); return p.outline(0x1c5088, 0); })());
  A.anim('wave', 3, (i) => { const p = new Px(30, 30); for (let k = 0; k < 5; k++) { const h = 10 + noise(k * 3.3 + i * 5, 1) * 18, x = 3 + k * 5; p.poly([[x - 3, 30], [x + 1 + (i - 1) * 2, 30 - h], [x + 4, 30]], [0xff9030, 0xffd060, 0xffffff], 0.15); } return p.outline(0x8c2c10, 0.2); });
  A.anim('surf', 4, (_i, t) => { const p = new Px(32, 7); for (let x = 0; x < 32; x++) { const y = 2 + Math.sin((x / 32) * TAU + t * TAU) * 1.3; p.set(x, y, 0xffffff).set(x, y + 1, 0xffffff); if (noise(x / 4, t * 4, 8) > 0.55) p.set(x, y + 3, 0xffffff); } return p; });
  A.anim('column', 4, (i) => { const p = new Px(36, 32); for (let y = 0; y < 32; y++) { const w = 13 + Math.sin((y / 32) * TAU + i * 1.57) * 2; for (let x = -w; x <= w; x++) { const n = noise((x + 20) / 3, ((y + i * 8) % 32) / 8, 0); if (n > 0.3) p.set(18 + x, y, Math.abs(x) > w - 2 ? 0xffffff : n > 0.62 ? 0xe0fcff : n > 0.45 ? 0x98e0f8 : 0x58bce8); } } return p; });
  A.anim('beam', 3, (i) => { const p = new Px(16, 32), w = [5, 6, 4][i]; for (let y = 0; y < 32; y++) for (let x = -w; x <= w; x++) p.set(8 + x, y, Math.abs(x) < w - 3 ? 0xffffff : Math.abs(x) < w - 1 ? 0xffb0d0 : 0xff4888); return p; });
  A.add('gateB', new Px(26, 10).box(2, 3, 22, 7, STEEL).box(8, 0, 10, 5, RED).outline(O, 0.1)); A.add('gateT', new Px(26, 14).box(2, 0, 22, 8, STEEL).box(8, 7, 10, 5, RED).rect(5, 2, 3, 2, 0x50ffb0).rect(18, 2, 3, 2, 0x50ffb0).outline(O, 0.1));
  A.add('shaft', new Px(18, 40).box(2, 0, 14, 40, STEEL).rect(5, 0, 2, 40, STEEL[0]).rect(11, 0, 2, 40, STEEL[4])); A.add('gantry', new Px(64, 24).box(2, 4, 60, 16, STEEL).box(20, 0, 24, 24, RED).rect(6, 9, 10, 4, 0xffc83c).rect(48, 9, 10, 4, 0xffc83c).outline(O, 0.1));
  A.anim('clump', 4, (i) => { const p = new Px(64, 64), r: Ramp = [0x8c88d0, 0xb8b8e8, 0xe4e4fc, 0xffffff, 0xffffff]; for (let k = 0; k < 8; k++) { const a = k * 0.785 + i; p.ell(32 + Math.cos(a) * 16, 32 + Math.sin(a) * 16, 9 + noise(k + i * 9, 2) * 6, 9 + noise(k, i * 5) * 6, r); } p.ell(32, 32, 20, 20, r, { bias: 0.1 }); return p; });
  A.anim('ring', 4, (i) => { const p = new Px(52, 52); for (let a = 0; a < TAU; a += 0.02) { const k = Math.sin(a * 2 + i * 1.57); for (let q = 0; q < (k > 0.4 ? 3 : 2); q++) p.set(26 + Math.cos(a) * (22 - q), 26 + Math.sin(a) * (22 - q), k > 0.6 ? 0xffffff : k > -0.2 ? 0x90e8ff : 0x3c9cf0); } p.rect(14, 12, 5, 2, 0xffffff).rect(12, 14, 2, 5, 0xffffff); return p; });
  A.anim('wavering', 5, (i) => { const p = new Px(64, 64), r = 8 + i * 5.5; for (let a = 0; a < TAU; a += 0.015) for (let q = 0; q < 4 - i * 0.7; q++) p.set(32 + Math.cos(a) * (r - q), 32 + Math.sin(a) * (r - q), q ? 0xe8fcff : 0xffffff); return p; });
  A.anim('leafy', 2, (i) => new Px(6, 5).ell(3, 2.5, 2.6, i ? 1.2 : 2, GRN)); void GOLD; void PINK; void BLUE;
  // interface: cursor flipper, chevrons, lock, medals, diagonal hatch
  A.anim('cursor', 2, (i) => { const p = new Px(16, 12); p.poly([[1 + i, 1], [13 + i, 6], [1 + i, 11], [4 + i, 6]], GOLD, 0.15); return p.outline(O, 0); });
  A.add('lock', (() => { const p = new Px(16, 18); for (let a = Math.PI; a < TAU; a += 0.1) p.ell(8 + Math.cos(a) * 4, 7 + Math.sin(a) * 4.5, 1.3, 1.3, STEEL); p.box(2, 7, 12, 9, GOLD); p.rect(7, 10, 2, 4, O); return p.outline(O, 0); })());
  const hatch = new Px(32, 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) if ((x + y) % 32 < 16) hatch.set(x, y, 0xffffff); A.add('hatch', hatch);
  A.add('edgeR', (() => { const p = new Px(32, 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 32 - y; x++) p.set(x, y, 0xffffff); return p; })());
  A.add('pearlO', new Px(16, 16).ell(8, 8, 5.4, 5.4, [0x2c3058, 0x3c4270]).outline(O, 0)); A.add('pearlI', new Px(16, 16).ell(8, 8, 5.4, 5.4, [0xd8a0d0, 0xf4c8e4, 0xfff0f8, 0xffffff]).outline(O, 0));
  A.anim('baron', 3, (i) => { const p = new Px(40, 56); baron(p, 18, 30, i); return p.outline(O, 0.05); });
  A.add('spout', new Px(40, 18).box(0, 2, 34, 13, STEEL).box(30, 0, 8, 17, STEEL).rect(6, 7, 14, 2, STEEL[0]).outline(O, 0.1));
}
/** Soft light made of a few hard steps, so glows keep the pixel-art look. Returned as its own texture for additive drawing. */
export function makeGlow(tm: Phaser.Textures.TextureManager) {
  const n = 128, t = tm.createCanvas('glow', n, n)!, im = t.context.createImageData(n, n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const d = Math.hypot(x - 63.5, y - 63.5) / 64, v = Math.max(0, 1 - d), q = Math.floor((v * v * 0.9 + v * 0.1) * 14 + (((x ^ y) & 1) ? 0.25 : -0.05)) / 14, i = (y * n + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.max(0, q) * 255; } t.context.putImageData(im, 0, 0); t.refresh();
  for (const [k, c] of [['fallW', [0x4898e0, 0x78c4f4, 0xb8ecff, 0xffffff]], ['fallL', [0xc83008, 0xf07018, 0xffb838, 0xfff4a0]]] as [string, Ramp][]) { const p = new Px(24, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 24; x++) { const v = noise(x / 2.2, y / 16 + 20, 0) * (y < 32 ? 1 : 1), w = noise(x / 2.2, (y - 64) / 16 + 20), m = v * (1 - y / 64) + w * (y / 64), e = Math.min(x, 23 - x); if (e < 2 && m < 0.5) continue; p.set(x, y, c[Math.max(0, Math.min(3, Math.floor(m * 4.4 - 0.2 + (e < 3 ? 1 : 0))))]); } const cv = tm.createCanvas(k, 24, 64)!; p.toImage(cv.context, 0, 0); cv.refresh(); }
}
