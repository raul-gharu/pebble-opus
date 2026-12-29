import { bayer, clamp, mix } from '../core/util';
/** A ramp is a list of colours from shadow to highlight. */
export type Ramp = number[];
export type Pt = [number, number];
const LX = -0.46, LY = -0.68, LZ = 0.57;
interface EllOpt { rot?: number; clip?: (x: number, y: number) => boolean; bias?: number; dith?: number }

/** Tiny software rasteriser: shapes are lit, quantised to a hand-picked ramp and written as hard pixels. */
export class Px {
  d: Int32Array;
  constructor(public w: number, public h: number) { this.d = new Int32Array(w * h).fill(-1); }
  set(x: number, y: number, c: number) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; return this; }
  get(x: number, y: number) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : -1; }
  private shade(ramp: Ramp, l: number, x: number, y: number, bias = 0, dith = 0.35) {
    return ramp[clamp(Math.floor((l * 0.5 + 0.5 + bias) * ramp.length + bayer(x, y) * dith), 0, ramp.length - 1)];
  }
  ell(cx: number, cy: number, rx: number, ry: number, ramp: Ramp, o: EllOpt = {}) {
    const m = Math.ceil(Math.max(rx, ry)) + 1, c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
    for (let y = Math.floor(cy - m); y <= cy + m; y++) for (let x = Math.floor(cx - m); x <= cx + m; x++) {
      const px = x + 0.5 - cx, py = y + 0.5 - cy, u = (px * c + py * s) / rx, v = (-px * s + py * c) / ry, q = u * u + v * v;
      if (q > 1 || (o.clip && !o.clip(x, y))) continue;
      const nx = u * c - v * s, ny = u * s + v * c, nz = Math.sqrt(1 - q);
      this.set(x, y, this.shade(ramp, nx * LX + ny * LY + nz * LZ, x, y, o.bias, o.dith));
    }
    return this;
  }
  cap(x1: number, y1: number, r1: number, x2: number, y2: number, r2: number, ramp: Ramp, bias = 0) {
    const R = Math.max(r1, r2) + 1, dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(y1, y2) - R); y <= Math.max(y1, y2) + R; y++) for (let x = Math.floor(Math.min(x1, x2) - R); x <= Math.max(x1, x2) + R; x++) {
      const px = x + 0.5 - x1, py = y + 0.5 - y1, t = clamp((px * dx + py * dy) / L, 0, 1), r = r1 + (r2 - r1) * t, ex = (px - dx * t) / r, ey = (py - dy * t) / r, q = ex * ex + ey * ey;
      if (q <= 1) this.set(x, y, this.shade(ramp, ex * LX + ey * LY + Math.sqrt(1 - q) * LZ, x, y, bias));
    }
    return this;
  }
  /** Filled polygon with a directional gradient across its bounds. */
  poly(p: Pt[], ramp: Ramp, bias = 0, gx = 0.35, gy = 0.65) {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of p) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) {
      let ins = false; const X = x + 0.5, Y = y + 0.5;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > Y !== p[j][1] > Y && X < ((p[j][0] - p[i][0]) * (Y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) ins = !ins;
      if (ins) this.set(x, y, this.shade(ramp, 0.8 - 1.6 * (gx * (X - x0) / (x1 - x0 + 1) + gy * (Y - y0) / (y1 - y0 + 1)), x, y, bias, 0.6));
    }
    return this;
  }
  /** Bevelled panel. */
  box(x: number, y: number, w: number, h: number, ramp: Ramp) {
    const n = ramp.length;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      let c = ramp[clamp(Math.floor(n * (0.68 - 0.36 * j / h) + bayer(x + i, y + j) * 0.7), 0, n - 1)];
      if (j === 0 || i === 0) c = ramp[n - 1]; if (j === h - 1 || i === w - 1) c = ramp[0];
      this.set(x + i, y + j, c);
    }
    return this;
  }
  rect(x: number, y: number, w: number, h: number, c: number) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  line(x1: number, y1: number, x2: number, y2: number, c: number) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))));
    for (let i = 0; i <= n; i++) this.set(Math.floor(x1 + ((x2 - x1) * i) / n), Math.floor(y1 + ((y2 - y1) * i) / n), c);
    return this;
  }
  /** Selective outline: tinted by the neighbouring pixel rather than flat black. */
  outline(c = 0x10142c, tint = 0.25) {
    const o = this.d.slice(), g = (x: number, y: number) => (x < 0 || y < 0 || x >= this.w || y >= this.h ? -1 : o[y * this.w + x]);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (g(x, y) < 0) {
      const n = [g(x, y + 1), g(x + 1, y), g(x - 1, y), g(x, y - 1)].find((v) => v >= 0);
      if (n !== undefined) this.d[y * this.w + x] = mix(c, n, tint);
    }
    return this;
  }
  blit(s: Px, ox: number, oy: number, flip = false) { for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const c = s.d[y * s.w + (flip ? s.w - 1 - x : x)]; if (c >= 0) this.set(ox + x, oy + y, c); } return this; }
  rows(x: number, y: number, rows: string[], pal: Record<string, number>) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch] !== undefined) this.set(x + i, y + j, pal[ch]); })); return this; }
  /** Scale2x: enlarges while rounding the stair-steps, for chunky logo lettering. */
  scale2x() {
    const o = new Px(this.w * 2, this.h * 2);
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      const p = this.get(x, y), a = this.get(x, y - 1), b = this.get(x + 1, y), c = this.get(x - 1, y), d = this.get(x, y + 1);
      const X = x * 2, Y = y * 2;
      o.set(X, Y, c === a && c !== d && a !== b ? a : p); o.set(X + 1, Y, a === b && a !== c && b !== d ? b : p);
      o.set(X, Y + 1, d === c && d !== b && c !== a ? c : p); o.set(X + 1, Y + 1, b === d && b !== a && d !== c ? d : p);
    }
    return o;
  }
  toImage(ctx: CanvasRenderingContext2D, x: number, y: number, alpha = 255) {
    const im = ctx.createImageData(this.w, this.h), a = im.data;
    for (let i = 0; i < this.d.length; i++) { const c = this.d[i]; if (c >= 0) { a[i * 4] = c >> 16; a[i * 4 + 1] = (c >> 8) & 255; a[i * 4 + 2] = c & 255; a[i * 4 + 3] = alpha; } }
    ctx.putImageData(im, x, y);
  }
}
