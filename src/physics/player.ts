import { approach, clamp, lerpAng, wrapAng } from '../core/util';
import { Box, Chain, Seg, Terrain, segTurn } from './terrain';

/** Tuning, in pixels per 60 Hz step. One place to change how Pebble feels. */
export const K = {
  R: 11, ACC: 0.056, DEC: 0.5, FRI: 0.05, TOP: 6.2, MAX: 17, SLOPE: 0.125, SLIDE_UP: 0.075, SLIDE_DOWN: 0.3, SLIDE_FRI: 0.017, SLIDE_DEC: 0.13,
  JUMP: 6.6, CUT: 3.3, GRAV: 0.225, AIR: 0.115, FALLMAX: 15, STICK: 2.6, COYOTE: 7, BUFFER: 8, FLAP: 4.1, WALLX: 5.4, WALLY: 6.1, WALLSLIDE: 1.5, DASHMIN: 7, DASHMAX: 13.5, DIVE: 9.5,
};
export interface Inp { x: number; y: number; jump: boolean; jumpP: boolean; dash: boolean; dashP: boolean }
export type St = 'run' | 'slide' | 'charge' | 'air' | 'dive' | 'swim' | 'wall' | 'hurt' | 'dead' | 'win';
export interface PWorld { t: Terrain; boxes: Box[]; water(x: number, y: number): boolean; force(x: number, y: number): [number, number] | null; ev(n: string, v?: number): void }

export class Player {
  x = 0; y = 0; ox = 0; oy = 0; vx = 0; vy = 0; gsp = 0; ang = 0; vis = 0; ground = false; st: St = 'air'; face = 1;
  seg: Seg | null = null; t = 0; box: Box | null = null; charge = 0; slide = false; inWater = false; coyote = 0; buffer = 0; lock = 0; flap = 0; jumping = false; spring = 0; wallDir = 0; wallT = 0; drop = 0; swimCd = 0; skid = 0; cork = 0; turbo = 0; landed = 0; idle = 0; control = true;
  private lastFloor: Chain | null = null;
  constructor(public w: PWorld) {}
  get speed() { return this.ground ? Math.abs(this.gsp) : Math.hypot(this.vx, this.vy); }
  /** True when contact with an enemy should hurt it rather than Pebble. */
  get attacking() { return this.st === 'dive' || (this.slide && this.speed > 2) || (!this.ground && this.st !== 'hurt' && this.st !== 'swim' && this.vy > 0.6) || (this.st === 'swim' && this.swimCd > 6) || this.speed > 11; }
  place(x: number, y: number) { this.x = this.ox = x; this.y = this.oy = y; this.vx = this.vy = this.gsp = 0; this.ground = false; this.seg = null; this.box = null; this.st = 'air'; this.ang = this.vis = 0; this.slide = false; this.lock = 0; this.spring = 0; this.cork = 0; }
  launch(vx: number, vy: number, tag = 0) { this.detach(); this.vx = vx; this.vy = vy; this.jumping = false; this.flap = 0; this.spring = tag; this.coyote = 0; this.st = 'air'; }
  private detach() { this.ground = false; this.seg = null; this.box = null; this.ang = 0; if (this.st === 'charge') this.st = 'air'; }

  step(i: Inp) {
    const w = this.w; this.ox = this.x; this.oy = this.y;
    if (i.jumpP) this.buffer = K.BUFFER; else if (this.buffer) this.buffer--;
    if (this.lock > 0) this.lock--; if (this.drop > 0) this.drop--; if (this.swimCd > 0) this.swimCd--; if (this.landed > 0) this.landed--; if (this.spring > 0) this.spring--; if (this.skid > 0) this.skid--; if (this.turbo > 0) this.turbo--; if (this.wallT > 0) this.wallT--;
    const wet = w.water(this.x, this.y);
    if (wet !== this.inWater) { this.inWater = wet; w.ev('splash', Math.hypot(this.vx, this.vy)); if (!wet && this.vy < 0) { this.vy = Math.min(this.vy * 1.25, -4.6); this.st = 'air'; this.flap = 0; } else if (wet) { this.vy *= 0.6; this.vx *= 0.85; } }
    const f = w.force(this.x, this.y); if (f) { if (this.ground) { this.gsp += f[0] * Math.cos(this.ang); if (f[1] < -0.2) { this.vx = this.gsp; this.vy = -1.5; this.detach(); this.st = 'air'; } } else { this.vx = clamp(this.vx + f[0], -10, 10); this.vy = clamp(this.vy + f[1], -8, 12); } }
    if (this.st === 'dead') { this.vy += K.GRAV; this.x += this.vx; this.y += this.vy; return; }
    if (!this.control) i = { x: 0, y: 0, jump: false, jumpP: false, dash: false, dashP: false };
    if (this.ground) this.stepGround(i); else if (this.inWater && this.st !== 'hurt') this.stepSwim(i); else this.stepAir(i);
    this.vis = lerpAng(this.vis, this.ground ? this.ang : this.st === 'swim' ? this.vis : 0, this.ground ? 0.45 : 0.12);
    this.idle = this.ground && Math.abs(this.gsp) < 0.1 && !i.x && !i.y && !i.jump && this.st === 'run' ? this.idle + 1 : 0;
  }

