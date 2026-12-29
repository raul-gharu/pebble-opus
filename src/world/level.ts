import { Rng, clamp, lerp } from '../core/util';
import { Chain, PathPt, Terrain } from '../physics/terrain';
import type { Fill } from '../art/terrainPaint';
import { DECOR } from '../art/decor';

export interface Spec { k: string; x: number; y: number; a?: number; b?: number; c?: number; s?: string }
export interface Zone { x: number; y: number; w: number; h: number; fx: number; fy: number; k: string }
export interface Level {
  w: number; act: number; width: number; top: number; bottom: number; terrain: Terrain; fills: Fill[]; ents: Spec[]; waters: { x0: number; x1: number; y: number; y1: number }[]; zones: Zone[];
  loops: { x: number; y: number; r: number }[]; corks: { x: number; y: number; len: number; amp: number }[]; cave: { a: Float32Array; b: Float32Array }; start: [number, number]; goal: number; boss: { x0: number; x1: number; y: number } | null; falls: { x: number; y: number; w: number; h: number }[];
}
/** Which robot fills which role in each world. */
export const ROLES = [
  { ground: 'seal', air: 'gull', gun: 'snowgun', shield: 'walrus', fast: 'seal', water: 'puffer' }, { ground: 'crab', air: 'toucan', gun: 'clam', shield: 'crab', fast: 'crab', water: 'jelly' },
  { ground: 'rat', air: 'drone', gun: 'siren', shield: 'fork', fast: 'rat', water: 'puffer' }, { ground: 'goat', air: 'owl', gun: 'mortar', shield: 'goat', fast: 'yak', water: 'puffer' },
  { ground: 'beetle', air: 'welder', gun: 'kiln', shield: 'press', fast: 'beetle', water: 'puffer' }, { ground: 'sentry', air: 'orb', gun: 'laser', shield: 'lancer', fast: 'hunter', water: 'puffer' },
] as const;
export type Role = keyof (typeof ROLES)[0];

/** Draws a terrain surface from left to right, then closes it into a solid landmass. */
export class Pen {
  pts: PathPt[]; fill: [number, number][]; ice = false; x0: number; y0: number; loops: { x: number; r: number }[] = [];
  constructor(public x: number, public y: number) { this.pts = [[x, y]]; this.fill = [[x, y]]; this.x0 = x; this.y0 = y; }
  to(x: number, y: number) { if (this.ice) this.pts[this.pts.length - 1][2] = (this.pts[this.pts.length - 1][2] || 0) | 4; this.pts.push([x, y]); this.fill.push([x, y]); this.x = x; this.y = y; return this; }
  flat(d: number) { return this.to(this.x + d, this.y); }
  /** Smooth S-curve. */
  slope(dx: number, dy: number) { const { x, y } = this, n = Math.max(6, Math.ceil(Math.max(dx, Math.abs(dy)) / 13)); for (let i = 1; i <= n; i++) { const t = i / n; this.to(x + dx * t, y + dy * (0.5 - 0.5 * Math.cos(t * Math.PI))); } return this; }
  /** Ski-jump: flat at the start, steepest at the lip. */
  kick(dx: number, h: number) { const { x, y } = this, n = Math.ceil(dx / 12); for (let i = 1; i <= n; i++) { const t = i / n; this.to(x + dx * t, y - h * t * t); } return this; }
  wall(dy: number) { return this.to(this.x, this.y + dy); }
  loop(r: number) {
    const { x, y } = this, n = 44; const l = this.pts[this.pts.length - 1]; l[2] = 1; this.loops.push({ x, r });
    for (let i = 1; i <= n; i++) { const a = (i / n) * Math.PI * 2; this.pts.push([x + r * Math.sin(a), y - r + r * Math.cos(a), 1]); } return this;
  }
  at(x: number) { const f = this.fill; if (x <= f[0][0]) return f[0][1]; for (let i = 1; i < f.length; i++) if (f[i][0] >= x && f[i][0] > f[i - 1][0]) return lerp(f[i - 1][1], f[i][1], (x - f[i - 1][0]) / (f[i][0] - f[i - 1][0])); return this.y; }
}

