import { clamp } from '../core/util';
import type { Ent, Sim } from './sim';
/** b = 0 means the sprite stands on (x,y); b = 1 means it is centred there. */
interface Def { hp: number; fly?: boolean; ai: 'walk' | 'charge' | 'guard' | 'hop' | 'roll' | 'swoop' | 'hover' | 'chase' | 'lob' | 'spread' | 'aim' | 'puff' | 'bob'; v?: number; rate?: number; shot?: string }
export const FOES: Record<string, Def> = {
  seal: { hp: 1, ai: 'walk', v: 0.9 }, gull: { hp: 1, fly: true, ai: 'hover', rate: 130, shot: 'snowball' }, snowgun: { hp: 2, ai: 'lob', rate: 120, shot: 'snowball' }, walrus: { hp: 3, ai: 'guard', v: 0.6 },
  crab: { hp: 1, ai: 'walk', v: 1.2 }, puffer: { hp: 2, fly: true, ai: 'puff' }, jelly: { hp: 1, fly: true, ai: 'bob' }, toucan: { hp: 1, fly: true, ai: 'swoop' }, clam: { hp: 2, ai: 'spread', rate: 140 },
  rat: { hp: 1, ai: 'charge', v: 3.1 }, drone: { hp: 1, fly: true, ai: 'hover', rate: 120, shot: 'eb' }, fork: { hp: 3, ai: 'guard', v: 1.1 }, siren: { hp: 2, ai: 'aim', rate: 110 },
  yak: { hp: 2, ai: 'roll', v: 4 }, goat: { hp: 2, ai: 'hop', v: 2.2 }, owl: { hp: 1, fly: true, ai: 'swoop' }, mortar: { hp: 2, ai: 'lob', rate: 100, shot: 'snowball' },
  beetle: { hp: 2, ai: 'walk', v: 1 }, welder: { hp: 2, fly: true, ai: 'hover', rate: 105, shot: 'fireball' }, press: { hp: 4, ai: 'guard', v: 0.7 }, kiln: { hp: 2, ai: 'lob', rate: 95, shot: 'fireball' },
  sentry: { hp: 2, ai: 'walk', v: 1.1, rate: 130 }, hunter: { hp: 2, fly: true, ai: 'chase', v: 3.4 }, lancer: { hp: 3, ai: 'guard', v: 1.3 }, orb: { hp: 2, fly: true, ai: 'hover', rate: 100, shot: 'eb' }, laser: { hp: 2, ai: 'aim', rate: 90 },
};
export const SHIELDED = new Set(['walrus', 'fork', 'press', 'lancer']);
export function foeInit(e: Ent) { const d = FOES[e.s]; e.hp = d.hp; e.b = d.fly ? 1 : 0; e.face = -1; if (!d.fly) e.y += 1; if (e.s === 'hunter') e.y -= 50, (e.y0 = e.y); }
export function foeStep(S: Sim, e: Ent) {
  const d = FOES[e.s], p = S.p, dx = p.x - e.x, dy = p.y - e.y, near = Math.abs(dx) < 330 && Math.abs(dy) < 210; e.ox = e.x; e.oy = e.y; e.t++; const T = e.t + ((e.seed * 37) % 60), hard = 1 + S.L.w * 0.05;
  const walk = (v: number) => { // follow the ground, turn at walls and ledges
    if (Math.abs(e.vx) > 0.05) e.vx *= 0.86; else e.vx = 0; const mv = e.face * v + e.vx, ahead = S.t.floorBelow(e.x + Math.sign(mv || 1) * 16, e.y - 22, 44), wall = S.t.ray(e.x, e.y - 14, e.x + Math.sign(mv || 1) * 18, e.y - 14) || S.boxes.some((b) => !b.gone && !b.oneWay && e.x + Math.sign(mv) * 18 > b.x && e.x + Math.sign(mv) * 18 < b.x + b.w && e.y - 10 > b.y && e.y - 10 < b.y + b.h); if (!ahead || wall) { e.face = -Math.sign(mv || 1); return false; }
    e.x += mv; const f = S.t.floorBelow(e.x, e.y - 22, 44); if (f) e.y = f.y + 1; return true; };
  const shoot = (vx: number, vy: number, s = 'eb', g = 0, r = 5) => { S.eshot(e.x + Math.sign(vx) * 12, e.b ? e.y + 8 : e.y - 26, vx, vy, s, g, 190, r); S.emit('eshoot', e.x, e.y - 20); };
  switch (d.ai) {
    case 'walk': walk(d.v! * hard); if (d.rate && near && T % d.rate === 0) { e.face = Math.sign(dx) || 1; shoot(e.face * 3.2, 0); } break;
    case 'charge': if (near && Math.abs(dy) < 60 && e.st === 0 && Math.sign(dx) !== 0) { e.face = Math.sign(dx); e.st = 1; e.c = 0; S.emit('warn', e.x, e.y - 34); } if (e.st === 1) { if (++e.c > 20) { if (!walk(d.v! * hard) || e.c > 130) { e.st = 2; e.c = 0; } } } else if (e.st === 2) { if (++e.c > 60) e.st = 0; } else walk(0.7); break;
    case 'guard': if (near && T % 40 === 0) e.face = Math.sign(dx) || e.face; walk(near ? d.v! : d.v! * 0.6); break;
    case 'hop': if (e.st === 0) { if (near && T % 70 === 0) { e.face = Math.sign(dx) || 1; e.st = 1; e.vy = -4.6; } } else { e.vy += 0.2; const nx = e.x + e.face * d.v!; if (!S.t.ray(e.x, e.y - 16, nx + e.face * 14, e.y - 16)) e.x = nx; e.y += e.vy; if (e.vy > 0) { const f = S.t.floorBelow(e.x, e.y - 24, 30); if (f && e.y >= f.y - 2) { e.y = f.y + 1; e.st = 0; e.vy = 0; } else if (e.y > S.L.bottom) e.dead = true; } } break;
    case 'roll': if (!e.st && near) { e.st = 1; e.face = Math.sign(dx) || -1; S.emit('warn', e.x, e.y - 48); } if (e.st) walk(d.v!); break;
    case 'hover': { const k = near ? clamp(dx, -1, 1) * 0.55 : 0; if (Math.abs(e.x + k - e.x0) < 130) e.x += k; e.y = e.y0 + Math.sin(T * 0.05) * 9; e.face = Math.sign(dx) || 1; if (near && d.rate && T % d.rate === 0) { if (d.shot === 'eb') { const m = Math.hypot(dx, dy) || 1; shoot((dx / m) * 2.9 * hard, (dy / m) * 2.9 * hard); } else shoot(clamp(dx / 60, -2, 2) || 0.1, 0.5, d.shot, 0.12, 7); } break; }
    case 'swoop': if (e.st === 0) { e.y = e.y0 + Math.sin(T * 0.06) * 7; e.face = Math.sign(dx) || 1; if (near && Math.abs(dx) < 210 && dy > 0 && T % 50 === 0) { e.st = 1; e.c = 0; e.vx = clamp(dx / 34 + p.vx * 0.4, -5, 5); S.emit('warn', e.x, e.y - 24); } } else { e.c++; if (e.c > 14) { const q = (e.c - 14) / 68; e.x += e.vx; e.y = e.y0 + Math.sin(Math.min(1, q) * Math.PI) * 76; if (q >= 1) { e.st = 0; e.vx = 0; } } } break;
    case 'chase': if (near || e.st) { e.st = 1; const m = Math.hypot(dx, dy) || 1; e.vx = clamp(e.vx + (dx / m) * 0.085, -d.v!, d.v!); e.vy = clamp(e.vy + (dy / m) * 0.085, -2.6, 2.6); e.x += e.vx; e.y += e.vy; if (S.t.ray(e.ox, e.oy, e.x, e.y + 10)) { e.y = e.oy; e.vy = -1.8; } e.face = Math.sign(e.vx) || 1; } else e.y = e.y0 + Math.sin(T * 0.07) * 6; break;
    case 'lob': e.face = Math.sign(dx) || 1; if (near && T % d.rate! === 0) { const n = 52; shoot(clamp(dx / n, -4.4, 4.4), -n * 0.055 + clamp(dy + 26, -90, 60) / n, d.shot, 0.11, 7); e.st = 8; } if (e.st) e.st--; break;
    case 'spread': e.face = Math.sign(dx) || 1; if (near && T % d.rate! === 0) { const a = Math.atan2(dy + 20, dx); for (const q of [-0.35, 0, 0.35]) shoot(Math.cos(a + q) * 2.7, Math.sin(a + q) * 2.7); e.st = 18; } if (e.st) e.st--; break;
    case 'aim': e.face = Math.sign(dx) || 1; if (near && T % d.rate! === 0) { S.emit('warn', e.x, e.y - 44); e.st = 24; } if (e.st && --e.st === 0) { const m = Math.hypot(dx, dy + 22) || 1; shoot((dx / m) * 4.3, ((dy + 22) / m) * 4.3); } break;
    case 'puff': e.x = e.x0 + Math.sin(T * 0.018) * 44; e.y = e.y0 + Math.sin(T * 0.04) * 8; e.face = Math.cos(T * 0.018) > 0 ? 1 : -1; e.st = Math.hypot(dx, dy) < 90 ? Math.min(20, e.st + 1) : Math.max(0, e.st - 1); break;
    case 'bob': e.y = e.y0 + Math.sin(T * 0.032) * 30; e.x = e.x0 + Math.sin(T * 0.013) * 16; break;
  }
}
export function foeFrame(e: Ent, tick: number): number { const d = FOES[e.s]; switch (d.ai) { case 'roll': return e.st ? ((tick >> 2) * (e.face > 0 ? 1 : 7)) & 7 : 0; case 'hop': return e.st ? (e.vy < 0 ? 2 : 3) : (tick >> 4) & 1; case 'lob': case 'aim': return e.st ? 1 + ((tick >> 2) & 1) : 0; case 'spread': return e.st > 9 ? 2 : e.st ? 3 : (tick >> 5) & 1; case 'puff': return e.st > 12 ? 3 : e.st > 5 ? 2 : (tick >> 4) & 1; default: return (tick >> 3) & 3; } }
