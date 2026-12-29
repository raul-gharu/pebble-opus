import { clamp } from '../core/util';
import { save } from '../core/save';
import { SONGS, Song } from './songs';
const val = (c: string) => (c >= '0' && c <= '9' ? +c : c.charCodeAt(0) - 87), hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** Everything heard in the game is synthesised here: a small tracker for music and one-shot recipes for effects. */
class AudioBox {
  ctx: AudioContext | null = null; private mus!: GainNode; private fx!: GainNode; private filt!: BiquadFilterNode; private echo!: GainNode; private noise!: AudioBuffer; private amb: { g: GainNode; f: BiquadFilterNode } | null = null; private hot!: GainNode;
  private song: Song | null = null; private name = ''; private step = 0; private next = 0; private alt = false; private timer = 0; private last: Record<string, number> = {}; private chain = 0; private chainT = 0; private wind: GainNode | null = null; private windF: BiquadFilterNode | null = null; private duck = 1;
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const c = (this.ctx = new AudioContext()), comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(c.destination);
      this.filt = c.createBiquadFilter(); this.filt.type = 'lowpass'; this.filt.frequency.value = 18000; this.mus = c.createGain(); this.mus.connect(this.filt).connect(comp); this.fx = c.createGain(); this.fx.connect(comp); this.hot = c.createGain(); this.hot.gain.value = 0; this.hot.connect(this.mus);
      const d = c.createDelay(1), fb = c.createGain(), dl = c.createBiquadFilter(); d.delayTime.value = 0.27; fb.gain.value = 0.32; dl.type = 'lowpass'; dl.frequency.value = 2600; this.echo = c.createGain(); this.echo.gain.value = 0.3; this.echo.connect(d); d.connect(dl).connect(fb).connect(d); dl.connect(this.mus);
      this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const b = this.noise.getChannelData(0); for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
      const loop = (type: BiquadFilterType) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; g.gain.value = 0; s.connect(f).connect(g).connect(this.fx); s.start(); return { f, g }; };
      this.amb = loop('lowpass'); const w = loop('bandpass'); this.wind = w.g; this.windF = w.f; this.windF.Q.value = 0.8; this.levels(); this.timer = window.setInterval(() => this.tick(), 40); if (this.name) { const n = this.name; this.name = ''; this.play(n, this.alt); }
    } catch { this.ctx = null; }
  }
  levels() { if (!this.ctx) return; this.mus.gain.setTargetAtTime((save.opt.music / 10) ** 1.5 * 0.55 * this.duck, this.ctx.currentTime, 0.05); this.fx.gain.setTargetAtTime((save.opt.sfx / 10) ** 1.5 * 0.7, this.ctx.currentTime, 0.02); }
  play(n: string, alt = false) { if (n === this.name && alt === this.alt) return; this.name = n; this.alt = alt; this.song = SONGS[n] || null; this.step = 0; if (this.ctx) this.next = this.ctx.currentTime + 0.08; }
  stop() { this.name = ''; this.song = null; }
  /** Live mix: underwater muffles, pausing dulls, and running fast fades in the extra percussion and arpeggio layer. */
  mix(o: { wet: boolean; paused: boolean; speed: number; ambient: number; biome: number }) { if (!this.ctx) return; const t = this.ctx.currentTime; this.filt.frequency.setTargetAtTime(o.paused ? 420 : o.wet ? 700 : 18000, t, 0.12); this.hot.gain.setTargetAtTime(o.paused ? 0 : clamp((o.speed - 5) / 5, 0, 1), t, 0.35); if (this.amb) { this.amb.f.frequency.setTargetAtTime([700, 520, 240, 1100, 170, 130][o.biome] || 400, t, 0.4); this.amb.g.gain.setTargetAtTime(o.paused ? 0 : o.wet ? 0.12 : o.ambient * (0.75 + 0.25 * Math.sin(t * 0.7)), t, 0.4); } this.wind!.gain.setTargetAtTime(o.paused ? 0 : clamp((o.speed - 6) / 11, 0, 1) * 0.12, t, 0.12); this.windF!.frequency.setTargetAtTime(500 + o.speed * 130, t, 0.12); }
  setDuck(v: number) { this.duck = v; this.levels(); }
  private tone(type: OscillatorType, f: number, t: number, d: number, v: number, out: AudioNode, o: { to?: number; a?: number; vib?: number; det?: number; hold?: boolean; cut?: number; q?: number } = {}) {
    const c = this.ctx!, s = c.createOscillator(), g = c.createGain(); s.type = type; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + d); if (o.det) s.detune.value = o.det; const a = o.a ?? 0.004; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); if (o.hold) { g.gain.setValueAtTime(v * 0.8, t + Math.max(a, d * 0.7)); g.gain.linearRampToValueAtTime(0.0001, t + d); } else g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = 5.8; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * 0.009 * o.vib, t + 0.22); l.connect(lg).connect(s.frequency); l.start(t); l.stop(t + d + 0.02); }
    if (o.cut) { const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.Q.value = o.q || 1; f2.frequency.setValueAtTime(o.cut, t); f2.frequency.exponentialRampToValueAtTime(Math.max(120, o.cut * 0.25), t + d); s.connect(f2).connect(g); } else s.connect(g); g.connect(out); s.start(t); s.stop(t + d + 0.03);
  }
  private hiss(t: number, d: number, v: number, type: BiquadFilterType, f: number, out: AudioNode, to = 0, q = 0.7) { const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + d + 0.02); }
  private note(S: Song, deg: number) { const n = S.scale.length, o = Math.floor(deg / n); return S.key + (this.alt ? 2 : 0) + o * 12 + S.scale[((deg % n) + n) % n]; }
  private tick() {
    const c = this.ctx!, S = this.song; if (!S || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05; const bpm = S.bpm * (this.alt ? 1.05 : 1), st = 15 / bpm;
    while (this.next < c.currentTime + 0.18) {
      const n = this.step, k = n & 15, bar = Math.floor(n / 16) % 32, sec = Math.floor(bar / 8), b = bar & 7, t = this.next + (k & 1 ? S.swing * st * 2 : 0), isB = sec === 2, chs = isB ? S.chB || S.chords : S.chords, ch = val(chs[b]), bars = isB ? S.B : S.A, line = bars[b];
      // drums
      if (S.kick[k] === 'x') { this.tone('sine', 150, t, 0.2, 0.85, this.mus, { to: 42 }); this.hiss(t, 0.012, 0.25, 'highpass', 3000, this.mus); }
      if (S.snare[k] === 'x') { this.hiss(t, 0.15, 0.36, 'bandpass', 1900, this.mus); this.tone('triangle', 210, t, 0.1, 0.35, this.mus, { to: 120 }); }
      if (S.hat[k] === 'x') this.hiss(t, k % 4 === 2 ? 0.09 : 0.032, 0.12, 'highpass', 8200, this.mus); if (b === 7 && k > 11) this.tone('sine', [320, 260, 210, 160][k - 12], t, 0.16, 0.4, this.mus, { to: 80 }); if (b === 0 && k === 0) this.hiss(t, 0.9, 0.2, 'highpass', 5200, this.mus);
      if (k & 1 || k % 4 === 2) this.hiss(t, 0.022, 0.16, 'highpass', 6400, this.hot); if (k === 6 || k === 14) this.tone('square', 820, t, 0.045, 0.06, this.hot);
      // slap bass
      const bs = S.bass[b & 1][k]; if (bs !== '-') { const f = hz(this.note(S, ch + (val(bs) === 0 ? 0 : val(bs) === 7 ? 7 : val(bs))) - 24); this.tone('sawtooth', f, t, st * 1.7, 0.34, this.mus, { cut: 1500, q: 7 }); this.tone('sine', f, t, st * 1.8, 0.34, this.mus); if (bs === '7') this.hiss(t, 0.014, 0.18, 'highpass', 2600, this.mus); }
      // comping chords: off-beat funk stabs plus a soft pad
      if (k === 0) for (const q of [0, 2, 4]) this.tone('sawtooth', hz(this.note(S, ch + q)), t, st * 15.6, 0.032 * S.pad, this.mus, { a: 0.12, hold: true, det: q * 4 - 6, cut: 2400 }); if ('---x--x----x--x-'[k] === 'x' && sec !== 0) for (const q of [2, 4, 6]) this.tone('square', hz(this.note(S, ch + q)), t, 0.07, 0.045, this.mus);
      const ar = S.arp[k]; if (ar !== '-') this.tone('square', hz(this.note(S, ch + val(ar)) + 12), t, 0.1, sec === 3 ? 0.04 : 0.03, sec === 3 ? this.mus : this.hot);
      // melody, with harmony on the repeat
      const m = line[k]; if (m !== '.' && m !== '-') { let e = k + 1; while (e < 16 && line[e] === '.') e++; const d = (e - k) * st * 0.94, p = this.note(S, val(m)) + (S.key < 60 ? 12 : 0); this.voice(S.lead, hz(p), t, d, 0.15); if (sec === 1 || sec === 3) this.voice(S.lead, hz(this.note(S, val(m) - 2) + (S.key < 60 ? 12 : 0)), t, d, 0.06); }
      this.next += st; this.step++;
    }
  }
  private voice(k: string, f: number, t: number, d: number, v: number) {
    const o = this.mus, e = this.echo;
    if (k === 'mallet') { this.tone('sine', f, t, Math.max(0.35, d), v * 1.9, o); this.tone('sine', f * 3.98, t, 0.09, v * 0.7, o); this.tone('triangle', f, t, 0.22, v * 0.8, e); }
    else if (k === 'flute') { this.tone('triangle', f, t, d, v * 2, o, { a: 0.03, vib: 1.2, hold: true }); this.tone('square', f, t, d, v * 0.22, e, { a: 0.03, hold: true }); this.hiss(t, 0.05, v * 0.2, 'bandpass', f * 2, o); }
    else if (k === 'saw') { this.tone('sawtooth', f, t, d, v * 0.72, o, { det: -9, vib: 0.7, hold: true }); this.tone('sawtooth', f, t, d, v * 0.72, o, { det: 9, hold: true }); this.tone('square', f, t, d * 0.7, v * 0.35, e); }
    else if (k === 'dirt') { this.tone('sawtooth', f, t, d, v * 0.85, o, { vib: 1, hold: true, cut: 4200, q: 3 }); this.tone('square', f * 0.5, t, d, v * 0.5, o, { hold: true, cut: 2600 }); this.tone('sawtooth', f, t, d * 0.6, v * 0.3, e); }
    else if (k === 'fm') { this.tone('square', f, t, d, v * 0.72, o, { vib: 0.6, hold: true }); this.tone('sine', f * 2, t, 0.14, v, o); this.tone('sawtooth', f, t, d * 0.5, v * 0.4, e, { det: 6 }); }
    else { this.tone('square', f, t, d, v * 0.75, o, { vib: 1, hold: true }); this.tone('triangle', f * 2, t, d * 0.5, v * 0.5, o); this.tone('square', f, t, d * 0.6, v * 0.35, e); }
  }
  sfx(n: string, v = 1) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const t = c.currentTime, o = this.fx; if (t - (this.last[n] || 0) < 0.03) return; this.last[n] = t; const T = (y: OscillatorType, f: number, d: number, g: number, to = 0, at = 0) => this.tone(y, f, t + at, d, g, o, { to }), N = (d: number, g: number, y: BiquadFilterType, f: number, to = 0, at = 0) => this.hiss(t + at, d, g, y, f, o, to);
    switch (n) {
      case 'jump': T('square', 330, 0.16, 0.16, 760); T('triangle', 240, 0.12, 0.2, 520); break; case 'flap': N(0.1, 0.3, 'bandpass', 700, 1600); T('square', 480, 0.1, 0.09, 700); break; case 'walljump': N(0.06, 0.3, 'bandpass', 1500); T('square', 420, 0.15, 0.15, 900); break;
      case 'dive': T('sawtooth', 900, 0.22, 0.1, 200); N(0.2, 0.2, 'bandpass', 2600, 700); break; case 'stomp': T('sine', 170, 0.22, 0.7, 45); N(0.16, 0.4, 'lowpass', 1200, 200); break; case 'land': N(0.05, 0.18, 'lowpass', 700); break; case 'skid': N(0.2, 0.2, 'bandpass', 2400, 3200); break;
      case 'slide': N(0.3, 0.2, 'bandpass', 1500, 2800); break; case 'chargeStart': T('sawtooth', 120, 0.3, 0.12, 330); break; case 'rev': T('sawtooth', 200 + v * 260, 0.2, 0.15, 420 + v * 520); break; case 'dash': T('sawtooth', 180, 0.34, 0.2, 900); N(0.4, 0.4, 'bandpass', 700, 3800); break;
      case 'shoot': T('square', 1250, 0.075, 0.11, 280); N(0.045, 0.2, 'highpass', 2400); break; case 'scatter': T('square', 700, 0.12, 0.13, 150); N(0.12, 0.34, 'bandpass', 1500, 400); break; case 'lance': T('sawtooth', 1900, 0.17, 0.12, 320); T('sine', 950, 0.17, 0.12, 1700); break; case 'ricochet': T('triangle', 1500, 0.12, 0.25, 760); break;
      case 'ping': T('triangle', 2100, 0.08, 0.13, 1500); break; case 'clank': T('square', 1750, 0.05, 0.1); T('triangle', 2650, 0.14, 0.15); break; case 'hit': N(0.06, 0.3, 'bandpass', 1800); T('square', 260, 0.07, 0.16, 130); break;
      case 'boom': N(0.38, 0.6, 'lowpass', 2400, 130); T('sine', 140, 0.32, 0.55, 36); T('square', 620, 0.09, 0.09, 90); break; case 'bigboom': N(0.9, 0.8, 'lowpass', 3000, 80); T('sine', 110, 0.8, 0.8, 26); break; case 'crate': N(0.14, 0.45, 'bandpass', 900, 380); T('triangle', 240, 0.09, 0.3, 90); break;
      case 'fish': { if (t - this.chainT > 1.1) this.chain = 0; this.chainT = t; const f = hz(83 + [0, 2, 4, 7, 9, 12][Math.min(5, this.chain++ >> 1)]); T('square', f, 0.05, 0.09); T('square', f * 1.335, 0.16, 0.1, 0, 0.05); break; }
      case 'pearl': [0, 4, 7, 12, 16, 19].forEach((q, i) => { T('triangle', hz(76 + q), 0.4, 0.22, 0, i * 0.07); T('square', hz(76 + q), 0.2, 0.05, 0, i * 0.07); }); break; case 'pod': [0, 5, 9, 12].forEach((q, i) => T('square', hz(72 + q), 0.13, 0.12, 0, i * 0.05)); break; case 'check': [0, 7, 12].forEach((q, i) => T('triangle', hz(74 + q), 0.32, 0.3, 0, i * 0.09)); break;
      case 'spring': T('square', 220, 0.3, 0.18, 1300); T('sine', 330, 0.34, 0.3, 1500); break; case 'boost': T('sawtooth', 260, 0.26, 0.15, 1500); N(0.24, 0.24, 'bandpass', 900, 4200); break; case 'bumper': T('sine', 620, 0.22, 0.4, 240); T('square', 1240, 0.09, 0.12, 500); break;
      case 'splash': N(0.36, 0.32 * clamp(v / 5, 0.3, 1.3), 'bandpass', 1300, 420); break; case 'stroke': N(0.2, 0.26, 'lowpass', 900, 300); T('sine', 300, 0.13, 0.13, 520); break; case 'geyser': N(0.4, 0.2, 'bandpass', 600, 1700); break; case 'hurt': T('sawtooth', 620, 0.3, 0.2, 130); T('square', 310, 0.26, 0.13, 80); break; case 'shield': T('triangle', 1300, 0.24, 0.3, 300); N(0.16, 0.24, 'highpass', 3000); break;
      case 'die': [12, 8, 5, 0].forEach((q, i) => T('square', hz(62 + q), 0.17, 0.14, 0, i * 0.12)); break; case 'warn': T('square', 880, 0.09, 0.1); T('square', 880, 0.09, 0.1, 0, 0.15); break; case 'laser': T('sawtooth', 460, 0.3, 0.1, 380); break; case 'crumble': N(0.3, 0.3, 'lowpass', 640, 200); break; case 'bonk': T('triangle', 180, 0.1, 0.4, 80); break;
      case 'move': T('square', 660, 0.04, 0.07); break; case 'ok': T('square', 660, 0.06, 0.09); T('square', 990, 0.11, 0.09, 0, 0.06); break; case 'back': T('square', 520, 0.06, 0.08); T('square', 350, 0.09, 0.08, 0, 0.06); break; case 'tally': T('square', 1320, 0.03, 0.05); break; case 'rank': N(0.35, 0.4, 'lowpass', 2000, 100); [0, 4, 7].forEach((q) => T('square', hz(72 + q), 0.5, 0.08)); break;
      case 'goal': [0, 4, 7, 12, 7, 12, 16, 19].forEach((q, i) => { T('square', hz(74 + q), 0.2, 0.12, 0, i * 0.1); T('triangle', hz(62 + q), 0.24, 0.22, 0, i * 0.1); }); break; case 'freeze': T('sine', 1700, 0.3, 0.12, 900); break;
    }
  }
}
export const audio = new AudioBox();
