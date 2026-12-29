import type { Inp } from '../physics/player';
export interface Pad extends Inp { shoot: boolean; shootP: boolean; aimx: number; aimy: number; start: boolean; ok: boolean; back: boolean; u: boolean; d: boolean; l: boolean; r: boolean }
type Raw = { x: number; y: number; jump: boolean; dash: boolean; shoot: boolean; start: boolean; ok: boolean; back: boolean };
const keys = new Set<string>(), hits = new Set<string>();
/** Keyboard, mouse, gamepad and touch folded into one per-tick state. Presses are latched so fast taps never drop. */
class Input {
  touch: Raw = { x: 0, y: 0, jump: false, dash: false, shoot: false, start: false, ok: false, back: false }; mouse = { down: false, x: 0, y: 0 }; usingTouch = false; device: 'keys' | 'pad' = 'keys';
  bot: null | (() => Partial<Raw>) = null; private prev: Raw = { ...this.touch }; private rep = 0; onAny: (() => void) | null = null;
  init(el: HTMLElement) {
    addEventListener('keydown', (e) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^(Arrow|Space|Tab|Backspace)/.test(e.code)) e.preventDefault(); if (!e.repeat) { keys.add(e.code); hits.add(e.code); } this.device = 'keys'; this.onAny?.(); });
    addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); this.mouse.down = false; });
    el.addEventListener('pointerdown', (e) => { this.onAny?.(); if (e.pointerType === 'touch') this.usingTouch = true; else if (e.button === 0) this.mouse.down = true; }); addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') this.mouse.down = false; }); addEventListener('pointermove', (e) => { this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
  }
  private raw(): Raw & { ax: number; ay: number } {
    const k = (...c: string[]) => c.some((q) => keys.has(q) || hits.has(q)); const o = { x: 0, y: 0, jump: k('Space', 'KeyZ'), dash: k('ShiftLeft', 'ShiftRight', 'KeyC', 'KeyK'), shoot: k('KeyX', 'KeyJ'), start: k('Escape', 'KeyP'), ok: k('Enter', 'Space', 'KeyZ', 'KeyX'), back: k('Escape', 'Backspace'), ax: 0, ay: 0 };
    o.x = (k('ArrowRight', 'KeyD') ? 1 : 0) - (k('ArrowLeft', 'KeyA') ? 1 : 0); o.y = (k('ArrowDown', 'KeyS') ? 1 : 0) - (k('ArrowUp', 'KeyW') ? 1 : 0);
    let pads: (Gamepad | null)[] = []; try { pads = navigator.getGamepads?.() || []; } catch { /* blocked by host page */ }
    for (const g of pads) if (g && g.connected) { const b = (i: number) => !!g.buttons[i]?.pressed, a = (i: number) => (Math.abs(g.axes[i] || 0) > 0.35 ? g.axes[i] : 0); const X = a(0) + (b(15) ? 1 : 0) - (b(14) ? 1 : 0), Y = a(1) + (b(13) ? 1 : 0) - (b(12) ? 1 : 0); if (X || Y || g.buttons.some((q) => q.pressed)) { this.device = 'pad'; } if (X) o.x = Math.max(-1, Math.min(1, X)); if (Math.abs(Y) > 0.45) o.y = Math.sign(Y); o.jump ||= b(0); o.shoot ||= b(2) || b(7); o.dash ||= b(1) || b(5) || b(4); o.start ||= b(9); o.ok ||= b(0) || b(9); o.back ||= b(1); o.ax = a(2); o.ay = a(3); if (o.ax || o.ay) o.shoot = true; }
    const t = this.touch; if (t.x) o.x = t.x; if (t.y) o.y = t.y; o.jump ||= t.jump; o.dash ||= t.dash; o.shoot ||= t.shoot; o.start ||= t.start; if (this.bot) Object.assign(o, this.bot()); hits.clear(); return o;
  }
  poll(): Pad {
    const r = this.raw(), p = this.prev, dx = Math.sign(Math.round(r.x)), dy = r.y, moved = dx !== Math.sign(Math.round(p.x)) || dy !== p.y; if (moved) this.rep = 22; else if (this.rep > 0) this.rep--; else this.rep = 6; const nav = moved || this.rep === 0;
    const o: Pad = { x: r.x, y: r.y, jump: r.jump, jumpP: r.jump && !p.jump, dash: r.dash, dashP: r.dash && !p.dash, shoot: r.shoot, shootP: r.shoot && !p.shoot, aimx: r.ax, aimy: r.ay, start: r.start && !p.start, ok: r.ok && !p.ok, back: r.back && !p.back, u: nav && dy < 0, d: nav && dy > 0, l: nav && dx < 0, r: nav && dx > 0 };
    this.prev = r; return o;
  }
}
export const input = new Input();
