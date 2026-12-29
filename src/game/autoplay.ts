import type { Pad } from '../core/input';
import { Sim } from './sim';
/** Plays using only the same buttons a person has. Used by the test suite and by the title screen demo. */
export class Autoplay {
  private j = 0; private best = 0; private stuck = 0; private back = 0; private look = 0; tries = 0; private was = false;
  pad(S: Sim): Pad {
    const p = S.p, t = S.tick, o: Pad = { x: 1, y: 0, jump: false, jumpP: false, dash: false, dashP: false, shoot: true, shootP: false, aimx: 0, aimy: 0, start: false, ok: false, back: false, u: false, d: false, l: false, r: false };
    const B = S.boss; if (B && S.bossLock) return this.duel(S, o);
    if (p.x > this.best + 4) { this.best = p.x; this.stuck = 0; } else this.stuck++;
    if (this.stuck > 420) { this.back = 30 + ((this.tries * 37) % 60); this.stuck = 0; this.best = p.x - 90; this.tries++; } if (S.mode === 'dying') this.best = 0;
    let hop = false; if (this.back > 0) { this.back--; o.x = -1; if (this.back === 0) hop = true; }
    let hold = false; const d = o.x, look = 20 + Math.abs(p.vx) * 7;
    if (p.inWater) { o.y = this.stuck > 40 ? -1 : p.y > (S.L.waters.find((w) => p.x > w.x0 && p.x < w.x1)?.y || 0) + 70 ? -1 : 0; hop = t % 24 === 0; }
    else if (p.ground) {
      const loop = p.seg && p.seg.ch.flag(p.seg.i) & 1;
      if (!loop && Math.abs(p.ang) < 0.7) {
        const w = S.t.ray(p.x, p.y - 2, p.x + d * look, p.y - 2 + Math.sin(p.ang) * look * d); if (w && Math.abs(w.seg.nx) > 0.8) hop = true;
        const gap = p.x + d * (14 + Math.abs(p.vx) * 2.2), f = S.t.floorBelow(gap, p.y - 24, 90), bx = S.boxes.some((b) => !b.gone && gap > b.x && gap < b.x + b.w && Math.abs(b.y - p.y - 11) < 40); if (!f && !bx) hop = true;
        for (const e of S.near) { const dx = (e.x - p.x) * d; if (e.dead || dx < 0 || dx > look + 26 || Math.abs(e.y - p.y) > 44) continue; if (e.k === 'spike' || (e.k === 'foe' && dx < 60) || e.k === 'lavaball') hop = true; if (e.k === 'gate' && e.st && this.stuck < 200) { o.x = p.vx * d > 2.5 ? -d : dx < 46 ? -d : 0; hold = true; } }
        if (S.L.w >= 4) for (const w2 of S.L.waters) if (gap > w2.x0 && gap < w2.x1 && Math.abs(w2.y - p.y) < 90 && !bx) hop = true;
        if (this.stuck > 60 && t % 50 === 0) hop = true;
        if (S.near.some((e) => e.k === 'spring' && !e.t && (e.x - p.x) * d > -12 && (e.x - p.x) * d < look + 30 && Math.abs(e.y - p.y - 11) < 24) && this.stuck < 300) hop = false;
      }
      if (hold) hop = false; if (this.stuck > 90 && !hold) o.dash = t % 90 < 45;
    } else { if (p.wallT > 0 || p.st === 'wall') hop = t % 9 === 0; else if (p.vy > 1.5 && p.flap === 0 && !p.spring) { const f = S.t.floorBelow(p.x + p.vx * 8, p.y, 130), b = S.boxes.some((q) => !q.gone && p.x + p.vx * 6 > q.x && p.x + p.vx * 6 < q.x + q.w && q.y > p.y - 4 && q.y < p.y + 120); if (!f && !b) hop = true; } }
    return this.press(o, hop, t);
  }
  private press(o: Pad, hop: boolean, _t: number): Pad { if (hop && this.j <= 0 && !this.was) { this.j = 22; } if (this.j > 0) { o.jump = true; o.jumpP = !this.was; this.j--; if (this.j === 0) this.look = 3; } if (this.look > 0) { this.look--; o.jump = false; } this.was = o.jump; if (o.dash) o.dashP = true; return o; }
  private duel(S: Sim, o: Pad): Pad {
    const p = S.p, B = S.boss!, mid = (B.A.x0 + B.A.x1) / 2; let hop = false; const dx = B.x - p.x; o.shoot = true;
    if (B.dead) { o.x = Math.abs(p.x - mid) > 14 ? Math.sign(mid - p.x) : 0; if (p.inWater) o.y = -1; hop = S.tick % 50 === 0 || p.inWater; return this.press(o, hop, 0); }
    const low = Math.abs(B.y - p.y) < 70, close = Math.abs(dx) < B.hw + 90; o.x = close && !B.stunned ? -Math.sign(dx) : Math.abs(dx) > 220 ? Math.sign(dx) : 0; if (p.x < B.A.x0 + 40) o.x = 1; if (p.x > B.A.x1 - 40) o.x = -1;
    if (low && close && Math.abs(B.vx) > 2) { hop = true; o.x = Math.sign(dx); }
    for (const w of B.waves) if (Math.abs(w.x - p.x) < 50) hop = true; for (const q of S.eshots) if (Math.hypot(q.x - p.x, q.y - p.y) < 46) { hop = hop || q.y > p.y - 12; if (q.y < p.y) o.x = Math.sign(p.x - q.x) || 1; }
    if (B.k === 5 && B.st === 'dash') { if (Math.sign(-dx) === B.face && Math.abs(dx) < 175) { hop = true; o.x = -B.face; } else if (!p.ground) o.x = -B.face; }
    for (const b of B.beams) if (Math.abs(b.x - p.x) < 40) o.x = Math.sign(p.x + p.vx * 4 - b.x) || 1;
    for (const f of B.fists) if ((f.st === 1 || f.st === 2) && Math.abs(f.x - p.x) < 60) o.x = Math.sign(p.x - f.x) || 1;
    if (S.L.w === 1 || S.L.w === 4) { if (p.inWater) { o.y = -1; hop = S.tick % 20 === 0; o.x = Math.sign(mid - p.x) || 1; } const f = S.t.floorBelow(p.x + p.vx * 6, p.y, 60), bx = S.boxes.some((b) => p.x + p.vx * 6 > b.x && p.x + p.vx * 6 < b.x + b.w); if (S.L.w === 4 && p.ground && !f && !bx) hop = true; }
    o.aimx = dx; o.aimy = B.y - p.y; return this.press(o, hop, 0);
  }
}
