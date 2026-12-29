import { Px, Pt, Ramp } from './px';
import { Atlas } from './atlas';
import { TAU, lerp } from '../core/util';
/* Pebble's palette: ink-blue plumage, cream front, tangerine feet, scarlet scarf, brass flight goggles. */
const INK: Ramp = [0x121746, 0x1a2464, 0x243886, 0x2f52b0, 0x4478d8, 0x7db4fa];
const CREAM: Ramp = [0x9d9cc8, 0xc9cbe6, 0xeceaf2, 0xfffdf4, 0xffffff];
const ORG: Ramp = [0x9a3412, 0xd4561a, 0xf88c24, 0xffb83c, 0xffe07a];
const RED: Ramp = [0x7c1034, 0xb8183c, 0xe8324a, 0xff6a64];
const BRASS: Ramp = [0x8a4a14, 0xc67f1e, 0xf4bc38, 0xffee9a];
const GLASS: Ramp = [0x0f6f86, 0x1fb4c0, 0x6aeee4, 0xe0fffa];
const TEAL: Ramp = [0x0c4a5c, 0x128294, 0x2cc4c0, 0x9af6e4];
const D = 0x10143a;
type Eye = 'open' | 'half' | 'shut' | 'happy' | 'wide' | 'angry' | 'hurt';
export interface Pose {
  tilt?: number; by?: number; sq?: number; hx?: number; hy?: number; hr?: number; f1?: [number, number, number]; f2?: [number, number, number];
  w1?: number; w2?: number; wl?: number; eye?: Eye; look?: number; beak?: number; crest?: number; front?: boolean; noFeet?: boolean; blurFeet?: number;
}
export const CX = 28, CY = 34, SIZE = 56; // sprite origin matches the physics circle centre
export function drawPebble(o: Pose): Px {
  const p = new Px(SIZE, SIZE), tilt = o.tilt || 0, c = Math.cos(tilt), s = Math.sin(tilt), sq = o.sq || 1;
  const px0 = CX, py0 = CY + (o.by || 0);
  const T = (x: number, y: number): Pt => [px0 + x * c - y * s, py0 + x * s + y * c];
  const foot = (f: [number, number, number], bias: number) => {
    const [x, y, r] = f, X = CX + x, Y = CY + 9 + y, k = Math.cos(r), z = Math.sin(r);
    p.cap(X - 1.5 * k, Y - 1.5 * z, 2.3, X + 3.4 * k, Y + 3.4 * z, 2.1, ORG, bias);
    p.set(X + 5 * k - z, Y + 5 * z + k, ORG[4]).set(X + 2 * k, Y + 2 * z - 2, ORG[4]);
  };
  const wing = (ang: number, sx: number, sy: number, ramp: Ramp, bias: number) => {
    const [x, y] = T(sx, sy), a = ang + tilt, L = o.wl || 10;
    const ex = x - Math.sin(a) * L, ey = y + Math.cos(a) * L, mx = lerp(x, ex, 0.5) - Math.cos(a) * 1.2, my = lerp(y, ey, 0.5) - Math.sin(a) * 1.2;
    p.cap(x, y, 2.8, mx, my, 3.1, ramp, bias); p.cap(mx, my, 3.1, ex, ey, 1.4, ramp, bias);
  };
  // far limbs
  wing(o.w2 ?? 0.3, 3, -5, INK, -0.22);
  if (!o.noFeet && o.f2) foot(o.f2, -0.18);
  // tail
  const tl = T(-7, 6), t2 = T(-13, 8); p.cap(tl[0], tl[1], 3.4, t2[0], t2[1], 1, INK, -0.1);
  // body
  const b = T(0, 0); p.ell(b[0], b[1], 9.3 / Math.sqrt(sq), 11.2 * sq, INK, { rot: tilt });
  const bl = T(3.4, 1.4); p.ell(bl[0], bl[1], 6.3 / Math.sqrt(sq), 9.2 * sq, CREAM, { rot: tilt });
  if (!o.noFeet && o.f1) foot(o.f1, 0.05);
  if (o.blurFeet !== undefined) { // whirling sprint feet
    for (let i = 0; i < 3; i++) { const a = o.blurFeet + (i * TAU) / 3; p.cap(CX + 1 + Math.cos(a) * 7, CY + 8 + Math.sin(a) * 3.6, 2, CX + 1 + Math.cos(a - 0.7) * 7, CY + 8 + Math.sin(a - 0.7) * 3.6, 1.2, ORG, i * 0.08 - 0.1); }
  }
  // head
  const hc = T((o.hx || 0) + 1, -14.6 * sq + (o.hy || 0)), hr = (o.hr || 0), hk = Math.cos(hr), hs = Math.sin(hr);
  const H = (x: number, y: number): Pt => [hc[0] + x * hk - y * hs, hc[1] + x * hs + y * hk];
  // crest: three swept feathers
  const cr = o.crest || 0;
  for (const [i, L, a0] of [[0, 9, 2.62], [1, 10, 2.98], [2, 7, 3.3]] as number[][]) {
    const [x, y] = H(-3 - i * 1.6, -6.5 + i * 3), a = -a0 + cr + hr + TAU; p.cap(x, y, 2.5, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.7, INK, 0.1 - i * 0.06);
  }
  p.ell(hc[0], hc[1], 11, 10, INK, { rot: hr });
  if (o.front) { // facing the player
    p.ell(hc[0] - 3.6, hc[1] + 1, 5.4, 6.4, CREAM).ell(hc[0] + 3.6, hc[1] + 1, 5.4, 6.4, CREAM);
  } else { const f = H(4.2, 1.3); p.ell(f[0], f[1], 6.8, 6.8, CREAM, { rot: hr }); }
  // scarf
  const sc = T(1, -6.8 * sq + (o.hy || 0) * 0.5), sr = tilt * 0.7;
  p.ell(sc[0], sc[1], 8, 2.9, RED, { rot: sr }); p.ell(sc[0] - 6 * Math.cos(sr), sc[1] - 6 * Math.sin(sr) + 0.5, 2.5, 2.3, RED, { bias: 0.1 });
  // eyes
  const eye = (ex: number, ey: number, w: number, near: boolean) => {
    const [x, y] = H(ex, ey), X = Math.round(x), Y = Math.round(y), k = o.eye || 'open', lk = o.look || 0;
    if (k === 'shut') { p.line(X - w, Y + 1, X + w - 1, Y + 1, D); return; }
    if (k === 'happy') { p.set(X - 2, Y + 1, D).set(X - 1, Y, D).set(X, Y - 1, D).set(X + 1, Y, D); if (near) p.set(X + 2, Y + 1, D); return; }
    if (k === 'hurt') { p.set(X - 1, Y - 2, D).set(X, Y - 1, D).set(X + 1, Y, D).set(X, Y + 1, D).set(X - 1, Y + 2, D); return; }
    const H2 = k === 'wide' ? 4.2 : 3.8;
    p.ell(X + 0.5, Y, w + 0.6, H2 + 0.5, [0xdce8ff, 0xffffff, 0xffffff]);
    const pw = k === 'wide' ? 1 : 2; for (let i = 0; i < pw; i++) for (let j = -1; j <= (k === 'wide' ? 0 : 3); j++) p.set(X + lk + i, Y + j - (k === 'wide' ? 0 : 1) + (k === 'half' ? 1 : 0), D);
    if (k !== 'wide') p.set(X + lk, Y - 2 + (k === 'half' ? 2 : 0), 0xffffff);
    if (k === 'half') p.line(X - w, Y - 2, X + w, Y - 2, INK[2]).line(X - w, Y - 1, X + w, Y - 1, D);
    if (k === 'angry') { p.line(X - w, Y - 4, X + w, Y - 2, INK[1]).line(X - w, Y - 3, X + w, Y - 1, D); }
  };
  if (o.front) { eye(-3.6, -0.5, 2, true); eye(3.4, -0.5, 2, true); } else { eye(9, -0.6, 1.3, false); eye(3.8, -0.6, 2.4, true); }
  // beak and blush
  const bk = o.beak || 0;
  if (o.front) { const [x, y] = H(0, 4); p.ell(x, y, 3.2, 2, ORG); if (bk) p.ell(x, y + 2.4, 2.2, 1.6, [0x7c1034, 0xb8183c]); p.set(x - 7, y - 1, 0xffa8b0).set(x - 6, y - 1, 0xffa8b0).set(x + 6, y - 1, 0xffa8b0).set(x + 5, y - 1, 0xffa8b0); } else {
    if (bk) p.poly([H(7, 5), H(14, 6 + bk), H(7, 8 + bk * 0.6)], ORG, -0.25);
    p.poly([H(7.4, 2.4), H(12, 2.8), H(16.4, 5.4), H(8, 6.8)], ORG, 0.1);
    const ck = H(2, 5.6); p.set(ck[0], ck[1], 0xffa8b0).set(ck[0] + 1, ck[1], 0xffa8b0);
  }
  // goggles pushed up on the brow
  const g0 = H(-10.5, -3.6), g1 = H(-1, -7.4); p.line(g0[0], g0[1], g1[0], g1[1], 0x5c2814); p.line(g0[0], g0[1] + 1, g1[0], g1[1] + 1, 0x8a4a14);
  if (o.front) { for (const q of [-3.4, 3.4]) { const l = H(q, -7.4); p.ell(l[0], l[1], 3.4, 2.7, BRASS).ell(l[0], l[1], 2.2, 1.6, GLASS, { bias: 0.1 }); } }
  else { const l2 = H(7, -7.6), l = H(1, -7.8); p.ell(l2[0], l2[1], 2.5, 2.7, BRASS, { rot: hr }).ell(l2[0], l2[1], 1.4, 1.6, GLASS); p.ell(l[0], l[1], 3.9, 3, BRASS, { rot: hr }).ell(l[0], l[1], 2.7, 1.9, GLASS, { bias: 0.12 }); p.set(l[0] - 1, l[1] - 1, 0xffffff); }
  // near flipper
  wing(o.w1 ?? 0.3, -3.5, -5, INK, 0.02);
  return p.outline(D, 0.12);
}
function drawGun(a: number): Px { // "The Popper": a brass-and-teal pressure pistol gripped in the flipper
  const p = new Px(40, 40), c = Math.cos(a), s = Math.sin(a), T = (x: number, y: number): Pt => [20 + x * c - y * s, 20 + x * s + y * c];
  const cp = (x1: number, y1: number, r1: number, x2: number, y2: number, r2: number, r: Ramp, b = 0) => { const A = T(x1, y1), B = T(x2, y2); p.cap(A[0], A[1], r1, B[0], B[1], r2, r, b); };
  cp(-7, 2, 2.8, 1, 2, 2.4, INK, 0.05);
  cp(3, 4, 1.6, 2, 0, 1.6, [0x5c2814, 0x8a4a14, 0xb86c28]);
  cp(2, -2, 2.9, 9, -2, 2.6, TEAL); cp(10, -2, 2.2, 14, -2, 2.9, BRASS); cp(4, -5, 1.2, 8, -5, 1.2, RED, 0.1);
  const m = T(15.6, -2); p.ell(m[0], m[1], 1.3, 1.3, [0x201030]);
  const h = T(6, -3); p.set(h[0], h[1], 0xe0fffa);
  return p.outline(D, 0.12);
}
export function makePebble(A: Atlas) {
  const sin = Math.sin, cos = Math.cos;
  const F1: [number, number, number] = [-2, 0, 0], F2: [number, number, number] = [4, 0, 0];
  const add = (n: string, k: number, f: (t: number, i: number) => Pose) => A.anim('p_' + n, k, (i, t) => drawPebble(f(t, i)));
  add('idle', 8, (t, i) => ({ by: sin(t * TAU) * 0.6, sq: 1 + sin(t * TAU) * 0.025, f1: F1, f2: F2, w1: 0.25 + sin(t * TAU) * 0.08, w2: -0.25, eye: i === 6 ? 'shut' : i === 5 ? 'half' : 'open', crest: sin(t * TAU) * 0.08 }));
  add('look', 6, (t, i) => ({ f1: F1, f2: F2, w1: 0.3, look: i < 3 ? -1 : 1, hx: i < 3 ? -1 : 1, crest: sin(t * TAU) * 0.1, hr: i < 3 ? -0.08 : 0.06, eye: i === 2 ? 'shut' : 'open' }));
  add('wave', 8, (t) => ({ front: true, f1: [-4, 0, 0.3], f2: [3, 0, 0], w1: 2.5 + sin(t * TAU * 2) * 0.35, w2: -0.4, eye: 'happy', beak: 1, by: Math.abs(sin(t * TAU)) * -1 }));
  add('yawn', 8, (t, i) => ({ f1: F1, f2: F2, by: -sin(t * Math.PI), hr: -sin(t * Math.PI) * 0.35, sq: 1 + sin(t * Math.PI) * 0.09, eye: i > 1 && i < 7 ? 'shut' : 'half', beak: i > 1 && i < 6 ? 3 : 0, w1: sin(t * Math.PI) * 1.6, w2: -sin(t * Math.PI) }));
  add('walk', 8, (t) => { const a = t * TAU; return { by: -Math.abs(sin(a)) * 1.6, tilt: 0.06 + sin(a) * 0.07, f1: [cos(a) * 6, Math.min(0, -sin(a) * 4), sin(a) * 0.5], f2: [2 - cos(a) * 6, Math.min(0, sin(a) * 4), -sin(a) * 0.5], w1: 0.3 + cos(a) * 0.6, w2: -0.2 - cos(a) * 0.6, crest: sin(a * 2) * 0.12, hy: sin(a * 2) * 0.5 }; });
  add('run', 8, (t) => { const a = t * TAU; return { by: -1 - Math.abs(sin(a)) * 2, tilt: 0.3, hr: 0.04, f1: [cos(a) * 9, Math.min(0.5, -sin(a) * 6), sin(a) * 0.9], f2: [1 - cos(a) * 9, Math.min(0.5, sin(a) * 6), -sin(a) * 0.9], w1: 0.9 + cos(a) * 1, w2: 0.2 - cos(a), crest: -0.2 + sin(a * 2) * 0.1, eye: 'open', look: 1 }; });
  add('dash', 8, (t) => { const a = t * TAU; return { by: -2 + sin(a * 2) * 0.6, tilt: 0.62, hr: 0.08, hx: 1, noFeet: true, blurFeet: a, w1: 1.15 + sin(a * 2) * 0.12, w2: 0.9, wl: 11, crest: -0.42 + sin(a * 2) * 0.08, eye: 'angry', look: 1 }; });
  add('jump', 4, (t, i) => ({ by: -1, sq: 1.08, tilt: 0.12, f1: [-4, 2, 1.0], f2: [1, 1, 0.8], w1: 2.2 + sin(t * TAU) * 0.3, w2: -1.9, crest: -0.25, eye: i % 4 === 3 ? 'open' : 'open', look: 1, hr: -0.12 }));
  add('fall', 4, (t) => ({ tilt: -0.05, f1: [-4, 1, 0.5], f2: [4, 0, -0.3], w1: 2 + sin(t * TAU) * 0.7, w2: -2 - sin(t * TAU) * 0.7, crest: 0.45, eye: 'wide', hr: 0.1 }));
  add('flap', 4, (t) => ({ by: -1, f1: [-3, 2, 0.9], f2: [2, 2, 0.9], w1: 1.5 + cos(t * TAU) * 1.1, w2: -1.5 - cos(t * TAU) * 1.1, wl: 11, eye: 'angry', beak: 1 }));
  add('slide', 4, (t) => ({ tilt: 1.42, by: 3.6 + (t > 0.4 ? 0.5 : 0), hr: 0.05, hy: -1, hx: -2, noFeet: true, w1: 0.55 + sin(t * TAU) * 0.18, w2: 0.2, wl: 10, crest: -0.35, eye: 'angry', look: 1 }));
  add('charge', 4, (t) => ({ tilt: 1.3, by: 4, hr: -0.06 + sin(t * TAU) * 0.05, hx: -3, hy: -0.5, noFeet: true, blurFeet: undefined, w1: 0.5 + sin(t * TAU) * 1, w2: -0.4 - sin(t * TAU), crest: 0.1 + sin(t * TAU) * 0.2, eye: 'angry', beak: 1, look: 1, sq: 0.93 }));
  add('dive', 2, (t) => ({ tilt: 2.0, by: 1, hr: 0.55, hx: -2, noFeet: true, w1: 0.3 + t, w2: -0.3, wl: 11, crest: -0.4, eye: 'angry' }));
  add('skid', 3, (t) => ({ tilt: -0.42, f1: [3, 0, -0.45], f2: [8, 0, -0.45], w1: 1.7 + t, w2: -1.8, hr: 0.06, crest: 0.55, eye: 'wide', beak: 1.4 }));
  add('duck', 2, (t) => ({ by: 4.5, sq: 0.72, hy: 2.5, f1: [-3, 0, 0], f2: [5, 0, 0], w1: 0.7, w2: -0.7, look: 1, eye: 'open', crest: 0.15 * t }));
  add('up', 2, (t) => ({ f1: F1, f2: F2, hr: -0.42, w1: 0.2, crest: 0.2 * t, look: 1 }));
  add('wall', 2, (t) => ({ tilt: -0.12, f1: [7, -2, -1.2], f2: [7, -7, -1.2], w1: -2.2, w2: -1.4, eye: 'angry', crest: 0.3 + t * 0.2, look: -1 }));
  add('hurt', 2, (t) => ({ tilt: -0.55, by: -1, f1: [5, -1, -0.8], f2: [8, -4, -1], w1: 2 + t * 0.6, w2: -2, eye: 'hurt', beak: 2.6, crest: 0.6 }));
  add('swim', 6, (t) => ({ tilt: 1.32, by: 0.5 + sin(t * TAU) * 0.6, hr: 0, hx: -2, w1: 0.3 + sin(t * TAU) * 1, w2: -0.3 - sin(t * TAU) * 0.9, wl: 11, f1: [-11, -8 + sin(t * TAU) * 3, 0.2], f2: [-11, -6 - sin(t * TAU) * 3, 0.2], crest: -0.3, look: 1 }));
  add('win', 8, (t) => ({ front: true, by: -Math.abs(sin(t * TAU)) * 5, sq: 1 + sin(t * TAU * 2) * 0.05, f1: [-4, -Math.abs(sin(t * TAU)) * 5, 0.4], f2: [3, -Math.abs(sin(t * TAU)) * 5, 0], w1: 2.4 + sin(t * TAU * 2) * 0.3, w2: -2.4 - sin(t * TAU * 2) * 0.3, eye: 'happy', beak: 1.6 }));
  add('edge', 4, (t) => ({ tilt: 0.2 + sin(t * TAU) * 0.22, f1: [-3, 0, 0], f2: [1, 0, 0], w1: 1.6 + sin(t * TAU) * 0.8, w2: -1.6 + sin(t * TAU) * 0.8, eye: 'wide', beak: 1 }));
  add('spin', 8, (t) => ({ tilt: t * TAU, noFeet: false, f1: [-3, 1, 0], f2: [3, 1, 0], sq: 0.86, hy: 3, by: 0, hr: t * TAU, w1: 0.8, w2: -0.8, eye: 'angry' }));
  for (let i = 0; i < 5; i++) A.add('gun' + i, drawGun(((i - 2) * Math.PI) / 4)); // up … down
  const sf = new Px(6, 6); sf.ell(3, 3, 2.6, 2.6, RED); A.add('scarf', sf);
}
