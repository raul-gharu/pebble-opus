import { wrapAng } from '../core/util';
/** One directed terrain edge. The solid side is on the right of travel; (nx,ny) points into open air. */
export interface Seg { x1: number; y1: number; x2: number; y2: number; tx: number; ty: number; nx: number; ny: number; len: number; ang: number; ch: Chain; i: number; curve: boolean; f: number }
export interface ChainOpt { closed?: boolean; oneWay?: boolean; ice?: boolean; conv?: number }
export type PathPt = [number, number, number?]; // third value: 1 = loop / curve that may be run upside down, 2 = corkscrew, 4 = ice
export class Chain {
  segs: Seg[] = []; closed: boolean; oneWay: boolean; ice: boolean; conv: number;
  constructor(public pts: PathPt[], o: ChainOpt = {}) {
    this.closed = !!o.closed; this.oneWay = !!o.oneWay; this.ice = !!o.ice; this.conv = o.conv || 0;
    const n = pts.length, m = this.closed ? n : n - 1;
    for (let i = 0; i < m; i++) {
      const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy); if (len < 0.01) continue;
      const tx = dx / len, ty = dy / len;
      this.segs.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], tx, ty, nx: ty, ny: -tx, len, ang: Math.atan2(dy, dx), ch: this, i: this.segs.length, f: a[2] || 0, curve: !!((b[2] || 0) & 1) && !!((a[2] || 0) & 1) });
    }
  }
  flag(i: number) { return this.segs[i]?.f || 0; }
  next(i: number, d: number) { const n = this.segs.length, j = i + d; return this.closed ? (j + n) % n : j >= 0 && j < n ? j : -1; }
}
export const segTurn = (a: Seg, b: Seg) => wrapAng(b.ang - a.ang);
const CELL = 64;
/** Spatial hash of terrain edges. Collision cost depends on what is nearby, not on level size. */
export class Terrain {
  chains: Chain[] = []; private grid = new Map<number, Seg[]>(); private stamp = 0; private seen = new Map<Seg, number>();
  add(c: Chain) {
    this.chains.push(c);
    for (const s of c.segs) {
      const x0 = Math.floor((Math.min(s.x1, s.x2) - 2) / CELL), x1 = Math.floor((Math.max(s.x1, s.x2) + 2) / CELL), y0 = Math.floor((Math.min(s.y1, s.y2) - 2) / CELL), y1 = Math.floor((Math.max(s.y1, s.y2) + 2) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x * 4096 + y; let g = this.grid.get(k); if (!g) this.grid.set(k, (g = [])); g.push(s); }
    }
    return c;
  }
  near(x: number, y: number, r: number, f: (s: Seg) => void) {
    const st = ++this.stamp;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) {
      const g = this.grid.get(i * 4096 + j); if (g) for (const s of g) if (this.seen.get(s) !== st) { this.seen.set(s, st); f(s); }
    }
  }
  /** First floor under (x,y) within d pixels, or null. */
  floorBelow(x: number, y: number, d = 400): { y: number; seg: Seg } | null {
    let best: { y: number; seg: Seg } | null = null;
    for (let yy = y; yy <= y + d + CELL; yy += CELL) {
      const g = this.grid.get(Math.floor(x / CELL) * 4096 + Math.floor(yy / CELL)); if (!g) continue;
      for (const s of g) if (s.ny < -0.3 && !s.curve && x >= s.x1 && x <= s.x2) { const fy = s.y1 + ((x - s.x1) / (s.x2 - s.x1)) * (s.y2 - s.y1); if (fy >= y - 1 && fy <= y + d && (!best || fy < best.y)) best = { y: fy, seg: s }; }
      if (best) return best;
    }
    return best;
  }
  /** Does the line from a to b cross solid ground? Used by bullets. Returns the hit point. */
  ray(x1: number, y1: number, x2: number, y2: number): { x: number; y: number; seg: Seg } | null {
    let bt = 2, bs: Seg | null = null; const dx = x2 - x1, dy = y2 - y1, m = Math.hypot(dx, dy) / 2 + 4;
    this.near((x1 + x2) / 2, (y1 + y2) / 2, m, (s) => {
      if (s.ch.oneWay || s.curve || dx * s.nx + dy * s.ny >= 0) return;
      const ex = s.x2 - s.x1, ey = s.y2 - s.y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-6) return;
      const t = ((s.x1 - x1) * ey - (s.y1 - y1) * ex) / den, u = ((s.x1 - x1) * dy - (s.y1 - y1) * dx) / den;
      if (t >= 0 && t <= 1 && u >= -0.01 && u <= 1.01 && t < bt) { bt = t; bs = s; }
    });
    return bs ? { x: x1 + dx * bt, y: y1 + dy * bt, seg: bs } : null;
  }
}
/** A moving or breakable solid rectangle. */
export interface Box { x: number; y: number; w: number; h: number; dx: number; dy: number; oneWay?: boolean; gone?: boolean; conv?: number; ice?: boolean; onLand?: () => void; onBash?: (speed: number, sliding: boolean) => boolean }
