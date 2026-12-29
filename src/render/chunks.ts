import Phaser from 'phaser';
import type { Level } from '../world/level';
import { CHUNK } from '../art/terrainPaint';
import ChunkWorker from './chunk.worker?worker&inline';
import { paint } from './chunk.worker';
interface Slot { key: string; tex: Phaser.Textures.CanvasTexture; im: Phaser.GameObjects.Image; used: number; at: string }
const MAX = 110;
/** Streams painted terrain around the camera and recycles the least recently seen tiles. */
export class Chunks {
  private map = new Map<string, Slot | 'wait' | 'none'>(); private slots: Slot[] = []; private ws: { w: Worker; n: number }[] = []; private id = 0; private t = 0; private L!: Level;
  constructor(private sc: Phaser.Scene) {
    const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
    try { for (let i = 0; i < n; i++) { const o = { w: new ChunkWorker(), n: 0 }; o.w.onmessage = (e) => { if (e.data.id !== this.id) return; o.n--; this.put(e.data.cx, e.data.cy, e.data.d); }; o.w.onerror = () => { this.ws = []; for (const [k, v] of this.map) if (v === 'wait') this.map.delete(k); }; this.ws.push(o); } } catch { this.ws = []; }
  }
  load(L: Level) { this.L = L; this.id++; this.map.clear(); for (const s of this.slots) { s.at = ''; s.im.setVisible(false); } for (const o of this.ws) { o.n = 0; o.w.postMessage({ k: 'level', w: L.w, act: L.act, id: this.id }); } }
  private put(cx: number, cy: number, d: Uint8ClampedArray | null) {
    const k = cx + ',' + cy; if (!d) { this.map.set(k, 'none'); return; } let s = this.slots.find((q) => !q.at);
    if (!s && this.slots.length < MAX) { const key = 'chunk' + this.slots.length, tex = this.sc.textures.createCanvas(key, CHUNK, CHUNK)!; s = { key, tex, im: this.sc.add.image(0, 0, key).setOrigin(0).setDepth(5), used: 0, at: '' }; this.slots.push(s); }
    if (!s) { s = this.slots.reduce((a, b) => (b.used < a.used ? b : a)); this.map.delete(s.at); }
    s.at = k; s.used = this.t; const im = new ImageData(CHUNK, CHUNK); im.data.set(d); s.tex.context.putImageData(im, 0, 0); s.tex.refresh(); s.im.setPosition(cx * CHUNK, cy * CHUNK).setVisible(true); this.map.set(k, s);
  }
  /** Returns true once everything on screen is painted. */
  view(x0: number, y0: number, x1: number, y1: number, vx: number, vy: number): boolean {
    this.t++; const f = (v: number) => Math.floor(v / CHUNK), ax = f(x0), bx = f(x1), ay = f(y0), by = f(y1), px = Math.abs(vx) > 5 ? 3 : 1, py = Math.abs(vy) > 5 ? 2 : 1, ask: [number, number, number][] = []; let ready = true;
    for (const s of this.slots) if (s.at) s.im.setVisible(false);
    for (let cx = Math.max(-1, ax - (vx < -1 ? px : 1)); cx <= bx + (vx > 1 ? px : 1); cx++) for (let cy = ay - (vy < 0 ? py : 1); cy <= by + (vy > 0 ? py : 1); cy++) { const k = cx + ',' + cy, s = this.map.get(k), on = cx >= ax && cx <= bx && cy >= ay && cy <= by; if (!s) { ask.push([cx, cy, (on ? 0 : 10) + Math.abs(cx - (ax + bx) / 2) + Math.abs(cy - (ay + by) / 2)]); if (on) ready = false; } else if (s === 'wait') { if (on) ready = false; } else if (s !== 'none') { s.used = this.t; s.im.setVisible(on); } }
    // Only the most urgent tiles are handed out, so a fast camera never waits behind tiles it has already passed.
    ask.sort((a, b) => a[2] - b[2]); let i = 0; if (this.ws.length) { for (let r = 0; r < 2; r++) for (const o of this.ws) if (o.n <= r && i < ask.length) { const [cx, cy] = ask[i++]; this.map.set(cx + ',' + cy, 'wait'); o.n++; o.w.postMessage({ k: 'q', cx, cy }); } }
    else for (; i < (ready ? 1 : 3) && i < ask.length; i++) this.put(ask[i][0], ask[i][1], paint(this.L, ask[i][0], ask[i][1])); return ready;
  }
}