  // ---------------------------------------------------------------- ground
  private stepGround(i: Inp) {
    const w = this.w, ch = this.seg?.ch, flags = this.seg ? ch!.flag(this.seg.i) : 0, ice = !!(ch?.ice || flags & 4 || this.box?.ice), sn = Math.sin(this.ang);
    const top = (this.turbo ? K.TOP * 1.45 : K.TOP) * (this.inWater ? 0.72 : 1), acc = K.ACC * (this.turbo ? 1.9 : 1) * (ice ? 0.75 : 1);
    this.coyote = K.COYOTE; this.flap = 0; this.jumping = false;
    // charge dash: hold Dash, or hold Down at a standstill and press Jump
    const wantDown = i.y > 0 && Math.abs(i.x) < 0.9 || (i.y > 0 && Math.abs(this.gsp) > 1);
    if (this.st !== 'charge' && (i.dashP || (i.y > 0 && Math.abs(this.gsp) < 0.6 && this.buffer))) { this.st = 'charge'; this.charge = 0; this.buffer = 0; if (i.x) this.face = Math.sign(i.x); w.ev('chargeStart'); }
    if (this.st === 'charge') {
      this.charge = Math.min(1, this.charge + 1 / 42); if (i.jumpP) { this.charge = Math.min(1, this.charge + 0.3); this.buffer = 0; w.ev('rev', this.charge); }
      if (i.x && Math.abs(this.gsp) < 1) this.face = Math.sign(i.x);
      this.gsp *= 0.93; this.slide = true;
      if (!i.dash && i.y <= 0) { this.gsp = this.face * Math.max(Math.abs(this.gsp), K.DASHMIN + (K.DASHMAX - K.DASHMIN) * this.charge); this.st = 'slide'; this.slide = true; this.slideHold = 26; w.ev('dash', this.charge); }
    } else if (this.st === 'slide') {
      this.gsp += (sn * this.gsp >= 0 ? K.SLIDE_DOWN : K.SLIDE_UP) * sn;
      if (this.slideHold > 0) this.slideHold--;
      if (i.x && Math.sign(i.x) !== Math.sign(this.gsp)) this.gsp = approach(this.gsp, 0, K.SLIDE_DEC); else this.gsp = approach(this.gsp, 0, ice ? 0.004 : K.SLIDE_FRI);
      if ((i.y <= 0 && this.slideHold <= 0) || Math.abs(this.gsp) < 0.45) { this.st = 'run'; this.slide = false; }
    } else {
      this.st = 'run'; this.slide = false;
      if (Math.abs(this.gsp) > 0.2 || Math.abs(sn) > 0.35 || ice) this.gsp += K.SLOPE * sn;
      const ix = this.lock ? 0 : i.x;
      if (ix) {
        if (this.gsp * ix < 0) { if (Math.abs(this.gsp) > 3.6 && !this.skid) { w.ev('skid'); } if (Math.abs(this.gsp) > 2.6) this.skid = 8; this.gsp += ix * (ice ? 0.14 : K.DEC * 0.72); if (this.gsp * ix > 0) { this.gsp = ix * 0.4; this.skid = 0; } }
        else { this.face = Math.sign(ix); if (Math.abs(this.gsp) < top) this.gsp = clamp(this.gsp + acc * ix, -top, top); }
      } else this.gsp = approach(this.gsp, 0, ice ? 0.008 : K.FRI);
      if (wantDown && Math.abs(this.gsp) > 1) { this.st = 'slide'; this.slide = true; this.slideHold = 0; w.ev('slide'); }
    }
    this.gsp = clamp(this.gsp, -K.MAX, K.MAX);
    if (Math.abs(this.gsp) > 0.6 && this.st !== 'charge') this.face = this.skid ? this.face : Math.sign(this.gsp);
    // drop through thin platforms
    if (i.y > 0 && this.buffer && (this.seg?.ch.oneWay || this.box?.oneWay) && this.st !== 'charge') { this.drop = 12; this.buffer = 0; this.detach(); this.vy = 1; return; }
    if (this.buffer && this.st !== 'charge') { this.jump(); this.move(1); return; }
    const conv = this.box?.conv || ch?.conv || 0;
    this.groundMove(this.gsp + conv);
    if (this.ground) {
      // too slow to stay on a wall or ceiling
      if (Math.abs(this.gsp) < K.STICK && Math.abs(this.ang) > 0.8) { if (Math.abs(this.ang) > 1.35) { const s = this.gsp; this.x += this.seg!.nx * 1; const a = this.ang; this.detach(); this.vx = Math.cos(a) * s; this.vy = Math.sin(a) * s; this.st = 'air'; } this.lock = 22; }
      if (this.ground) { this.vx = Math.cos(this.ang) * this.gsp; this.vy = Math.sin(this.ang) * this.gsp; }
    }
  }
  slideHold = 0;
  jump() {
    const s = this.seg, nx = s ? s.nx : 0, ny = s ? s.ny : -1, vx = this.ground ? Math.cos(this.ang) * this.gsp : this.vx, vy = this.ground ? Math.sin(this.ang) * this.gsp : Math.min(this.vy, 0);
    const J = K.JUMP * (this.inWater ? 0.62 : 1), wasSlide = this.slide;
    const lift = this.box ? Math.min(0, this.box.dy) : 0; this.detach(); this.vx = vx + nx * J; this.vy = vy + ny * J + lift; this.buffer = 0; this.coyote = 0; this.jumping = true; this.st = 'air'; this.slide = wasSlide && Math.abs(vx) > 3; this.w.ev('jump');
  }
  private onSeg() { const s = this.seg!; this.ang = s.ang; this.x = s.x1 + s.tx * this.t + s.nx * K.R; this.y = s.y1 + s.ty * this.t + s.ny * K.R; }
  /** Walks along the terrain by exact arc length, so speed can never skip over geometry. */
  private groundMove(d: number) {
    const w = this.w;
    if (this.box) {
      const b = this.box; if (b.gone) { this.leave(0); return; }
      this.x += d + b.dx; this.y = b.y - K.R; this.ang = 0;
      if (this.x < b.x - 4 || this.x > b.x + b.w + 4) { this.leave(0); return; }
    } else {
      this.t += d; let n = 0;
      while (this.seg && (this.t > this.seg.len || this.t < 0) && n++ < 64) {
        const s = this.seg, fwd = this.t > s.len, j = s.ch.next(s.i, fwd ? 1 : -1);
        if (j < 0) { if (this.joinEnd(s, fwd)) continue; this.leave(d); return; }
        const q = s.ch.segs[j], turn = fwd ? segTurn(s, q) : segTurn(q, s);
        if (turn < -0.75) { this.t = fwd ? s.len : 0; this.gsp = 0; if (Math.abs(d) > 4) w.ev('bonk', Math.abs(d)); break; }
        if (turn > 0.62) { if (this.joinEnd(s, fwd)) continue; this.t = fwd ? s.len : 0; this.onSeg(); this.leave(d); return; }
        this.t = fwd ? this.t - s.len : this.t + q.len; this.seg = q;
      }
      if (!this.seg) return; this.onSeg();
      const fl = this.seg.ch.flag(this.seg.i); this.cork = fl & 2 ? 1 : 0;
      if (this.cork && Math.abs(this.gsp) < 4.2) { this.cork = 0; this.drop = 14; this.leave(d); return; }
    }
    this.sides();
  }
  private joinEnd(s: Seg, fwd: boolean) {
    const ex = fwd ? s.x2 : s.x1, ey = fwd ? s.y2 : s.y1; let hit: Seg | null = null;
    this.w.t.near(ex, ey, 8, (q) => { if (q.ch !== s.ch && !hit && q.ny < -0.3 && Math.hypot((fwd ? q.x1 : q.x2) - ex, (fwd ? q.y1 : q.y2) - ey) < 5) hit = q; });
    if (!hit) return false; const h = hit as Seg; this.t = fwd ? this.t - s.len : h.len + this.t; this.seg = h; return true;
  }
  /** Rolls from a moving box onto its neighbour, or between terrain and a box, without a frame of air. */
  private hand(): boolean {
    if (Math.abs(this.ang) > 0.4) return false; const fy = this.y + K.R;
    for (const b of this.w.boxes) if (b !== this.box && !b.gone && this.x > b.x - 5 && this.x < b.x + b.w + 5 && Math.abs(b.y - fy) < 7) { this.box = b; this.seg = null; this.ang = 0; this.y = b.y - K.R; b.onLand?.(); return true; }
    if (this.box) { const f = this.w.t.floorBelow(this.x, fy - 7, 14); if (f && !f.seg.ch.closed === false) { this.seg = f.seg; this.box = null; this.t = (this.x - f.seg.x1) / f.seg.tx; this.onSeg(); return true; } }
    return false;
  }
  private leave(d: number) { if (this.hand()) return; const a = this.ang; this.detach(); this.vx = Math.cos(a) * this.gsp; this.vy = Math.sin(a) * this.gsp; if (this.st !== 'slide') this.st = 'air'; else this.st = 'air'; if (d && this.vy < -2) this.w.ev('launch', this.speed); }
  /** While grounded, stop at walls and step onto other terrain that rises through the current surface. */
  private sides() {
    let push: Seg | null = null, pen = 0, onto: Seg | null = null, ot = 0; const own = this.seg?.ch, dir = Math.sign(this.gsp);
    this.w.t.near(this.x, this.y, K.R + 2, (s) => {
      if (s.ch === own || s.ch.oneWay || s.curve) return;
      const t = (this.x - s.x1) * s.tx + (this.y - s.y1) * s.ty, e = (this.x - s.x1) * s.nx + (this.y - s.y1) * s.ny;
      if (t < 0 || t > s.len || e > K.R - 0.5 || e < -6) return;
      if (s.ny < -0.5) { if (K.R - e > 1) { onto = s; ot = t; } } else if (s.nx * dir * Math.cos(this.ang) < -0.4 && K.R - e > pen) { push = s; pen = K.R - e; }
    });
    if (push) { if (Math.abs(this.gsp) > 4) this.w.ev('bonk', Math.abs(this.gsp)); this.gsp = 0; if (this.seg) { this.t = clamp(this.t - dir * pen, 0, this.seg.len); this.onSeg(); } else this.x -= dir * pen; }
    else if (onto) { this.seg = onto; this.t = ot; this.box = null; this.onSeg(); }
    for (const b of this.w.boxes) {
      if (b === this.box || b.gone || b.oneWay || this.x + K.R <= b.x || this.x - K.R >= b.x + b.w || this.y + K.R - 3 <= b.y || this.y - K.R >= b.y + b.h) continue;
      const left = this.x < b.x + b.w / 2;
      if (b.onBash && b.onBash(Math.abs(this.gsp), this.slide)) continue;
      if ((left ? 1 : -1) * dir > 0 || b.dx) { const o = left ? b.x - K.R - this.x : b.x + b.w + K.R - this.x; if (Math.abs(o) < 24) { if (this.seg) { this.t = clamp(this.t + o * Math.cos(this.ang), 0, this.seg.len); this.onSeg(); } else this.x += o; if ((left ? 1 : -1) * dir > 0) this.gsp = 0; } }
    }
  }

