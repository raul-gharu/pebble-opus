import { Rng, approach, clamp } from '../core/util';
import type { Pad } from '../core/input';
import { K, Player, PWorld } from '../physics/player';
import type { Box } from '../physics/terrain';
import type { Level, Spec } from '../world/level';
import { Boss } from './boss';
import { foeInit, foeStep, SHIELDED } from './foes';

/** A live game object. Specs from the level become these on load; everything stays in one flat, reusable shape. */
export interface Ent { k: string; s: string; x: number; y: number; ox: number; oy: number; x0: number; y0: number; a: number; b: number; c: number; t: number; st: number; hp: number; face: number; vx: number; vy: number; dead: boolean; flash: number; box: Box | null; seed: number }
export interface Shot { x: number; y: number; ox: number; oy: number; vx: number; vy: number; s: string; t: number; dmg: number; pierce: boolean; bounce: number; hits: Ent[] }
export interface EShot { x: number; y: number; ox: number; oy: number; vx: number; vy: number; g: number; s: string; t: number; r: number }
export interface Fx { n: string; x: number; y: number; v: number; s?: string }
export type Mode = 'play' | 'dying' | 'win';
const AWAKE = 760, W2 = 14;

/** The whole game minus pictures and sound. Runs at exactly 60 steps a second, anywhere, including headless tests. */
export class Sim implements PWorld {
  t; boxes: Box[] = []; p: Player; ents: Ent[] = []; near: Ent[] = []; shots: Shot[] = []; eshots: EShot[] = []; fx: Fx[] = []; R: Rng; boss: Boss | null = null;
  tick = 0; time = 0; mode: Mode = 'play'; modeT = 0; hp = 4; fish = 0; fishTotal = 0; pearls = 0; score = 0; deaths = 0; flow = 0; flowT = 0; flowBest = 0; kills = 0; topSpeed = 0;
  inv = 0; shield = false; star = 0; magnet = 0; weapon = 'pop'; ammo = 0; cd = 0; aim = 2; aimA = 0; muzzle = 0; respawn: [number, number]; aval: { x: number; on: boolean; slow: number } | null = null; bossLock = false; god = false; hitstop = 0; checksHit = 0; bank = 0; private lo = 0; private hi = 0; pearlIds: number[] = [];
  constructor(public L: Level) {
    this.t = L.terrain; this.R = new Rng(L.w * 9 + L.act + 1); this.p = new Player(this); this.respawn = L.start; this.p.place(L.start[0], L.start[1]); this.ents = L.ents.filter((e) => e.k !== 'decor').map((e, i) => this.make(e, i)); this.fishTotal = this.ents.filter((e) => e.k === 'fish').length;
    if (L.boss) this.boss = new Boss(this, L.boss);
  }
  private make(e: Spec, i: number): Ent {
    const o: Ent = { k: e.k, s: e.s || '', x: e.x, y: e.y, ox: e.x, oy: e.y, x0: e.x, y0: e.y, a: e.a || 0, b: e.b || 0, c: e.c || 0, t: 0, st: 0, hp: 1, face: -1, vx: 0, vy: 0, dead: false, flash: 0, box: null, seed: i };
    const box = (w: number, h: number, dy: number, one: boolean): Box => (o.box = { x: o.x - w / 2, y: o.y + dy, w, h, dx: 0, dy: 0, oneWay: one });
    if (o.k === 'plat' || o.k === 'blink') box(+o.s || 64, 14, 0, true); else if (o.k === 'plank') { const b = box(24, 10, 0, true); b.onLand = () => { if (!o.st) { o.st = 1; o.t = 0; } }; }
    else if (o.k === 'crate' || o.k === 'block') { const n = o.k === 'crate' ? 13 : 16, b = box(n * 2, n * 2, -n, false); o.hp = o.k === 'crate' ? 1 : 3; b.onBash = (v, sl) => { if (o.dead) return true; if (this.star || v > (o.k === 'crate' ? (sl ? 2 : 5.5) : sl ? 4.5 : 8)) { this.smash(o); return true; } return false; }; }
    else if (o.k === 'foe') foeInit(o);
    return o;
  }
  // -------------------------------------------------- PWorld
  water(x: number, y: number) { if (this.L.w >= 4) return false; for (const w of this.L.waters) if (x > w.x0 && x < w.x1 && y > w.y && y < w.y1) return true; return false; }
  force(x: number, y: number): [number, number] | null { let fx = 0, fy = 0, any = false; for (const z of this.L.zones) if (x > z.x && x < z.x + z.w && y > z.y && y < z.y + z.h) { if (z.k === 'conv' && !this.p.ground) continue; fx += z.fx; fy += z.fy; any = true; } const m = this.boss?.pull(x, y); if (m) { fx += m; any = true; } return any ? [fx, fy] : null; }
  ev(n: string, v = 0) { this.emit(n, this.p.x, this.p.y, v); if (n === 'walljump') this.addFlow(1); }
  emit(n: string, x: number, y: number, v = 0, s?: string) { this.fx.push({ n, x, y, v, s }); }
  // -------------------------------------------------- scoring
  get mult() { return 1 + Math.min(7, Math.floor(this.flow / 3)); }
  addFlow(n: number) { this.flow = Math.min(24, this.flow + n); this.flowT = 200; this.flowBest = Math.max(this.flowBest, this.mult); }
  points(n: number, x: number, y: number) { const v = n * this.mult; this.score += v; if (n >= 50) this.emit('pts', x, y, v); }
  // -------------------------------------------------- main step
  step(i: Pad) {
    this.fx.length = 0; if (this.hitstop > 0) { this.hitstop--; return; } this.tick++; this.modeT++; const p = this.p;
    if (this.mode === 'play' && p.control) this.time++;
    if (this.tick % 8 === 1 || this.near.length === 0) this.wake();
    if (this.inv) this.inv--; if (this.star) this.star--; if (this.magnet) this.magnet--; if (this.cd) this.cd--; if (this.muzzle) this.muzzle--;
    if (this.flowT > 0) { if (p.speed < 7 || this.tick & 1) this.flowT--; } else if (this.flow > 0 && this.tick % 14 === 0) this.flow--;
    for (const e of this.near) if (e.box && !e.dead) this.moveBox(e);
    if (this.star && this.mode === 'play') p.turbo = Math.max(p.turbo, 2);
    p.step(i); this.topSpeed = Math.max(this.topSpeed, p.speed);
    if (this.mode === 'play') { this.bounds(); this.fire(i); this.touch(i); this.hazards(); } else if (this.mode === 'dying' && this.modeT > 80) this.revive();
    for (const e of this.near) if (e.k === 'foe' && !e.dead) foeStep(this, e);
    this.boss?.step(); this.stepShots(); this.avalanche();
  }
  private wake() {
    const x = this.p.x, E = this.ents; while (this.lo < E.length && E[this.lo].x0 < x - AWAKE) this.lo++; while (this.lo > 0 && E[this.lo - 1].x0 >= x - AWAKE) this.lo--; while (this.hi < E.length && E[this.hi].x0 < x + AWAKE) this.hi++; while (this.hi > 0 && E[this.hi - 1].x0 >= x + AWAKE) this.hi--;
    this.near = []; this.boxes = []; for (let i = this.lo; i < this.hi; i++) { const e = E[i]; if (e.dead) continue; this.near.push(e); if (e.box) this.boxes.push(e.box); } if (this.boss) this.boxes.push(...this.boss.boxes);
  }
  private moveBox(e: Ent) {
    const b = e.box!; e.ox = e.x; e.oy = e.y;
    if (e.k === 'plat') { const a = (this.tick + e.c) * 0.021; e.x = e.x0 + e.a * Math.sin(a); e.y = e.y0 + e.b * Math.sin(a); b.dx = e.x - e.ox; b.dy = e.y - e.oy; b.x = e.x - b.w / 2; b.y = e.y; }
    else if (e.k === 'blink') { const c = (this.tick + e.a) % 190, on = c < 140; e.st = c > 112 && on ? 2 : on ? 0 : 1; b.gone = !on; }
    else if (e.k === 'plank' && e.st) { e.t++; if (e.t < 34) { e.y = e.y0 + Math.min(4, e.t * 0.6); if (e.t === 26) this.emit('crumble', e.x, e.y); } else if (e.t < 230) { b.gone = true; e.vy += 0.2; e.y += e.vy; } else { e.st = 0; e.vy = 0; e.y = e.oy = e.y0; b.gone = false; } b.dy = b.gone ? 0 : e.y - e.oy; b.y = e.y; }
  }
  private bounds() { const p = this.p, L = this.L; if (p.x < 40) { p.x = 40; p.vx = Math.max(0, p.vx); if (p.seg) p.t += 1; p.gsp = Math.max(0, p.gsp); } if (p.y > L.bottom + 60) { this.hurt(p.x, true); if (this.mode === 'play') this.warp(); }
    if (this.bossLock && L.boss) { const { x0, x1 } = L.boss, a = x0 + 14, b = x1 - 14; if (p.x < a || p.x > b) { const d = p.x < a ? a - p.x : b - p.x; p.x += d; if (p.ground && p.seg) p.t = clamp(p.t + d, 0, p.seg.len); if (p.gsp * d < 0) p.gsp = 0; if (p.vx * d < 0) p.vx = 0; } } }
  warp() { this.p.place(this.respawn[0], this.respawn[1] - 4); this.inv = 90; this.emit('warp', this.p.x, this.p.y); }
  private revive() { this.mode = 'play'; this.hp = 4; this.deaths++; this.flow = 0; this.eshots.length = 0; this.shots.length = 0; if (this.aval) this.aval = null; if (this.boss && !this.boss.dead) { this.boss.reset(); this.bossLock = false; } for (const e of this.ents) if (e.k === 'avalanche') e.st = 0; this.warp(); }
  // -------------------------------------------------- shooting
  private fire(i: Pad) {
    const p = this.p; if (i.aimx || i.aimy) { this.aimA = Math.round(Math.atan2(i.aimy, i.aimx) / (Math.PI / 4)) * (Math.PI / 4); }
    else { const down = i.y > 0 && !p.ground, up = i.y < 0, side = Math.abs(i.x) > 0.3 || (!up && !down); const f = p.st === 'wall' ? -p.face : p.face; this.aimA = Math.atan2(up ? -1 : down ? 1 : 0, side ? f : 0); }
    const dy = Math.sin(this.aimA); this.aim = clamp(Math.round((Math.atan2(dy, Math.abs(Math.cos(this.aimA))) / Math.PI) * 4) + 2, 0, 4);
    if (!i.shoot || this.cd || p.st === 'hurt' || !p.control) return; const w = this.ammo > 0 ? this.weapon : 'pop', fast = p.speed > 8, a = this.aimA, c = Math.cos(a), s = Math.sin(a), mx = p.x + c * 17, my = p.y - 2 + s * 17;
    const sh = (ang: number, sp: number, spr: string, dmg: number, o: Partial<Shot> = {}) => { if (this.shots.length < 60) this.shots.push({ x: mx, y: my, ox: mx, oy: my, vx: Math.cos(ang) * sp + p.vx * 0.55, vy: Math.sin(ang) * sp + p.vy * 0.2, s: spr, t: 62, dmg: dmg + (fast ? 1 : 0), pierce: false, bounce: 0, hits: [], ...o }); };
    if (w === 'scatter') { for (const d of [-0.26, -0.09, 0.09, 0.26]) sh(a + d, 9.5, 'b_scatter', 1, { t: 24 }); this.cd = 14; } else if (w === 'lance') { sh(a, 15, 'b_lance', 2, { pierce: true }); this.cd = 11; } else if (w === 'ricochet') { sh(a, 9.5, 'b_ricochet', 1, { bounce: 4, t: 110 }); this.cd = 8; } else { sh(a, 11.5, fast ? 'b_fast' : 'b_pop', 1); this.cd = 9; }
    if (this.ammo > 0 && --this.ammo === 0) { this.weapon = 'pop'; this.emit('empty', p.x, p.y); } this.muzzle = 5; this.emit('shoot', mx, my, a, w);
    if (!p.ground && p.st !== 'dive') { const k = w === 'scatter' ? 1.1 : 0.34; p.vx -= c * k * 0.6; if (s > 0.5) p.vy = Math.max(p.vy - s * k * 2.1, -5); else p.vy -= s * k * 0.4; }
  }
  private stepShots() {
    for (let k = this.shots.length - 1; k >= 0; k--) {
      const b = this.shots[k]; b.ox = b.x; b.oy = b.y; let nx = b.x + b.vx, ny = b.y + b.vy, end = --b.t <= 0; const h = this.t.ray(b.x, b.y, nx, ny);
      if (h) { nx = h.x; ny = h.y; if (b.bounce-- > 0) { const d = b.vx * h.seg.nx + b.vy * h.seg.ny; b.vx -= 2 * d * h.seg.nx; b.vy -= 2 * d * h.seg.ny; nx += h.seg.nx; ny += h.seg.ny; this.emit('ping', nx, ny); } else { end = true; this.emit('spark', nx, ny); } }
      const x0 = Math.min(b.x, nx) - 4, x1 = Math.max(b.x, nx) + 4, y0 = Math.min(b.y, ny) - 4, y1 = Math.max(b.y, ny) + 4; b.x = nx; b.y = ny;
      for (const e of this.near) { if (e.dead) continue; const f = e.k === 'foe', q = f ? 15 : e.k === 'crate' ? 13 : e.k === 'block' ? 16 : e.k === 'pod' ? 13 : e.k === 'icicle' && e.st < 2 ? 10 : 0; if (!q) continue; const cy = f && this.foot(e) ? e.y - 17 : e.k === 'pod' ? e.y - 16 : e.y; if (e.x + q < x0 || e.x - q > x1 || cy + q + (f ? 3 : 0) < y0 || cy - q > y1 || b.hits.includes(e)) continue;
        if (f && SHIELDED.has(e.s) && b.vx * e.face < 0 && Math.abs(b.vx) > 2 && !b.pierce) { this.emit('clank', e.x + e.face * 18, b.y); end = true; break; }
        b.hits.push(e); if (f) this.hitFoe(e, b.dmg, b.vx, b.y); else if (e.k === 'pod') this.pod(e); else if (e.k === 'icicle') { e.st = 1; e.t = 20; } else { e.hp -= b.dmg; e.flash = 5; if (e.hp <= 0) this.smash(e); else this.emit('spark', b.x, b.y); } if (!b.pierce) { end = true; break; } }
      if (!end && this.boss?.hitBy(x0, y0, x1, y1, b.dmg)) { this.emit('hitspark', b.x, b.y); end = !b.pierce; if (b.pierce) b.t = Math.min(b.t, 3); }
      if (!end) for (let j = this.eshots.length - 1; j >= 0; j--) { const q = this.eshots[j]; if (q.g && q.x > x0 - q.r && q.x < x1 + q.r && q.y > y0 - q.r && q.y < y1 + q.r) { this.eshots.splice(j, 1); this.emit('boomS', q.x, q.y); this.points(50, q.x, q.y); this.addFlow(1); end = true; break; } }
      if (end) this.shots.splice(k, 1);
    }
    const p = this.p;
    for (let k = this.eshots.length - 1; k >= 0; k--) { const b = this.eshots[k]; b.ox = b.x; b.oy = b.y; b.vy += b.g; const h = b.s === 'beam' ? null : this.t.ray(b.x, b.y, b.x + b.vx, b.y + b.vy); b.x += b.vx; b.y += b.vy; if (this.mode === 'play' && Math.hypot(b.x - p.x, b.y - p.y) < b.r + 8) { this.eshots.splice(k, 1); this.emit('hitspark', b.x, b.y); this.hurt(b.x); continue; } if (h || --b.t <= 0) { this.eshots.splice(k, 1); this.emit(b.s === 'snowball' ? 'snowburst' : 'spark', b.x, b.y); } }
  }
  eshot(x: number, y: number, vx: number, vy: number, s = 'eb', g = 0, t = 170, r = 5) { if (this.eshots.length < 70) this.eshots.push({ x, y, ox: x, oy: y, vx, vy, g, s, t, r }); }
  foot(e: Ent) { return e.b === 0; }
  hitFoe(e: Ent, dmg: number, vx: number, _y: number) {
    e.hp -= dmg; e.flash = 6; if (e.hp > 0) { e.vx += Math.sign(vx) * 1.1; this.emit('hitspark', e.x, this.foot(e) ? e.y - 16 : e.y); return; }
    e.dead = true; this.kills++; const y = this.foot(e) ? e.y - 16 : e.y; this.addFlow(this.p.speed > 8 ? 3 : 2); this.points(100, e.x, y); this.emit('boom', e.x, y, 0, e.s); if (this.p.speed > 9 || !this.p.ground) this.hitstop = 1;
  }
  smash(e: Ent) { if (e.dead) return; e.dead = true; if (e.box) e.box.gone = true; this.emit('crate', e.x, e.y, 0, e.k); this.points(e.k === 'crate' ? 20 : 30, e.x, e.y); this.addFlow(1); if (e.k === 'crate' && this.R.next() > 0.4) { this.bank++; this.gain(3); } }
  private gain(n: number) { const f = this.fish; this.fish += n; if (Math.floor(f / 50) < Math.floor(this.fish / 50) && this.hp < 4) { this.hp++; this.emit('heal', this.p.x, this.p.y); } }
  // -------------------------------------------------- touching things
  private touch(i: Pad) {
    const p = this.p, px = p.x, py = p.y;
    for (const e of this.near) {
      if (e.dead) continue; if (e.flash) e.flash--; const dx = px - e.x, dy = py - e.y, adx = Math.abs(dx);
      switch (e.k) {
        case 'fish': if (e.st) { e.ox = e.x; e.oy = e.y; const d = Math.hypot(dx, dy) || 1, v = Math.min(16, 4 + e.st++ * 0.4); e.x += (dx / d) * Math.min(v, d); e.y += (dy / d) * Math.min(v, d); } else if (this.magnet && adx < 120 && Math.abs(dy) < 120) e.st = 1; if (adx < 19 && Math.abs(dy) < 21 || this.swept(e.x, e.y, 19)) { e.dead = true; this.gain(1); this.score += 10 * this.mult; this.flowT = Math.max(this.flowT, 90); this.emit('fish', e.x, e.y); } break;
        case 'pearl': if (adx < 24 && Math.abs(dy) < 26) { e.dead = true; this.pearls++; this.points(1000, e.x, e.y); this.addFlow(3); this.emit('pearl', e.x, e.y); } break;
        case 'pod': if (adx < 23 && Math.abs(dy + 15) < 25) this.pod(e); break;
        case 'spring': if (e.t) e.t--; if (!e.t && adx < 22 && dy > -34 && dy < 8 && (p.vy >= -0.5 || p.ground)) { e.t = 24; const R = e.s === 'R'; const v = p.vx; p.launch(clamp(Math.abs(v) > 1 ? v : e.b, -7, 7), R ? -13 : -10, 40); p.slide = false; this.addFlow(1); this.emit('spring', e.x, e.y - 12); } break;
        case 'boost': if (e.t) e.t--; if (p.ground && !e.t && adx < 28 && Math.abs(dy + K.R) < 16) { const d = e.a < 0 ? -1 : 1; p.gsp = d * Math.max(p.gsp * d, 10.6); p.face = d; e.t = 24; if (p.st === 'charge') { p.st = 'slide'; p.slideHold = 10; } this.addFlow(1); this.emit('boost', e.x, e.y - 8); } break;
        case 'bumper': if (e.t) e.t--; { const d = Math.hypot(dx, dy); if (d < 30) { const a = Math.atan2(dy, dx); const vx = Math.cos(a) * 7.4 + p.vx * 0.25; p.launch(vx, Math.sin(a) * 7.4 - 1.2, 14); p.slide = false; e.t = 10; this.points(10, e.x, e.y); this.addFlow(1); this.emit('bumper', e.x, e.y); } } break;
        case 'check': if (!e.st && adx < 26 && dy > -130 && dy < 20) { e.st = 1; this.checksHit++; this.respawn = [e.x, e.y - 14]; this.emit('check', e.x, e.y - 50); if (this.hp < 4) this.hp++; if (this.aval) this.aval.on = false; } break;
        case 'goal': if (dx > -8 && !e.st) { e.st = 1; this.win(e.x, e.y); } break;
        case 'spike': if (adx < 20 && dy > -24 && dy < 6) this.hurt(e.x); break;
        case 'foe': if (e.t > 2) { const cy = this.foot(e) ? e.y - 17 : e.y, r = 24; if (adx < r && Math.abs(py - cy) < r) this.bump(e, cy, i); } break;
      }
    }
  }
  private swept(x: number, y: number, r: number) { const p = this.p, vx = p.x - p.ox, vy = p.y - p.oy, l = vx * vx + vy * vy; if (l < 200) return false; const t = clamp(((x - p.ox) * vx + (y - p.oy) * vy) / l, 0, 1); return Math.hypot(x - p.ox - vx * t, y - p.oy - vy * t) < r; }
  private bump(e: Ent, cy: number, i: Pad) {
    const p = this.p, stomp = !p.ground && p.vy > 0.4 && p.y < cy - 4 && p.st !== 'hurt', front = SHIELDED.has(e.s) && (p.x - e.x) * e.face > 0 && !stomp;
    if (this.star || (p.attacking && (!front || p.speed > 10.4))) { this.hitFoe(e, this.star ? 9 : p.st === 'dive' ? 4 : 3, p.vx, cy); this.emit('bash', e.x, cy); if (stomp || (!p.ground && p.st !== 'swim')) { p.st = 'air'; p.slide = false; p.vy = -(i.jump ? 6.3 : 4.6); p.flap = 0; p.jumping = false; } else if (e.hp > 0) { p.gsp *= -0.4; this.inv = Math.max(this.inv, 14); } }
    else if (front && p.attacking) { this.emit('clank', e.x + e.face * 16, cy); p.launch(e.face * 4.2, -3.4); this.inv = Math.max(this.inv, 12); }
    else this.hurt(e.x);
  }
  private pod(e: Ent) {
    e.dead = true; const p = this.p; this.points(50, e.x, e.y - 20); this.emit('pod', e.x, e.y - 16, 0, e.s);
    if (e.s === 'heart') this.hp = Math.min(4, this.hp + 2); else if (e.s === 'shield') this.shield = true; else if (e.s === 'turbo') p.turbo = 620; else if (e.s === 'star') this.star = 500; else if (e.s === 'magnet') this.magnet = 1100; else { this.weapon = e.s; this.ammo = 45; }
  }
  hurt(fx: number, force = false) {
    const p = this.p; if (this.mode !== 'play' || (this.inv && !force) || this.star || !p.control) return; if (this.god) { this.inv = 40; this.emit('godhit', p.x, p.y); return; }
    if (this.shield) { this.shield = false; this.inv = 80; this.emit('shield', p.x, p.y); if (!p.ground) p.vy = -4; return; }
    this.hp--; this.flow = Math.floor(this.flow / 2); this.inv = 110; this.hitstop = 4; this.emit(this.hp > 0 ? 'hurt' : 'die', p.x, p.y);
    if (this.hp <= 0) { this.mode = 'dying'; this.modeT = 0; p.launch(0, -6.4); p.st = 'dead'; return; } const d = Math.sign(p.x - fx) || -p.face; p.launch(d * 2.6, -4); p.st = 'hurt'; p.slide = false; p.face = -d;
  }
  win(x: number, y: number) { this.mode = 'win'; this.modeT = 0; this.p.control = false; this.star = 0; this.eshots.length = 0; if (this.aval) this.aval.on = false; this.emit('goal', x, y); }
  // -------------------------------------------------- hazards on timers
  private hazards() {
    const p = this.p, T = this.tick;
    for (const e of this.near) { if (e.dead) continue; const dx = p.x - e.x, adx = Math.abs(dx);
      if (e.k === 'icicle') { if (e.st === 0 && adx < 46 + Math.abs(p.vx) * 8 && p.y > e.y && p.y < e.y + 260) { e.st = 1; e.t = 0; this.emit('crack', e.x, e.y); } else if (e.st === 1 && ++e.t > 18) e.st = 2; else if (e.st === 2) { e.oy = e.y; e.vy = Math.min(9, e.vy + 0.3); e.y += e.vy; if (adx < 14 && Math.abs(p.y - e.y - 8) < 20) { this.hurt(e.x); e.dead = true; this.emit('icebreak', e.x, e.y); } else if (this.t.ray(e.x, e.oy + 8, e.x, e.y + 14) || e.y > e.y0 + 500) { e.dead = true; this.emit('icebreak', e.x, e.y + 8); } } }
      else if (e.k === 'crusher') { const c = (T + e.c) % 160; e.oy = e.y; e.st = c > 56 && c <= 74 ? 1 : c > 74 && c < 86 ? 2 : 0; e.y = c <= 74 ? e.y0 : c < 86 ? e.y0 + (e.a * ((c - 74) / 12) ** 2) : c < 112 ? e.y0 + e.a : e.y0 + e.a * (1 - (c - 112) / 48); if (c === 86) this.emit('stompE', e.x, e.y + 60); if (e.st === 2 && adx < 32 && p.y > e.y && p.y < e.y + 70) this.hurt(e.x); }
      else if (e.k === 'gate') { const c = (T + e.c) % 130; e.st = c < 58 ? 2 : c > 106 ? 1 : 0; if (c === 0) this.emit('laser', e.x, e.y); if (e.st === 2 && adx < 9 + Math.abs(p.vx) * 0.5 && p.y < e.y && p.y > e.y - e.a) this.hurt(e.x - Math.sign(p.vx || 1) * -6); }
      else if (e.k === 'lavaball') { const c = (T + e.a) % 140; e.oy = e.y; e.ox = e.x; e.y = e.y0 - 7.6 * c + 0.115 * c * c; e.vy = -7.6 + 0.23 * c; e.st = c < 67 ? 1 : 0; if (e.st && c > 4 && adx < 17 && Math.abs(p.y - e.y) < 18) this.hurt(e.x); }
      else if (e.k === 'avalanche' && !e.st && p.x > e.a) { e.st = 1; this.aval = { x: p.x - 420, on: true, slow: 0 }; this.emit('avalanche', p.x, p.y); }
    }
    if (this.L.w >= 4) for (const w of this.L.waters) if (p.x > w.x0 && p.x < w.x1 && p.y + 8 > w.y && p.y < w.y1 + 30) { const h = this.inv; this.hurt(p.x + p.face); if (this.mode === 'play') { p.launch(clamp(p.vx, -4, 4), -8.8, 20); if (!h) this.emit('lava', p.x, w.y); } }
  }
  private avalanche() { const a = this.aval, p = this.p; if (!a) return; if (!a.on) { a.x -= 3; if (a.x < p.x - 900) this.aval = null; return; } if (a.slow) a.slow--; const gap = p.x - a.x; a.x += a.slow ? 2 : clamp(3.6 + (gap - 190) / 60, 3.4, 13); if (this.tick % 7 === 0) this.emit('rumble', a.x, p.y, gap); if (gap < 40 && this.mode === 'play') { a.slow = 90; a.x -= 90; this.hurt(a.x); if (this.mode === 'play') { p.vx = 6; } } }
  /** S rank wants speed, survival and thoroughness, but any two will carry an A. */
  get par() { return Math.round(this.L.width / 4.3) + (this.L.boss ? 3000 : 0); }
  rank() { const t = clamp(1.35 - (this.time / this.par - 0.85) * 0.9, 0, 1), f = clamp((this.fish / this.fishTotal) * 2, 0, 1), d = Math.max(0, 1 - this.deaths * 0.34), q = t * 0.4 + f * 0.25 + d * 0.2 + clamp(this.flowBest / 6, 0, 1) * 0.15; return q > 0.9 ? 'S' : q > 0.75 ? 'A' : q > 0.55 ? 'B' : 'C'; }
}
void approach; void W2;
