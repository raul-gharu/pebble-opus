import { input } from './input';
export interface Btn { k: 'jump' | 'shoot' | 'dash' | 'start'; x: number; y: number; r: number; label: string; on: boolean }
/** Multi-touch stick and buttons. Positions are in interface pixels; the interface scene draws them. */
class Touch {
  btns: Btn[] = [{ k: 'jump', x: 0, y: 0, r: 27, label: 'JUMP', on: false }, { k: 'shoot', x: 0, y: 0, r: 23, label: 'FIRE', on: false }, { k: 'dash', x: 0, y: 0, r: 21, label: 'DASH', on: false }, { k: 'start', x: 0, y: 0, r: 14, label: '', on: false }];
  stick = { x: 0, y: 0, dx: 0, dy: 0, id: -1 }; active = false; k = 1; private ids = new Map<number, Btn>();
  init(el: HTMLElement) {
    const pt = (t: globalThis.Touch) => [t.clientX * this.k, t.clientY * this.k];
    const hit = (x: number, y: number) => { let b: Btn | null = null, d = 1e9; for (const q of this.btns) { const e = Math.hypot(x - q.x, y - q.y); if (e < q.r + 14 && e < d) { d = e; b = q; } } return b; };
    el.addEventListener('touchstart', (e) => { input.usingTouch = true; if (!this.active) return; e.preventDefault(); for (const t of Array.from(e.changedTouches)) { const [x, y] = pt(t), b = hit(x, y); if (b) this.ids.set(t.identifier, b); else if (x < this.w * 0.5 && this.stick.id < 0) { this.stick.id = t.identifier; this.move(x, y); } } this.sync(); }, { passive: false });
    el.addEventListener('touchmove', (e) => { if (!this.active) return; e.preventDefault(); for (const t of Array.from(e.changedTouches)) { const [x, y] = pt(t); if (t.identifier === this.stick.id) this.move(x, y); else if (this.ids.has(t.identifier)) { const b = hit(x, y); if (b) this.ids.set(t.identifier, b); } else if (x < this.w * 0.5 && this.stick.id < 0) { this.stick.id = t.identifier; this.move(x, y); } } this.sync(); }, { passive: false });
    const up = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) { if (t.identifier === this.stick.id) { this.stick.id = -1; this.stick.dx = this.stick.dy = 0; } this.ids.delete(t.identifier); } this.sync(); }; addEventListener('touchend', up); addEventListener('touchcancel', up);
  }
  w = 480;
  private move(x: number, y: number) { const s = this.stick, dx = x - s.x, dy = y - s.y, d = Math.hypot(dx, dy) || 1, m = Math.min(d, 30); s.dx = (dx / d) * m; s.dy = (dy / d) * m; }
  private sync() { const s = this.stick, t = input.touch; t.x = Math.abs(s.dx) > 8 ? Math.max(-1, Math.min(1, s.dx / 20)) : 0; t.y = Math.abs(s.dy) > 15 ? Math.sign(s.dy) : 0; for (const b of this.btns) b.on = false; for (const b of this.ids.values()) b.on = true; for (const b of this.btns) t[b.k] = b.on; }
  release() { this.ids.clear(); this.stick.id = -1; this.stick.dx = this.stick.dy = 0; this.sync(); }
  layout(W: number, H: number, k: number) { this.w = W; this.k = k; this.stick.x = 58; this.stick.y = H - 56; const [j, s, d, p] = this.btns; j.x = W - 40; j.y = H - 40; s.x = W - 98; s.y = H - 34; d.x = W - 52; d.y = H - 98; p.x = W - 20; p.y = 58; }
}
export const touch = new Touch();