  // ---------------------------------------------------------------- air
  private stepAir(i: Inp) {
    const w = this.w; if (this.coyote > 0) this.coyote--;
    const hurt = this.st === 'hurt';
    if (!hurt) {
      if (this.buffer && this.coyote > 0 && !this.jumping) { this.jump(); }
      else if (this.buffer && this.wallT > 0) { const d = -this.wallDir; this.vx = d * K.WALLX; this.vy = -K.WALLY; this.face = d; this.lock = 9; this.wallT = 0; this.buffer = 0; this.jumping = true; this.st = 'air'; this.flap = 0; w.ev('walljump'); }
      else if (i.jumpP && i.y > 0 && this.st !== 'dive') { this.st = 'dive'; this.vy = Math.max(this.vy, K.DIVE); this.vx = this.vx + this.face * 1.2; this.buffer = 0; this.slide = true; this.jumping = false; w.ev('dive'); }
      else if (i.jumpP && this.flap === 0 && this.coyote <= 0 && this.st !== 'dive') { this.flap = 1; this.vy = Math.min(this.vy, -K.FLAP); this.buffer = 0; this.jumping = false; this.st = 'air'; this.slide = false; this.flapT = 16; w.ev('flap'); }
      if (this.jumping && !i.jump && this.vy < -K.CUT) { this.vy = -K.CUT; this.jumping = false; }
      if (i.x && !this.lock) { const top = this.turbo ? 9 : K.TOP; if (this.vx * i.x < top) this.vx = this.vx * i.x < 0 ? this.vx + i.x * K.AIR * 1.7 : Math.min(this.vx * i.x + K.AIR, Math.max(top, this.vx * i.x)) * i.x; this.face = Math.sign(i.x); }
      if (this.vy < 0 && this.vy > -4 && Math.abs(this.vx) > 0.13 && !this.spring) this.vx *= 0.994;
    }
    if (this.flapT > 0) this.flapT--;
    this.vy = Math.min(this.vy + K.GRAV * (hurt ? 0.85 : 1), K.FALLMAX);
    const pd = this.wallDir; this.wallDir = 0; this.move(1);
    if (!this.ground && !hurt) {
      if (this.wallDir && this.vy > 0 && i.x === this.wallDir && this.st !== 'dive') { if (pd !== this.wallDir || this.st !== 'wall') w.ev('wallgrab'); this.st = 'wall'; this.vy = Math.min(this.vy, K.WALLSLIDE); this.wallT = 8; this.face = this.wallDir; }
      else { if (this.wallDir) this.wallT = 7; else if (this.wallT) this.wallDir = pd || this.wallDir; if (this.st === 'wall') this.st = 'air'; }
    }
  }
  flapT = 0;
  // ---------------------------------------------------------------- water: penguins fly down here
  private stepSwim(i: Inp) {
    this.st = 'swim'; this.slide = false; this.flap = 0; this.coyote = 0; this.wallT = 0;
    const m = Math.hypot(i.x, i.y) || 1, ax = i.x / m, ay = i.y / m;
    this.vx += ax * 0.21; this.vy += ay * 0.21 - (i.x || i.y ? 0 : 0.012);
    if ((this.buffer || i.dashP) && this.swimCd < 10) { const dx = i.x || i.y ? ax : this.face, dy = i.x || i.y ? ay : -0.35, b = 5.6; this.vx = this.vx * 0.5 + dx * b; this.vy = this.vy * 0.5 + dy * b; this.swimCd = 26; this.buffer = 0; this.w.ev('stroke'); }
    const sp = Math.hypot(this.vx, this.vy), lim = this.turbo ? 7 : 4.9; if (sp > lim) { const k = lerp1(sp, lim) / sp; this.vx *= k; this.vy *= k; } this.vx *= 0.975; this.vy *= 0.97;
    if (i.x) this.face = Math.sign(i.x);
    const want = sp > 0.8 ? Math.atan2(this.vy * this.face, Math.abs(this.vx)) : 0; this.vis = lerpAng(this.vis, clamp(want, -1.3, 1.3), 0.14);
    this.move(1);
  }

