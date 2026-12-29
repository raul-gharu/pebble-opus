import Phaser from 'phaser';
/** Immediate-mode sprite batch. Objects are created once, then reused every frame, so nothing is allocated during play. */
export class Lane {
  private pool: Phaser.GameObjects.Image[] = []; private n = 0; private was = 0;
  constructor(private sc: Phaser.Scene, private depth: number, private blend: Phaser.BlendModes | null = null, private key = 'atlas') {}
  begin() { this.n = 0; }
  put(f: string, x: number, y: number, flip = false, rot = 0, sx = 1, sy = sx, alpha = 1, tint = 0xffffff, ox = 0.5, oy = 0.5, fill = false) {
    let o = this.pool[this.n]; if (!o) { o = this.sc.add.image(0, 0, this.key).setDepth(this.depth); if (this.blend) o.setBlendMode(this.blend); this.pool.push(o); } this.n++;
    if (this.key === 'atlas' && o.frame.name !== f) o.setFrame(f); o.setOrigin(ox, oy); o.x = x; o.y = y; o.flipX = flip; o.rotation = rot; o.scaleX = sx; o.scaleY = sy; o.alpha = alpha; o.visible = true; if (fill) o.setTintFill(tint); else o.setTint(tint); return o;
  }
  /** Solid rectangle. */
  rect(x: number, y: number, w: number, h: number, c: number, a = 1) { return this.put('px', x, y, false, 0, w / 4, h / 4, a, c, 0, 0); }
  end() { for (let i = this.n; i < this.was; i++) this.pool[i].visible = false; this.was = this.n; }
}
export type Font = 'small' | 'gold' | 'big' | 'hot';
export class TextLane {
  private pool: Phaser.GameObjects.BitmapText[] = []; private n = 0; private was = 0;
  constructor(private sc: Phaser.Scene, private depth: number) {}
  begin() { this.n = 0; }
  put(s: string, x: number, y: number, font: Font = 'small', align = 0, scale = 1, alpha = 1, tint = 0xffffff) {
    let o = this.pool[this.n]; if (!o) { o = this.sc.add.bitmapText(0, 0, font, '').setDepth(this.depth); this.pool.push(o); } this.n++; if (o.font !== font) { o.setFont(font); o.setFontSize(o.fontData.size); } if (o.text !== s) o.setText(s);
    const w = s.length * (font === 'big' || font === 'hot' ? 9 : 7) * scale; o.setScale(scale); o.x = Math.round(x - w * align); o.y = Math.round(y); o.alpha = alpha; o.visible = true; o.setTint(tint); return w;
  }
  end() { for (let i = this.n; i < this.was; i++) this.pool[i].visible = false; this.was = this.n; }
}