export class Builder {
  main: Pen; bed: Pen; split = false; R: Rng; ents: Spec[] = []; waters: Level['waters'] = []; zones: Zone[] = []; loops: Level['loops'] = []; corks: Level['corks'] = []; falls: Level['falls'] = [];
  t = new Terrain(); fills: Fill[] = []; mains: Pen[] = []; tops: { p: Pen; cave: boolean }[] = []; hangs: [number, number][] = []; caves: { x0: number; x1: number; top: (x: number) => number; bot: Pen }[] = []; boss: Level['boss'] = null; goal = 0; pearls = 0; checks = 0;
  private sx = 0; private sy = 0; private depth = 0; startAt: [number, number];
  constructor(public w: number, public act: number) { this.R = new Rng(w * 71 + act * 13 + 5); this.main = this.bed = new Pen(-400, 1700); this.main.wall(-400); this.main.to(0, 1300); this.main.flat(160); this.startAt = [120, 1300 - 14]; this.mains.push(this.main); }
  get x() { return this.main.x; } get y() { return this.main.y; }
  add(k: string, x: number, y: number, o: Partial<Spec> = {}) { this.ents.push({ k, x, y, ...o }); return this; }
  /** Surface height of the main route at x. */
  at(x: number) { for (const p of this.mains) if (x >= p.x0 - 1 && x <= p.x + 1) return p.at(x); let b = this.mains[0]; for (const p of this.mains) if (p.x <= x) b = p; return b.y; }
  on(k: string, x: number, o: Partial<Spec> = {}) { return this.add(k, x, this.at(x), o); }
  foe(r: Role, x: number, o: Partial<Spec> = {}, p: Pen | null = null) { const n = ROLES[this.w][r], y = p ? p.at(x) : this.at(x); return this.add('foe', x, r === 'air' ? y - 74 : y, { s: n, ...o }); }
  row(x0: number, x1: number, h = 22, p: Pen | null = null, step = 26) { for (let x = x0; x <= x1; x += step) this.add('fish', x, (p ? p.at(x) : this.at(x)) - h); return this; }
  arc(x: number, y: number, w: number, h: number, n = 7) { for (let i = 0; i < n; i++) { const t = i / (n - 1); this.add('fish', x + w * t, y - h * 4 * t * (1 - t)); } return this; }
  pearl(x: number, y: number) { this.pearls++; return this.add('pearl', x, y); }