  // ---------------------------------------------------------------- continuous air movement
  /** Moves in sub-steps smaller than a third of the body radius: tunnelling is impossible at any speed. */
  private move(frac: number) {
    const n = Math.max(1, Math.ceil((Math.hypot(this.vx, this.vy) * frac) / 3.5));
    for (let k = 0; k < n; k++) { this.x += (this.vx * frac) / n; this.y += (this.vy * frac) / n; this.collide(); if (this.ground) { this.groundMove((this.gsp * (n - 1 - k) * frac) / n); return; } }
  }
  private collide() {
    for (let pass = 0; pass < 2; pass++) {
      let bs: Seg | null = null, bp = 0, bnx = 0, bny = 0, bt = 0;
      this.w.t.near(this.x, this.y, K.R + 1, (s) => {
        const ex = this.x - s.x1, ey = this.y - s.y1, t = ex * s.tx + ey * s.ty, e = ex * s.nx + ey * s.ny;
        if (e >= K.R || e < -7 || this.vx * s.nx + this.vy * s.ny >= 0.001) return;
        if (s.ch.oneWay && (this.drop || e < K.R - 5 || this.vy < 0)) return;
        if (t >= 0 && t <= s.len) { const p = K.R - e; if (p > bp) { bp = p; bs = s; bnx = s.nx; bny = s.ny; bt = t; } }
        else if (e > 0 && !s.ch.oneWay && !s.curve) { const cx = t < 0 ? s.x1 : s.x2, cy = t < 0 ? s.y1 : s.y2, dx = this.x - cx, dy = this.y - cy, d = Math.hypot(dx, dy); if (d < K.R && d > 0.01 && this.vx * dx + this.vy * dy < 0 && K.R - d > bp) { bp = K.R - d; bs = s; bnx = dx / d; bny = dy / d; bt = t < 0 ? 0 : s.len; } }
      });
      if (!bs) break; const s = bs as Seg;
      const v = this.vx * s.tx + this.vy * s.ty;
      if (s.ny < -0.42 && bny < -0.3) { this.land(s, bt, v); return; }
      if (s.curve && Math.abs(v) > K.STICK + 0.6) { this.land(s, bt, v); return; }
      this.x += bnx * bp; this.y += bny * bp; const vn = this.vx * bnx + this.vy * bny; this.vx -= bnx * vn; this.vy -= bny * vn;
      if (bnx * bnx > 0.72 && !s.curve) { this.wallDir = bnx < 0 ? 1 : -1; }
      if (bny > 0.5) { this.jumping = false; if (vn < -5) this.w.ev('bonk', -vn); }
    }
    for (const b of this.w.boxes) {
      if (b.gone || this.x + K.R <= b.x || this.x - K.R >= b.x + b.w || this.y + K.R <= b.y || this.y - K.R >= b.y + b.h) continue;
      const pt = this.y + K.R - b.y, pb = b.y + b.h - (this.y - K.R), pl = this.x + K.R - b.x, pr = b.x + b.w - (this.x - K.R);
      if (b.oneWay) { if (!this.drop && this.vy - b.dy >= -0.1 && pt < 8 + Math.max(0, this.vy - b.dy)) this.landBox(b); continue; }
      if (pt <= pb && pt <= Math.min(pl, pr) + 2 && this.vy - b.dy >= -0.1) { if (this.x > b.x - 5 && this.x < b.x + b.w + 5) { this.landBox(b); return; } }
      if (b.onBash && b.onBash(Math.hypot(this.vx, this.vy), this.slide || this.st === 'dive')) continue;
      if (Math.min(pl, pr) < pb) { const L = pl < pr; this.x += L ? -pl : pr; if ((L && this.vx > 0) || (!L && this.vx < 0)) this.vx = b.dx; this.wallDir = L ? 1 : -1; }
      else if (this.vy < 0) { this.y += pb; this.vy = Math.max(0, b.dy); this.jumping = false; }
    }
  }
  private land(s: Seg, t: number, v: number) {
    const hit = this.vy; this.seg = s; this.t = clamp(t, 0, s.len); this.box = null; this.ground = true; this.gsp = clamp(v, -K.MAX, K.MAX); this.onSeg(); this.touch(hit);
  }
  private landBox(b: Box) { const hit = this.vy; this.seg = null; this.box = b; this.ground = true; this.gsp = this.vx; this.ang = 0; this.y = b.y - K.R; this.touch(hit); b.onLand?.(); }
  private touch(hit: number) {
    const dive = this.st === 'dive', hurt = this.st === 'hurt'; this.wallDir = 0; this.wallT = 0; this.landed = hit > 3 ? 8 : 0; this.spring = 0;
    if (dive) { this.gsp += Math.sin(this.ang) * 3 + (Math.abs(this.gsp) > 0.5 ? Math.sign(this.gsp) : this.face) * 2.6; this.st = 'slide'; this.slide = true; this.slideHold = 14; this.w.ev('stomp', hit); }
    else { this.st = this.slide && Math.abs(this.gsp) > 1 ? 'slide' : 'run'; if (this.st === 'slide') this.slideHold = 0; else this.slide = false; if (hit > 2.5) this.w.ev('land', hit); }
    if (hurt) { this.gsp = 0; this.st = 'run'; this.slide = false; }
  }
}
const lerp1 = (a: number, b: number) => a + (b - a) * 0.12;
void wrapAng;
