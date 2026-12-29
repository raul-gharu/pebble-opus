import Phaser from 'phaser';
import { Atlas } from './art/atlas';
import { makePebble } from './art/pebble';
import { makeItems } from './art/items';
import { makeDecor } from './art/decor';
import { makeEnemies } from './art/enemies';
import { makeExtra, makeGlow } from './art/extra';
import { makeFonts } from './art/font';
import { audio } from './audio/audio';
import { input, Pad } from './core/input';
import { touch } from './core/touch';
import { commit, save } from './core/save';
import { Autoplay } from './game/autoplay';
import { Sim } from './game/sim';
import { buildLevel } from './world/acts';
import { Bg, Fg, World } from './render/world';
import { Host, Scr, Ui } from './ui/ui';

const STEP = 1000 / 60;
/** Owns the clock and the flow between screens. Physics always advances in fixed 1/60 s steps; drawing interpolates between them. */
class Main extends Phaser.Scene implements Host {
  bg!: Bg; w!: World; fg!: Fg; ui!: Ui; sim: Sim | null = null; act = -1; trial = false; private acc = 0; private bot = new Autoplay(); private demoT = 0; private demoN = 0; private paused = false; private ghost: number[] = []; manual = false; private won = false; private ms: number[] = []; auto = false;
  constructor() { super({ key: 'main', active: true }); }
  create() {
    const A = new Atlas(); makePebble(A); makeItems(A); makeDecor(A); makeEnemies(A); makeExtra(A); A.build(this.textures, 'atlas'); makeGlow(this.textures); makeFonts(this);
    this.scene.add('bg', Bg, true); this.scene.add('world', World, true); this.scene.add('fg', Fg, true); this.scene.add('ui', Ui, true); this.bg = this.scene.get('bg') as Bg; this.w = this.scene.get('world') as World; this.fg = this.scene.get('fg') as Fg; this.ui = this.scene.get('ui') as Ui; this.ui.host = this;
    const el = this.game.canvas; input.init(el); touch.init(el); input.onAny = () => audio.unlock(); el.addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('resize', () => this.fit()); document.addEventListener('fullscreenchange', () => this.fit()); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); audio.setDuck(0); } else audio.setDuck(1); });
    this.events.once('ready2', () => { this.fit(); this.demo(0); audio.play('title'); }); 
  }
  private booted = false;
  fit() { const d = devicePixelRatio || 1, W = Math.max(320, Math.round(innerWidth * d)), H = Math.max(200, Math.round(innerHeight * d)), S = Math.max(1, Math.round(Math.min(H / 270, W / 400))); this.scale.resize(W, H); const c = this.game.canvas.style; c.width = innerWidth + 'px'; c.height = innerHeight + 'px'; for (const s of [this.bg, this.w, this.fg, this.ui]) s.cameras.main.setSize(W, H); this.w.resize(W, H, S); this.ui.resize(W, H, S); if (this.sim) { const p = this.sim.p; if (Math.abs(p.x - this.w.cam.x) > this.w.VW) this.w.snapCam(); } }
  // ---------------------------------------------------------------- flow
  private open(i: number, demo: boolean) { const s = new Sim(buildLevel(i >> 1, i & 1)); this.sim = s; this.w.demo = demo; s.god = demo; this.bot = new Autoplay(); this.ghost = []; this.won = false; this.paused = false; this.bg.use(i >> 1, i & 1); this.w.start(s, !demo && this.trial ? save.ghost[i] || null : null); }
  private ready = () => !this.w.loading;
  private demo(n: number) { this.demoN = n; this.demoT = 0; this.open([0, 2, 6, 4, 8, 10][n % 6], true); this.act = -1; }
  start(i: number, trial: boolean) { this.trial = trial; if (i === 0 && !trial && !save.best['0'] && this.ui.scr !== 'story') { this.ui.go(() => { this.ui.page = 0; this.act = 0; this.ui.open('story'); }); return; } this.ui.go(() => { this.act = i; this.open(i, false); this.ui.open('play'); audio.setDuck(1); audio.play('w' + (i >> 1)); }, this.ready); }
  resume() { this.paused = false; audio.setDuck(1); this.ui.open('play'); this.ui.t = 200; }
  pause() { if (this.ui.scr !== 'play' || this.ui.busy || !this.sim || this.sim.mode === 'win') return; this.paused = true; audio.sfx('back'); audio.setDuck(0.45); this.ui.open('pause'); }
  retry() { this.start(this.act, this.trial); }
  canCheck() { return !!this.sim && this.sim.checksHit > 0; }
  checkpoint() { const s = this.sim!; s.hp = 0; s.mode = 'dying'; s.modeT = 60; this.resume(); }
  quit(to: Scr) { const f = () => { audio.setDuck(1); audio.play('title'); this.ui.res = null; if (to === 'map') { this.ui.scr = 'pause'; this.ui.toMap(this.trial); } this.demo(this.demoN + 1); if (to !== 'map') this.ui.open(to); }; if (this.ui.busy) { if (this.act >= 0 || to === 'title') this.demo(this.demoN + 1); this.ui.open(to); audio.play('title'); } else this.ui.go(f, this.ready); }
  next() { if (this.ui.scr === 'story') { this.start(0, false); return; } if (this.act >= 11) { this.ui.go(() => { this.demo(0); audio.play('title'); this.ui.open('ending'); }, this.ready); return; } this.start(this.act + 1, false); }
  private finish() {
    const s = this.sim!, i = this.act, tb = Math.max(0, Math.round((s.par * 1.35 - s.time) / 6) * 10), fb = s.fish * 100, best = save.best[i], prev = save.trial[i] || 0; let nb = false;
    if (this.trial) { nb = !prev || s.time < prev; if (nb) { save.trial[i] = s.time; save.ghost[i] = this.ghost; } } else { const sc = s.score + tb + fb, r = s.rank(), O = 'CBAS'; save.best[i] = best ? { time: Math.min(best.time, s.time), score: Math.max(best.score, sc), rank: O.indexOf(r) > O.indexOf(best.rank) ? r : best.rank, pearls: Math.max(best.pearls, s.pearls), fish: Math.max(best.fish, s.fish) } : { time: s.time, score: sc, rank: r, pearls: s.pearls, fish: s.fish }; save.unlocked = Math.max(save.unlocked, Math.min(11, i + 1)); if (i === 11) save.done = true; }
    commit(); this.ui.res = { i, trial: this.trial, time: s.time, prev, fish: s.fish, total: s.fishTotal, pearls: s.pearls, deaths: s.deaths, flow: s.flowBest, top: s.topSpeed, score: s.score + tb + fb, tb, fb, rank: s.rank(), best: nb }; this.ui.open('result');
  }
  // ---------------------------------------------------------------- clock
  tick() {
    const p = input.poll(), s = this.sim, u = this.ui; if (!s) return; const scr = u.scr;
    if (scr === 'play') { if (p.start && !u.busy) this.pause(); if (!this.paused && !this.w.loading) { const q: Pad = this.auto ? this.bot.pad(s) : p; if (!this.auto && input.mouse.down && !input.usingTouch) { const c = this.w.cam, k = (devicePixelRatio || 1) / (this.w.S0 * c.z); q.shoot = true; q.aimx = c.x + input.mouse.x * k - s.p.x; q.aimy = c.y + input.mouse.y * k - s.p.y; } s.step(q); if (this.trial && s.mode !== 'win' && s.time % 4 === 1 && this.ghost.length < s.time) this.ghost.push(Math.round(s.p.x), Math.round(s.p.y)); this.w.step(q.y); if (s.mode === 'win' && !this.won && s.modeT > 150) { this.won = true; this.finish(); } } u.step(blank(p)); }
    else { if (this.w.demo && scr !== 'story') { if (!this.w.loading) { const q = this.bot.pad(s); s.step(q); this.w.step(0); this.demoT++; if ((this.demoT > 2100 || s.mode === 'win') && !u.busy && scr === 'title') u.go(() => this.demo(this.demoN + 1), this.ready); else if (s.mode === 'win' && !u.busy) u.go(() => this.demo(this.demoN + 1), this.ready); } } else if (scr === 'result') { s.step(blank(p)); this.w.step(0); } u.step(p); }
  }
  private lastRest: Pad | null = null;
  paint(k: number) { if (!this.sim) return; this.ui.beginTop(); const c = this.w.cam, kk = this.paused ? 1 : k; this.w.render(kk); this.bg.view(c.ox + (c.x - c.ox) * kk, c.oy + (c.y - c.oy) * kk - this.sim.L.start[1] + this.w.VH * 0.56, this.w.VW, this.w.VH, this.w.S0, this.w.tick); this.fg.view(this.w, kk); this.ui.draw(); this.ui.endTop(); }
  update(_t: number, dt: number) { if (!this.booted) { this.booted = true; this.events.emit('ready2'); (window as any).__ready = true; return; } if (this.manual) return; this.ms.push(dt); if (this.ms.length > 60) this.ms.shift(); this.acc = Math.min(this.acc + dt, STEP * 5); while (this.acc >= STEP) { this.acc -= STEP; this.tick(); } this.paint(this.acc / STEP); }
  avg() { return this.ms.reduce((a, b) => a + b, 0) / (this.ms.length || 1); }
}
const blank = (p: Pad): Pad => ({ ...p, x: 0, y: 0, jump: false, jumpP: false, dash: false, dashP: false, shoot: false, shootP: false, aimx: 0, aimy: 0, start: false, ok: false, back: false, u: false, d: false, l: false, r: false });

const main = new Main(), game = new Phaser.Game({ type: Phaser.WEBGL, parent: 'game', backgroundColor: '#0b1230', width: innerWidth, height: innerHeight, scale: { mode: Phaser.Scale.NONE }, render: { antialias: false, antialiasGL: false, pixelArt: true, roundPixels: false, powerPreference: 'high-performance', batchSize: 4096 }, fps: { smoothStep: false }, audio: { noAudio: true }, input: { mouse: false, touch: false, keyboard: false, gamepad: false }, banner: false, scene: [main] });
Object.assign(window as any, { __main: main, __game: game, render_game_to_text: () => { const s = main.sim; return JSON.stringify({ screen: main.ui?.scr, act: main.act, player: s && { x: Math.round(s.p.x), y: Math.round(s.p.y), vx: +s.p.vx.toFixed(2), vy: +s.p.vy.toFixed(2), state: s.p.st, ground: s.p.ground }, hp: s?.hp, fish: s?.fish, score: s?.score, time: s?.time, mode: s?.mode }); }, advanceTime: (ms: number) => { main.manual = true; for (let i = 0; i < Math.max(1, Math.round(ms / STEP)); i++) main.tick(); main.paint(1); } });
