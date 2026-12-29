import { bayer, clamp, hash2, mix, noise } from '../core/util';
import type { Theme } from '../world/themes';
import { Px, Ramp } from './px';
export const CHUNK = 256; const PAD = 44, FULL = CHUNK + PAD * 2;
export interface Fill { pts: [number, number][]; x0: number; x1: number; y0: number; y1: number }
/** Non-zero winding scanline fill, so painting can run on a worker with no canvas. */
function rasterise(fills: Fill[], X0: number, Y0: number): Uint8Array | null {
  const m = new Uint8Array(FULL * FULL); let any = false; const rows: { x: number; w: number }[][] = [];
  for (const f of fills) { if (f.x1 < X0 || f.x0 > X0 + FULL || f.y1 < Y0 || f.y0 > Y0 + FULL) continue; any = true; for (let y = 0; y < FULL; y++) rows[y] = []; const P = f.pts;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) { let [ax, ay] = P[j], [bx, by] = P[i]; if (ay === by) continue; const w = ay < by ? 1 : -1; if (w < 0) { [ax, bx] = [bx, ax]; [ay, by] = [by, ay]; } const a = Math.max(0, Math.ceil(ay - Y0 - 0.5)), b = Math.min(FULL - 1, Math.ceil(by - Y0 - 0.5) - 1), k = (bx - ax) / (by - ay); for (let y = a; y <= b; y++) rows[y].push({ x: ax + (y + 0.5 + Y0 - ay) * k - X0, w }); }
    for (let y = 0; y < FULL; y++) { const r = rows[y]; if (r.length < 2) continue; r.sort((p, q) => p.x - q.x); let w = 0; for (let i = 0; i < r.length - 1; i++) { w += r[i].w; if (w) { const a = Math.max(0, Math.round(r[i].x)), b = Math.min(FULL, Math.round(r[i + 1].x)); if (b > a) m.fill(1, y * FULL + a, y * FULL + b); } } } }
  return any ? m : null;
}
export interface Pool { x0: number; x1: number; y: number; y1: number }
// Cell centres repeat for hundreds of pixels, so they are kept in a small direct-mapped cache.
const ca = new Int32Array(4096).fill(1 << 30), cb = new Int32Array(4096), ch = new Float64Array(4096), cx0 = new Float64Array(4096), cy0 = new Float64Array(4096);
const vor = { d1: 0, d2: 0, id: 0, dx: 0, dy: 0 };
/** Jittered-grid Voronoi: gives hand-cut looking stones, shards and boulders. */
function voronoi(x: number, y: number) {
  const xi = Math.floor(x), yi = Math.floor(y); vor.d1 = vor.d2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const a = xi + i, b = yi + j, s = ((b & 63) << 6) | (a & 63); if (ca[s] !== a || cb[s] !== b) { ca[s] = a; cb[s] = b; const h = hash2(a, b); ch[s] = h; cx0[s] = a + 0.15 + h * 0.7; cy0[s] = b + 0.15 + hash2(b + 77, a) * 0.7; } const dx = x - cx0[s], dy = y - cy0[s], d = dx * dx + dy * dy; if (d < vor.d1) { vor.d2 = vor.d1; vor.d1 = d; vor.id = ch[s]; vor.dx = dx; vor.dy = dy; } else if (d < vor.d2) vor.d2 = d; }
  vor.d1 = Math.sqrt(vor.d1); vor.d2 = Math.sqrt(vor.d2);
}
/** Returns a shade 0..1 for the rock face at a world pixel, or <0 for a glowing detail. */
function rock(T: Theme, x: number, y: number): number {
  switch (T.rockStyle) {
    case 'ice': { voronoi((x + y * 0.42) / 22, y / 46); const e = vor.d2 - vor.d1; if (e < 0.06) return 0.12; const k = 0.42 + vor.id * 0.28 - vor.dy * 0.3 - vor.dx * 0.34; return e < 0.13 && vor.dx < 0 ? 0.95 : k + (Math.abs(((x - y * 0.5) % 37 + 37) % 37 - 6) < 1.4 && vor.id > 0.6 ? 0.25 : 0); }
    case 'sand': { const w = noise(x / 40, y / 30) * 10, l = (y + w) / 13, f = l - Math.floor(l); voronoi(x / 30, Math.floor(l) * 1.7 + 0.5); if (f < 0.09) return 0.08; if (vor.d2 - vor.d1 < 0.07) return 0.15; return 0.8 - f * 0.45 + (hash2(Math.floor(l), Math.floor(vor.id * 99)) - 0.5) * 0.3 + (hash2(x, y) > 0.94 ? -0.2 : 0); }
    case 'boulder': { voronoi(x / 34 + noise(x / 20, y / 20) * 0.3, y / 27); const e = vor.d2 - vor.d1; if (e < 0.07) return 0.06; return 0.58 - vor.dy * 0.55 - vor.dx * 0.4 + (vor.id - 0.5) * 0.2 + (noise(x / 5, y / 4) - 0.5) * 0.28; }
    case 'brick': { const r = Math.floor(y / 12), xx = x + (r & 1) * 13, c = Math.floor(xx / 26), u = xx - c * 26, v = y - r * 12, h = hash2(c, r); if (u < 1 || v < 1) return 0.04; const b = u < 2 || v < 2 ? 0.88 : u > 24 || v > 10 ? 0.24 : 0.46 + (h - 0.5) * 0.35 + (noise(x / 3, y / 3) - 0.5) * 0.18; return h > 0.93 && v > 4 && v < 8 && u > 6 && u < 20 ? -1 : b; }
    case 'panel': { const r = Math.floor(y / 32), xx = x + (r & 1) * 24, c = Math.floor(xx / 48), u = xx - c * 48, v = y - r * 32, h = hash2(c, r); if (u < 1 || v < 1) return 0; if (u < 2 || v < 2) return 0.85; if (u > 46 || v > 30) return 0.14; if ((u === 5 || u === 43) && (v === 5 || v === 27)) return 0.95; if (h > 0.62) { const k = u % 6; return v > 7 && v < 26 && u > 6 && u < 42 ? (k < 2 ? 0.2 : k === 2 ? 0.78 : 0.5) : 0.46; } if (h < 0.1 && v > 12 && v < 15 && u > 10 && u < 38) return -1; return 0.5 - v * 0.006 + (h > 0.3 && Math.abs(u - v - 8) < 2 ? 0.14 : 0); }
    default: { const c = Math.floor(x / 40), r = Math.floor(y / 40), u = x - c * 40, v = y - r * 40, h = hash2(c, r); if (u < 1 || v < 1) return 0; if (u < 2 || v < 2) return 0.7; if (u > 38 || v > 38) return 0.1; if (h > 0.55) { const q = h > 0.78 ? u : v, z = h > 0.78 ? v : u; if (q === 20 && z > 6 && z < 34) return h > 0.88 ? -1 : 0.85; if (Math.abs(q - 20) < 5 && z > 5 && z < 35) return 0.2; } else if (h < 0.24 && u > 8 && u < 32 && v > 8 && v < 32) return v % 5 < 2 ? 0.12 : 0.55; return 0.4 + (hash2(c + 9, r) - 0.5) * 0.2; }
  }
}
/** Paints one 256x256 chunk. Returns null when it would be empty. */
export function paintChunk(T: Theme, cx: number, cy: number, fills: Fill[], cave: ((x: number) => [number, number]) | null, pools: Pool[] = []): Px | null {
  const X0 = cx * CHUNK - PAD, Y0 = cy * CHUNK - PAD, src = rasterise(fills, X0, Y0); if (!src && !cave) return null;
  const N = FULL * FULL, D = new Float32Array(N), U = new Uint8Array(N); if (src) for (let i = 0; i < N; i++) D[i] = src[i] ? 60 : 0;
  const wet = pools.filter((q) => q.x1 > X0 && q.x0 < X0 + FULL && q.y1 > Y0 && q.y < Y0 + FULL);
  for (let y = 1; y < FULL; y++) for (let x = 1; x < FULL - 1; x++) { const i = y * FULL + x; if (D[i]) { D[i] = Math.min(D[i], D[i - 1] + 1, D[i - FULL] + 1, D[i - FULL - 1] + 1.4, D[i - FULL + 1] + 1.4); U[i] = D[i - FULL] ? Math.min(60, U[i - FULL] + 1) : 1; } }
  for (let x = 0; x < FULL; x++) if (D[x]) U[x] = 60; // unknown depth above the padded window
  for (let y = 1; y < FULL; y++) for (let x = 0; x < FULL; x++) { const i = y * FULL + x; if (D[i] && D[i - FULL]) U[i] = Math.min(60, U[i - FULL] + 1); }
  for (let y = FULL - 2; y >= 0; y--) for (let x = FULL - 2; x > 0; x--) { const i = y * FULL + x; if (D[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + FULL] + 1, D[i + FULL + 1] + 1.4, D[i + FULL - 1] + 1.4); }
  const out = new Px(CHUNK, CHUNK); let used = false; const R = T.rock, C = T.cap, rl = R.length, wl = T.wall.length;
  const pick = (r: Ramp, v: number, x: number, y: number, dd = 0.9) => r[clamp(Math.floor(v * r.length + bayer(x, y) * dd), 0, r.length - 1)];
  // Smooth cave noise is sampled every 4 px and interpolated; jagged roof lines depend on x only.
  const G = CHUNK / 4 + 1, gn = new Float32Array(cave ? G * G : 0), top = new Float32Array(cave ? CHUNK : 0), lowA = new Float32Array(cave ? CHUNK : 0);
  if (cave) { for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const x = cx * CHUNK + i * 4, y = cy * CHUNK + j * 4; gn[j * G + i] = noise(x / 74, y / 58) * 0.72 + noise(x / 21, y / 19) * 0.28; } for (let i = 0; i < CHUNK; i++) { const x = cx * CHUNK + i, [a, b] = cave(x); top[i] = a + noise(x / 13, 1) * 26 + noise(x / 4, 2) * 6; lowA[i] = b + 4; } }
  for (let py = 0; py < CHUNK; py++) for (let px = 0; px < CHUNK; px++) {
    const i = (py + PAD) * FULL + px + PAD, x = cx * CHUNK + px, y = cy * CHUNK + py, d = D[i]; let c = -1;
    if (d > 0) {
      const u = U[i], cd = T.capD;
      if (u <= cd + 9) {
        if (T.capStyle === 'snow') { const e = cd - 3 + noise(x / 11, 3) * 9 + (noise(x / 3.2, 9) > 0.62 ? 3 : 0); if (u < e) c = u <= 2 ? C[4] : u > e - 2 ? C[0] : pick(C, 1 - u / e * 0.8, x, y); else if (u < e + 2) c = T.edge; }
        else if (T.capStyle === 'grass') { const k = ((x % 14) + 14) % 14, e = cd - 2 + (k < 7 ? k : 14 - k) * 0.9 + noise(x / 9, 5) * 4; if (u < e) c = u <= 1 ? C[4] : u <= 3 ? C[3] : u > e - 2 ? C[0] : (x * 3 + u) % 5 === 0 ? C[3] : pick(C, 0.72 - u / e * 0.5, x, y); else if (u < e + 2) c = T.edge; }
        else if (T.capStyle === 'deck') { if (u <= cd) { const s = ((x % 48) + 48) % 48; c = u === 1 ? C[3] : u === 2 ? C[2] : u === 5 || u === 6 ? (s < 40 ? (u === 5 ? C[4] : mix(C[4], T.glow, 0.5)) : C[0]) : u === cd ? T.edge : s === 0 ? C[0] : C[1]; } }
        else if (T.capStyle === 'grate') { if (u <= cd) { const s = (((x + u) % 16) + 16) % 16; c = u === 1 ? C[3] : u === 2 ? C[2] : u >= 4 && u <= 7 ? (s < 8 ? C[4] : 0x281418) : u === cd ? T.edge : C[1]; } }
        else if (u <= cd) { const s = ((x % 32) + 32) % 32; c = u === 1 ? C[3] : u === 2 ? C[2] : s === 0 || s === 31 ? C[0] : u === 5 && s > 5 && s < 26 ? C[4] : u === cd ? T.edge : u < 5 ? C[2] : C[1]; }
      }
      if (c < 0) {
        const v = rock(T, x, y);
        if (v < 0) c = T.glow; else { c = d < 1.5 ? T.edge : d < 3 && u > 12 ? pick(R, v + 0.24, x, y, 0.5) : pick(R, v * (1 - clamp((d - 14) / 70, 0, 0.42)), x, y); if (d > 22) c = mix(c, T.deep, clamp((d - 22) / 46, 0, 0.62)); }
        void rl;
      }
    } else if (cave) {
      if (y > top[px] && y < lowA[px]) {
        const gi = px >> 2, gj = py >> 2, u = (px & 3) / 4, v = (py & 3) / 4, q = gj * G + gi, n = (gn[q] * (1 - u) + gn[q + 1] * u) * (1 - v) + (gn[q + G] * (1 - u) + gn[q + G + 1] * u) * v, th = 0.585;
        if (n < th) { const e = th - n; c = e < 0.012 ? T.edge : e < 0.03 ? mix(T.wall[wl - 1], T.rock[2], 0.5) : pick(T.wall, clamp(rock(T, Math.round(x * 0.9) + 500, Math.round(y * 0.9)), 0, 1), x, y, 0.6); if (c >= 0) for (const q of wet) if (x >= q.x0 && x < q.x1 && y > q.y && y < q.y1) c = mix(c, T.liq[0], T.liquid === 'lava' ? 1 : 0.55); }
      }
    }
    if (c >= 0) { out.d[py * CHUNK + px] = c; used = true; }
  }
  return used ? out : null;
}
/** Half of a loop ring. Front half covers Pebble, back half sits behind him. */
export function paintLoop(T: Theme, r: number, front: boolean): Px {
  const W = 20, S = (r + W) * 2 + 2, p = new Px(S, S), m = S / 2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x + 0.5 - m, dy = y + 0.5 - m, d = Math.hypot(dx, dy), u = d - r; if (u < 0 || u > W || (dx < 0) !== front) continue;
    const a = Math.atan2(dy, dx), arc = Math.floor(a * r); let c: number;
    if (u < 2) c = T.cap[4]; else if (u < 6) c = T.cap[3 - (front ? 0 : 1)]; else if (u < 8) c = T.cap[0]; else if (u < 9) c = T.edge; else if (u > W - 1.5) c = T.edge; else if (u > W - 3) c = T.rock[4];
    else { const s = ((arc % 22) + 22) % 22; c = s === 0 ? T.edge : s === 1 ? T.rock[5] : T.rock[clamp(Math.floor(2.6 + (front ? 1 : 0) - (u - 9) / 5 + bayer(x, y)), 0, 5)]; if (s > 8 && s < 14 && u > 11 && u < 15) c = T.glow; }
    p.set(x, y, c);
  }
  return p;
}
export function paintCork(T: Theme, len: number, amp: number): Px {
  const H = amp * 2 + 34, p = new Px(len, H);
  for (let x = 0; x < len; x++) {
    const ph = (x / len) * Math.PI * 2, y = H - 14 - amp * (1 - Math.cos(ph)), k = Math.cos(ph), th = 3 + Math.abs(k) * 9;
    for (let j = 0; j < th; j++) { const top = k > 0, c = j < 2 ? (top ? T.cap[4] : T.rock[4]) : j > th - 2 ? T.edge : x % 16 < 2 ? T.edge : top ? T.cap[clamp(3 - Math.floor(j / 3), 0, 3)] : T.rock[clamp(4 - Math.floor(j / 3), 0, 5)]; p.set(x, Math.round(y + j), c); }
    if (x % 32 === 8) for (let j = Math.round(y + th); j < H; j++) { p.set(x, j, T.rock[1]).set(x + 1, j, T.rock[3]).set(x + 2, j, T.edge); }
  }
  return p;
}
