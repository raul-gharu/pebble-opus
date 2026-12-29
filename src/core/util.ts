export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const TAU = Math.PI * 2;
export const wrapAng = (a: number) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
export const lerpAng = (a: number, b: number, t: number) => a + wrapAng(b - a) * t;
export const approach = (v: number, to: number, d: number) => (v < to ? Math.min(v + d, to) : Math.max(v - d, to));

/** Deterministic random source: the same seed always gives the same level dressing. */
export class Rng {
  constructor(private s: number) {}
  next() { this.s = (this.s + 0x6d2b79f5) | 0; let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  r(a: number, b: number) { return a + (b - a) * this.next(); }
  i(a: number, b: number) { return Math.floor(this.r(a, b + 1)); }
  pick<T>(a: T[]): T { return a[Math.floor(this.next() * a.length)]; }
}
export const hash2 = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth value noise in 0..1. Pass px to make it tile horizontally. */
export const noise = (x: number, y: number, px = 0) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), m = (n: number) => (px ? ((n % px) + px) % px : n);
  const a = hash2(m(xi), yi), b = hash2(m(xi + 1), yi), c = hash2(m(xi), yi + 1), d = hash2(m(xi + 1), yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
export const mix = (a: number, b: number, t: number) => {
  const r = lerp((a >> 16) & 255, (b >> 16) & 255, t), g = lerp((a >> 8) & 255, (b >> 8) & 255, t), l = lerp(a & 255, b & 255, t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(l);
};
const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
/** 4x4 Bayer ordered dither threshold in -0.5..0.5 */
export const bayer = (x: number, y: number) => B4[(y & 3) * 4 + (x & 3)] / 16 - 0.47;
export const fmtTime = (f: number) => { const cs = Math.floor((f * 100) / 60); const m = Math.floor(cs / 6000), s = Math.floor(cs / 100) % 60; return `${m}:${String(s).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`; };