  // ------------------------------------------------ closing shapes into solids
  private solid(p: Pen, tail: [number, number][], cave: boolean) {
    const poly = [...p.fill, ...tail], xs = poly.map((q) => q[0]), ys = poly.map((q) => q[1]);
    this.fills.push({ pts: poly, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) });
    this.t.add(new Chain([...p.pts, ...(tail as PathPt[])], { closed: true })); this.tops.push({ p, cave });
    for (const l of p.loops) this.loops.push({ x: l.x, y: p.at(l.x), r: l.r });
  }
  /** Finish a floating landmass with a craggy underside. */
  close(p: Pen, th: number, flush = false) {
    const tail: [number, number][] = [], W = p.x - p.x0; const n = Math.max(2, Math.round(W / 46));
    tail.push([p.x - (this.w === 2 || this.w > 3 ? 0 : 7), p.y + th * 0.55]);
    for (let i = n - 1; i >= 1; i--) { const x = p.x0 + (W * i) / n, e = Math.sin((i / n) * Math.PI), y = p.at(x) + th * (this.w === 2 || this.w > 3 ? 1 : 0.62 + 0.5 * e + this.R.r(-0.1, 0.14)); tail.push([x, y]); if (i % 2) this.hangs.push([x, y]); }
    tail.push([p.x0 + (flush || this.w === 2 || this.w > 3 ? 0 : 7), p.y0 + th * (flush ? 1 : 0.55)]);
    this.solid(p, tail, false);
  }
  // ------------------------------------------------ route forks
  /** The ground falls away into a cavern while the main route carries on overhead. */
  fork(depth = 270) { this.sx = this.x; this.sy = this.y; this.depth = depth; this.bed.wall(depth); this.split = true; this.main = new Pen(this.sx, this.sy); (this.main as any).flush = true; this.mains.push(this.main); return this.flat(130); }
  /** Break in the main route. Falling through leads to the lower route, never to a pit. */
  hole(w: number, dy = 0) { if (!this.split) throw new Error('hole outside fork'); this.close(this.main, 84, !!(this.main as any).flush); const { x, y } = this.main; if (this.w === 0 || this.w === 1 || this.w === 3 || this.w === 4) this.falls.push({ x: x - 26, y: y + 6, w: 24, h: this.depth + 20 }); this.main = new Pen(x + w, y + dy); this.mains.push(this.main); return this; }
  join(low: LowFn[]) {
    const x1 = this.x, y1 = this.y, W = x1 - this.sx, n = low.length, dy = y1 + this.depth - this.bed.y, xs = this.sx, sy = this.sy; this.close(this.main, 84, !!(this.main as any).flush);
    const mids = this.mains.slice(), g = this.w === 1 ? 150 : 128; const lead = 90; this.bed.flat(lead);
    for (let i = 0; i < n; i++) { const sw = (W - lead) / n; const X0 = this.bed.x; low[i](this, this.bed, sw * (dy ? 0.78 : 1), i); if (dy) { this.bed.slope(Math.max(20, X0 + sw - this.bed.x), dy / n); } else if (this.bed.x < X0 + sw) this.bed.flat(X0 + sw - this.bed.x); }
    this.bed.flat(Math.max(4, x1 + g - this.bed.x)); this.add('spring', x1 + g * 0.55, this.bed.y, { s: 'R', a: -90, b: 1.2 });
    for (let i = 0; i < 5; i++) this.add('fish', x1 + g * 0.55, this.bed.y - 70 - i * 34);
    const top = (x: number) => { for (const p of mids) if (x >= p.x0 && x <= p.x) return p.at(x) + 30; return sy + ((y1 - sy) * (x - xs)) / W + 26; };
    this.caves.push({ x0: xs, x1: x1 + g, top, bot: this.bed });
    this.bed.wall(y1 - this.bed.y); this.main = this.bed; this.split = false; return this.flat(150);
  }
  /** Floating high road between two x positions, always clear of whatever is beneath. */
  sky(x0: number, x1: number, h = 172, o: { loop?: number; gap?: number; len?: number; entry?: 'spring' | 'none'; pearl?: boolean } = {}) {
    const len = o.len || 340, gap = o.gap || 104; let x = x0, i = 0, py = 0; if (o.entry !== 'none') { this.on('spring', x0 - 44, { s: 'R', a: -90, b: 1.5 }); }
    const lps = [...this.loops, ...this.mains.flatMap((p) => p.loops.map((l) => ({ x: l.x, y: p.at(l.x), r: l.r })))];
    while (x + len * 0.6 < x1) {
      const L = Math.min(len * this.R.r(0.85, 1.2), x1 - x); let y = 1e9; for (let q = x - 30; q <= x + L + 30; q += 20) { let c = this.at(q) - h; for (const l of lps) if (Math.abs(q - l.x) < l.r + 40) c = Math.min(c, l.y - l.r * 2 - 74); y = Math.min(y, c); }
      if (py) y = clamp(y, py - 74, py + 150); for (let q = x - 20; q <= x + L + 20; q += 20) for (const l of lps) if (Math.abs(q - l.x) < l.r + 30) y = Math.min(y, l.y - l.r * 2 - 70);
      const p = new Pen(x, y), k = (i + this.w) % 4; if (this.w === 0 || this.w === 3) p.ice = i % 2 === 1;
      if (k === 0) p.flat(L * 0.3).slope(L * 0.35, 16).slope(L * 0.35, -20); else if (k === 1) p.flat(L * 0.5).kick(L * 0.5, 34); else if (k === 2) p.slope(L * 0.5, -22).slope(L * 0.5, 22); else p.flat(L * 0.35).slope(L * 0.4, 26).flat(L * 0.25);
      p.ice = false; if (o.loop && i === 1) { p.flat(70).loop(o.loop).flat(150); this.add('boost', p.x - 260, p.at(p.x - 260), { a: 1 }); }
      this.close(p, 42); this.row(x + 40, p.x - 40, 20, p); if (i % 3 === 1) this.add('foe', x + L * 0.6, p.at(x + L * 0.6) - 66, { s: ROLES[this.w].air }); if (i % 3 === 2) this.add('foe', x + L * 0.7, p.at(x + L * 0.7), { s: ROLES[this.w].gun });
      if (i === 0) this.add('boost', x + 70, p.at(x + 70), { a: 1 }); if (i === 2) this.add('pod', x + L * 0.5, p.at(x + L * 0.5), { s: this.R.pick(['turbo', 'star', 'lance']) });
      if (this.R.next() > 0.5 && i) this.arc(x - gap + 6, y - 8, gap - 12, 26, 5); py = p.y; x = p.x + gap; i++; if (o.pearl && x + len * 0.6 >= x1) this.pearl(p.x - 70, p.at(p.x - 70) - 34);
    }
    return this;
  }
  // ------------------------------------------------ main-route set pieces
  flat(d: number) { this.main.flat(d); return this; }
  slope(dx: number, dy: number) { this.main.slope(dx, dy); return this; }
  hills(n: number, amp: number, len = 210) { for (let i = 0; i < n; i++) { const x = this.x; this.slope(len, i & 1 ? amp : -amp); this.row(x + 50, x + len - 40, 20); } if (n & 1) this.slope(len, amp); return this; }
  /** Long downhill followed by a rise: the core speed-building phrase. */
  valley(dx: number, dy: number, back = 0.6, ice = false) { const x = this.x; if (ice) this.main.ice = true; this.slope(dx, dy); this.main.ice = false; this.flat(60); this.row(x + 50, x + dx, 22, null, 34); if (back) this.slope(dx * 0.7, -dy * back); return this; }
  loop(r = 78, n = 1) { for (let i = 0; i < n; i++) { this.flat(90); if (!i) this.on('boost', this.x - 60, { a: 1 }); this.flat(r + 26); const { x, y } = this; this.main.loop(r); for (let a = 0; a < 10; a++) this.add('fish', x + Math.sin((a / 10) * 6.283) * (r - 24), y - r + Math.cos((a / 10) * 6.283) * (r - 24)); this.flat(r + 56); } return this; }
  /** Spiral over open air. Lose your nerve (or your speed) and you drop off it. */
  cork(len = 340, amp = 34) {
    const inFork = this.split; if (!inFork) this.fork(210); this.flat(110); this.on('boost', this.x - 80, { a: 1 }); const { x, y } = this; this.hole(len); this.corks.push({ x, y, len, amp }); const pts: PathPt[] = []; for (let i = 0; i <= 40; i++) pts.push([x + (len * i) / 40, y - amp * (1 - Math.cos((i / 40) * Math.PI * 2)), 2]); this.t.add(new Chain(pts, { oneWay: true }));
    for (let i = 1; i < 12; i++) this.add('fish', x + (len * i) / 12, y - amp * (1 - Math.cos((i / 12) * Math.PI * 2)) - 24); this.flat(180); if (!inFork) this.join([L.rest, L.foes]); return this;
  }
  /** Ski-jump and a trail of fish drawn along the arc of a well-timed leap. */
  jump(h = 54, back = 0) { this.on('boost', this.x + 40, { a: 1 }); this.flat(90); const x = this.x, y = this.y; this.main.kick(150, h); const lip = this.y; this.main.wall(h - back); this.arc(this.x + 30, lip - 40, 330, 60, 9); void x; void y; return this.flat(240); }
  halfpipe(w = 420, d = 110) { const x = this.x; this.slope(w * 0.4, d); this.flat(w * 0.2); this.slope(w * 0.4, -d); this.row(x + 60, x + w - 60, 20); if (this.w === 2) { this.add('bumper', x + w * 0.3, this.at(x + w * 0.3) - 92).add('bumper', x + w * 0.5, this.at(x + w * 0.5) - 110).add('bumper', x + w * 0.7, this.at(x + w * 0.7) - 92); } return this; }
  /** Basin of water (or lava) with stepping stones above and treasure below. */
  pool(w = 620, d = 210, o: { cur?: boolean; pearl?: boolean } = {}) {
    if (this.split) throw new Error('pool in fork'); const x = this.x, y = this.y, lava = this.w >= 4;
    if (lava) { this.bed.wall(74); this.bed.flat(w); this.bed.wall(-74); this.waters.push({ x0: x, x1: x + w, y: y + 34, y1: y + 80 }); const n = Math.max(2, Math.floor(w / 150)); for (let i = 0; i < n; i++) { const px = x + (w * (i + 0.5)) / n; this.add('plat', px, y - 6 - (i % 2) * 18, { a: i % 2 ? 0 : 34, b: 0, c: i * 40, s: '96' }); if (i) this.add('lavaball', px - w / n / 2, y + 40, { a: i * 45 }); } this.arc(x + 20, y - 40, w - 40, 30, 12); }
    else {
      this.bed.slope(110, d); this.bed.flat(w - 220); const by = this.bed.y; this.bed.slope(110, -d); this.waters.push({ x0: x, x1: x + w, y: y + 26, y1: y + d + 40 }); const n = Math.floor(w / 190);
      for (let i = 0; i < n; i++) this.add('plat', x + (w * (i + 0.5)) / n, y + 6, { a: 0, b: i & 1 ? 16 : 0, c: i * 50, s: '64' }); this.row(x + 130, x + w - 130, 26); for (let i = 0; i < 3; i++) this.add('foe', x + w * (0.3 + i * 0.2), by - 60 - (i % 2) * 50, { s: ROLES[this.w].water });
      if (o.cur) this.zones.push({ x: x + 90, y: by - 90, w: w - 200, h: 86, fx: 0.42, fy: 0, k: 'cur' }); if (o.pearl) this.pearl(x + w * 0.5, by - 24); this.add('geyser', x + w - 130, by, { a: d - 6 }); this.zones.push({ x: x + w - 158, y: y + 10, w: 56, h: d - 20, fx: 0.06, fy: -0.5, k: 'gey' });
    }
    return this.flat(80);
  }
  /** Solid mass overhead: a fast tunnel below and a second road on its roof. */
  tunnel(w = 520, o: { wall?: boolean; pearl?: boolean; foes?: boolean } = {}) {
    const x = this.x, y = this.y; this.flat(w); const p = new Pen(x + 60, y - 150); p.flat(w * 0.35).slope(w * 0.2, -18).slope(w * 0.2, 18).flat(w * 0.25 - 100);
    const tail: [number, number][] = [[p.x, y - 72], [p.x0, y - 72]]; for (let q = p.x - 60; q > p.x0 + 40; q -= 90) this.hangs.push([q, y - 72]); this.solid(p, tail, false); this.caves.push({ x0: x + 60, x1: p.x, top: () => y - 110, bot: this.main });
    this.on('spring', x + 26, { s: 'Y', a: -90, b: 1 }); this.row(x + 90, x + w - 90, 20); this.row(x + 110, p.x - 40, 20, p); this.on('boost', x + 100, { a: 1 }); if (o.wall) for (let i = 0; i < 2; i++) this.add('block', x + w * 0.6, y - 32 - i * 32 + 16).add('block', x + w * 0.6 + 32, y - 32 - i * 32 + 16);
    if (this.w === 0 || this.w === 3) for (let i = 0; i < 4; i++) this.add('icicle', x + w * (0.25 + i * 0.15), y - 70); if (o.pearl) this.pearl(p.x - 50, p.at(p.x - 50) - 30); this.add('pod', x + w * 0.45, p.at(x + w * 0.45), { s: this.R.pick(['shield', 'scatter', 'ricochet', 'heart']) }); if (o.foes !== false) this.foe('ground', x + w * 0.75).foe('air', x + w * 0.5, {}, p); return this.flat(90);
  }
  /** Climb: a cliff with a wall-jump shaft, plus a spring so nobody has to stop. */
  cliff(h = 190, pearl = false) {
    this.flat(120); const x = this.x, y = this.y; const p = new Pen(x - 116, y - h + 24); p.flat(34); this.solid(p, [[p.x, y - 62], [p.x0, y - 62]], false); for (let i = 0; i < 6; i++) this.add('fish', x - 40, y - 30 - i * (h / 6));
    this.on('spring', x - 22, { s: 'R', a: -90, b: 0.6 }); if (pearl) this.pearl(p.x0 + 17, y - h - 14); this.main.wall(-h); return this.flat(150);
  }
  bridge(n = 9) { const inF = this.split; if (!inF) this.fork(230); const { x, y } = this; this.hole(n * 24); for (let i = 0; i < n; i++) this.add('plank', x + 12 + i * 24, y, { a: i }); this.row(x + 14, x + n * 24 - 14, 24); this.flat(140); if (!inF) this.join([L.rest, L.foes]); return this; }
  lifts(n = 3, dy = 0) { const { x, y } = this, g = 130; this.hole(n * g + 60, dy); for (let i = 0; i < n; i++) { const t = (i + 0.7) / (n + 0.4); if (this.w === 2 || this.w === 5) this.add('blink', x + (n * g + 60) * t, y + dy * t - 4, { a: i * 45, s: '64' }); else this.add('plat', x + (n * g + 60) * t, y + dy * t, { a: i & 1 ? 0 : 26, b: i & 1 ? 34 : 0, c: i * 60, s: '64' }); this.arc(x + (n * g + 60) * t - 26, y + dy * t - 24, 52, 10, 3); } return this.flat(120); }
  /** Each world's signature trick. */
  gimmick(w = 520) {
    const x = this.x, y = this.y;
    if (this.w === 0) { this.main.ice = true; this.slope(w * 0.5, 130); this.flat(40); this.slope(w * 0.2, -26); this.main.ice = false; this.row(x + 40, this.x - 20, 20); this.falls.push({ x: x + w * 0.2, y: y - 260, w: 64, h: 330 }); this.flat(100); }
    else if (this.w === 1) { this.flat(w); for (let i = 0; i < 3; i++) { const q = x + w * (0.2 + i * 0.28); this.add('geyser', q, y, { a: 200 }); this.zones.push({ x: q - 26, y: y - 210, w: 52, h: 210, fx: 0.05, fy: -0.62, k: 'gey' }); for (let j = 0; j < 4; j++) this.add('fish', q, y - 60 - j * 36); } }
    else if (this.w === 2) { this.flat(w); for (let i = 0; i < 4; i++) this.add('bumper', x + w * (0.15 + i * 0.22), y - 60 - (i % 2) * 56); this.on('boost', x + 40, { a: 1 }); this.row(x + 60, x + w - 60, 20); this.add('blink', x + w * 0.4, y - 128, { a: 0, s: '96' }).add('blink', x + w * 0.7, y - 150, { a: 50, s: '96' }); this.add('pod', x + w * 0.7, y - 150, { s: 'magnet' }); }
    else if (this.w === 3) { this.zones.push({ x: x + 90, y: y - 240, w: 130, h: 240, fx: 0.04, fy: -0.5, k: 'wind' }); this.add('fan', x + 155, y, {}); this.flat(260); const p = new Pen(x + 250, y - 210); p.flat(w * 0.6); this.close(p, 46); this.row(x + 270, p.x - 30, 20, p); this.add('foe', p.x - 60, p.y, { s: 'goat' }); this.slope(w * 0.4, 40); this.slope(w * 0.3, -40); }
    else if (this.w === 4) { const dir = 1; for (let i = 0; i < Math.floor(w / 32); i++) this.add('conv', x + i * 32 + 16, y, { a: dir }); this.flat(w); for (let i = 0; i < 3; i++) this.add('crusher', x + w * (0.25 + i * 0.27), y - 190, { a: 130, c: i * 38 }); this.zones.push({ x, y: y - 14, w, h: 14, fx: 0.12, fy: 0, k: 'conv' }); this.row(x + 30, x + w - 30, 22, null, 44); }
    else { this.flat(w); for (let i = 0; i < 3; i++) this.add('gate', x + w * (0.2 + i * 0.28), y, { a: 120, c: i * 40 }); this.zones.push({ x: x + w - 60, y: y - 260, w: 64, h: 260, fx: 0.05, fy: -0.5, k: 'grav' }); this.row(x + 40, x + w - 80, 22, null, 40); for (let j = 0; j < 5; j++) this.add('fish', x + w - 28, y - 60 - j * 38); const p = new Pen(x + w + 10, y - 230); p.flat(230); this.close(p, 40); this.row(p.x0 + 30, p.x - 20, 20, p); this.add('pod', p.x - 60, p.y, { s: 'star' }); this.flat(240); }
    return this.flat(60);
  }
  check() { this.flat(90); this.checks++; this.on('check', this.x - 45); return this; }
  pod(s: string) { this.flat(70); return this.on('pod', this.x - 35, { s }); }
  crates(n = 3) { const x = this.x; this.flat(n * 28 + 60); for (let i = 0; i < n; i++) { this.add('crate', x + 40 + i * 28, this.y - 13); if (i > 0 && i < n - 1) this.add('crate', x + 40 + i * 28, this.y - 39); } return this; }
  spikes(n = 2) { this.flat(80); for (let i = 0; i < n; i++) this.on('spike', this.x - 30 + i * 32); return this.flat(60 + n * 32); }
  /** Avalanche chase over a long descent. */
  chase(w = 2200, dy = 700) { const x = this.x; this.flat(100); let i = 0; while (this.x < x + w) { this.slope(300, dy * 300 / w * 1.25); this.slope(120, -dy * 300 / w * 0.25); if (i % 3 === 1) this.on('spike', this.x - 20); if (i % 3 === 2) this.foe('ground', this.x - 60); this.row(this.x - 380, this.x - 80, 22, null, 38); i++; } this.on('avalanche', x + 60, { a: this.x + 100 }); return this.flat(260); }
  /** Second half of the act, scripted in acts.ts. */
  ext: ((b: Builder) => void) | null = null; private more() { const f = this.ext; this.ext = null; if (f) { this.flat(90); f(this); } }
  finish() { this.more(); this.flat(620); this.goal = this.x - 300; this.on('goal', this.goal); return this.end(); }
  arena() { this.more(); this.check(); this.flat(260); this.on('pod', this.x - 150, { s: 'heart' }); this.on('pod', this.x - 100, { s: 'lance' }); const x0 = this.x, y = this.y; if (this.w === 1) { this.flat(120); this.bed.slope(60, 70); this.bed.flat(260); this.bed.slope(60, -70); this.waters.push({ x0: x0 + 120, x1: x0 + 500, y: y + 22, y1: y + 90 }); for (const q of [200, 310, 420]) this.add('plat', x0 + q, y - 24 - (q === 310 ? 44 : 0), { b: 10, c: q, s: '64' }); this.flat(120); } else if (this.w === 4) { this.flat(150); this.bed.wall(70); this.bed.flat(320); this.bed.wall(-70); this.waters.push({ x0: x0 + 150, x1: x0 + 470, y: y + 30, y1: y + 78 }); for (const q of [205, 310, 415]) this.add('plat', x0 + q, y - 8, { b: 12, c: q, s: '96' }); this.flat(150); } else this.flat(620); this.boss = { x0, x1: x0 + 620, y }; this.goal = x0 + 310; return this.end(); }
  private end() { this.flat(700); return this; }

  build(): Level {
    const maxY = this.bed.fill.reduce((m, q) => Math.max(m, q[1]), 0) + 360, W = this.bed.x - 420; this.solid(this.bed, [[this.bed.x, maxY + 200], [-400, maxY + 200]], false);
    const n = Math.ceil((W + 900) / 32), a = new Float32Array(n).fill(1e7), b = new Float32Array(n).fill(0); for (const c of this.caves) for (let i = 0; i < n; i++) { const x = i * 32; if (x > c.x0 - 8 && x < c.x1 + 8) { a[i] = Math.min(a[i], c.top(clamp(x, c.x0, c.x1))); b[i] = c.bot.at(x) + 30; } }
    this.dress(a, b); const top = Math.min(...this.fills.map((f) => f.y0)) - 420; this.ents.sort((p, q) => p.x - q.x);
    return { w: this.w, act: this.act, width: W, top, bottom: maxY, terrain: this.t, fills: this.fills, ents: this.ents, waters: this.waters, zones: this.zones, loops: this.loops, corks: this.corks, cave: { a, b }, start: this.startAt, goal: this.goal, boss: this.boss, falls: this.falls };
  }
  /** Scatter scenery with rules: big pieces need sky, hanging pieces need a ceiling, nothing blocks a loop. */
  private dress(ca: Float32Array, cb: Float32Array) {
    const D = DECOR[this.w], R = this.R, bag = (f: (d: (typeof D)[0]) => boolean) => D.filter(f).flatMap((d) => Array(d.w || 1).fill(d) as typeof D), big = bag((d) => !!d.big), small = bag((d) => !d.big && !d.hang && !d.front), front = bag((d) => !!d.front), hang = bag((d) => !!d.hang);
    const busy = (x: number, y: number, r: number) => this.loops.some((l) => Math.abs(l.x - x) < l.r + 40) || this.ents.some((e) => (e.k === 'spring' || e.k === 'check' || e.k === 'goal' || e.k === 'pod' || e.k === 'spike' || e.k === 'geyser') && Math.abs(e.x - x) < r && Math.abs(e.y - y) < 60), wet = (x: number, y: number) => this.waters.some((w) => x > w.x0 && x < w.x1 && y > w.y);
    for (const { p } of this.tops) for (let x = p.x0 + 26; x < p.x - 26; x += R.r(34, 96)) { const y = p.at(x), s = Math.abs(p.at(x + 12) - p.at(x - 12)) / 24, i = clamp(Math.floor(x / 32), 0, ca.length - 1), cave = y > ca[i] + 40 && y < cb[i] + 40, w = wet(x, y - 10); if (s > 0.75 || x < 40) continue; const d = w ? (this.w === 1 ? R.pick(D.filter((q) => ['coralA', 'coralB', 'weed', 'shell'].includes(q.n))) : null) : !cave && s < 0.35 && R.next() > 0.55 ? R.pick(big) : R.next() > 0.45 ? R.pick(small) : R.pick(front); if (!d) continue; if (busy(x, y, d.big ? 54 : 34)) continue; this.add('decor', x, y + (s > 0.2 ? 6 : 3), { s: d.n, a: d.front ? 1 : 0, b: R.next() > 0.5 ? 1 : 0 }); if (d.big) x += 46; }
    for (const [x, y] of this.hangs) if (R.next() > 0.35) this.add('decor', x, y - 5, { s: R.pick(hang).n, a: 2 });
  }
}
type LowFn = (b: Builder, p: Pen, w: number, i: number) => void;
/** Lower-route chambers: slower, denser, and where most secrets live. */
export const L: Record<string, LowFn> = {
  rest: (b, p, w) => { const x = p.x; p.flat(w); b.row(x + 30, x + w - 30, 20, p, 34); },
  foes: (b, p, w) => { const x = p.x; p.slope(w * 0.3, 20).flat(w * 0.4).slope(w * 0.3, -20); b.foe('ground', x + w * 0.45, {}, p).foe('gun', x + w * 0.8, {}, p).foe('air', x + w * 0.6, {}, p); b.row(x + 30, x + w - 40, 20, p, 40); },
  guard: (b, p, w) => { const x = p.x; p.flat(w); b.foe('shield', x + w * 0.6, {}, p); b.add('crate', x + w * 0.3, p.y - 13).add('crate', x + w * 0.3 + 26, p.y - 13).add('crate', x + w * 0.3 + 13, p.y - 39); b.add('pod', x + w * 0.85, p.y, { s: b.R.pick(['heart', 'scatter', 'ricochet', 'lance']) }); },
  pearl: (b, p, w) => { const x = p.x, y = p.y; p.flat(w); for (let j = 0; j < 3; j++) { b.add('block', x + w * 0.35, y - 16 - j * 32); b.add('block', x + w * 0.75, y - 16 - j * 32); } b.pearl(x + w * 0.55, y - 26); const q = new Pen(x + w * 0.35 - 16, y - 142); q.flat(w * 0.4 + 32); (b as any).solid(q, [[q.x, y - 96], [q.x0, y - 96]], false); b.foe('ground', x + w * 0.9, {}, p); },
  water: (b, p, w) => { const x = p.x, y = p.y; if (b.w >= 4) { p.wall(60).flat(w * 0.8).wall(-60); b.waters.push({ x0: x, x1: x + w * 0.8, y: y + 26, y1: y + 64 }); const n = Math.max(2, Math.round((w * 0.8) / 130)); for (let i = 0; i < n; i++) b.add('plat', x + w * 0.8 * ((i + 0.5) / n), y - 8, { b: i & 1 ? 14 : 0, c: i * 40, s: '64' }); b.add('lavaball', x + w * 0.4, y + 30, { a: 20 }); p.flat(w * 0.2); return; } p.slope(w * 0.25, 120).flat(w * 0.3).slope(w * 0.25, -120).flat(w * 0.2); b.waters.push({ x0: x, x1: x + w * 0.8, y: y + 22, y1: y + 150 }); b.add('foe', x + w * 0.4, y + 80, { s: ROLES[b.w].water }); b.row(x + w * 0.2, x + w * 0.6, 24, p); },
  spikes: (b, p, w) => { const x = p.x; p.flat(w); for (const t of [0.35, 0.7]) b.add('spike', x + w * t, p.y).add('spike', x + w * t + 32, p.y); b.add('plat', x + w * 0.5, p.y - 60, { a: 40, s: '64' }); b.arc(x + w * 0.3, p.y - 30, w * 0.18, 40, 5).arc(x + w * 0.65, p.y - 30, w * 0.18, 40, 5); b.foe('air', x + w * 0.52, {}, p); },
  ice: (b, p, w) => { const x = p.x; p.ice = true; p.slope(w * 0.5, 60).slope(w * 0.5, -60); p.ice = false; b.row(x + 30, x + w - 30, 20, p); b.add('boost', x + 30, p.at(x + 30), { a: 1 }); if (b.w === 0 || b.w === 3) for (let i = 0; i < 3; i++) b.add('icicle', x + w * (0.3 + i * 0.2), p.y - 150); },
  bump: (b, p, w) => { const x = p.x; p.flat(w); for (let i = 0; i < 3; i++) b.add('bumper', x + w * (0.25 + i * 0.25), p.y - 62 - (i % 2) * 40); b.foe('ground', x + w * 0.5, {}, p); b.row(x + 40, x + w - 40, 20, p, 32); },
};
