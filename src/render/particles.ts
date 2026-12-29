import type { Lane } from './lanes';
export interface P { f: string; n: number; x: number; y: number; vx: number; vy: number; g: number; dr: number; t: number; life: number; r: number; vr: number; s: number; tint: number; a: number; add: boolean; loop: boolean }
/** Fixed-size particle pool. The oldest particle is recycled when it is full. */
export class Particles {
  private a: P[] = []; private i = 0; constructor(private max = 460) {}
  add(f: string, n: number, x: number, y: number, vx = 0, vy = 0, life = 24, o: Partial<P> = {}) {
    let p = this.a[this.i]; if (!p) { p = {} as P; this.a[this.i] = p; } this.i = (this.i + 1) % this.max; p.f = f; p.n = n; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.t = 0; p.life = life; p.g = o.g || 0; p.dr = o.dr ?? 1; p.r = o.r || 0; p.vr = o.vr || 0; p.s = o.s || 1; p.tint = o.tint ?? 0xffffff; p.a = o.a ?? 1; p.add = !!o.add; p.loop = !!o.loop;
  }
  clear() { for (const p of this.a) p.t = p.life; }
  step() { for (const p of this.a) { if (p.t >= p.life) continue; p.t++; p.vy += p.g; p.vx *= p.dr; p.vy *= p.dr; p.x += p.vx; p.y += p.vy; p.r += p.vr; } }
  draw(k: number, lane: Lane, add: Lane, x0: number, y0: number, x1: number, y1: number) { for (const p of this.a) { if (p.t >= p.life || p.x < x0 - 40 || p.x > x1 + 40 || p.y < y0 - 40 || p.y > y1 + 40) continue; const q = p.t / p.life, fr = p.n > 1 ? p.f + (p.loop ? (p.t >> 2) % p.n : Math.min(p.n - 1, Math.floor(q * p.n))) : p.f; (p.add ? add : lane).put(fr, p.x - p.vx * (1 - k), p.y - p.vy * (1 - k), false, p.r, p.s, p.s, p.n > 1 && !p.loop ? p.a : q > 0.6 ? p.a * (1 - q) * 2.5 : p.a, p.tint); } }
}
