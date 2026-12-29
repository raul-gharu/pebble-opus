import Phaser from 'phaser';
import { Px } from './px';
/** Packs every generated sprite into one GPU texture so entities share a single batch. */
export class Atlas {
  private items: { n: string; p: Px }[] = [];
  names = new Set<string>();
  add(n: string, p: Px) { this.items.push({ n, p }); this.names.add(n); }
  anim(n: string, count: number, f: (i: number, t: number) => Px) { for (let i = 0; i < count; i++) this.add(n + i, f(i, i / count)); }
  build(tm: Phaser.Textures.TextureManager, key: string, W = 2048) {
    this.items.sort((a, b) => b.p.h - a.p.h);
    let x = 1, y = 1, row = 0; const pos: Pt3[] = [];
    for (const { p } of this.items) { if (x + p.w + 1 > W) { x = 1; y += row + 1; row = 0; } pos.push([x, y]); x += p.w + 1; row = Math.max(row, p.h); }
    const t = tm.createCanvas(key, W, Math.min(4096, Phaser.Math.Pow2.GetNext(y + row + 1)))!;
    this.items.forEach(({ n, p }, i) => { p.toImage(t.context, pos[i][0], pos[i][1]); t.add(n, 0, pos[i][0], pos[i][1], p.w, p.h); });
    t.refresh(); return t;
  }
}
type Pt3 = [number, number];
