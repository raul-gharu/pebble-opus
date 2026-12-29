import { buildLevel } from '../world/acts';
import { THEMES } from '../world/themes';
import { CHUNK, paintChunk } from '../art/terrainPaint';
import type { Level } from '../world/level';
/** Paints terrain off the main thread, so sprinting at full speed never costs a frame. */
let L: Level | null = null, id = 0;
export function paint(l: Level, cx: number, cy: number): Uint8ClampedArray | null {
  const x0 = cx * CHUNK, x1 = x0 + CHUNK, y0 = cy * CHUNK, y1 = y0 + CHUNK, { a, b } = l.cave; let near = false;
  for (let i = Math.max(0, (x0 >> 5) - 1); i <= (x1 >> 5) + 1 && i < a.length; i++) if (a[i] < y1 && b[i] > y0) near = true;
  const at = (x: number): [number, number] => { const i = Math.max(0, Math.min(a.length - 1, x >> 5)); return [a[i], b[i]]; };
  const p = paintChunk(THEMES[l.w], cx, cy, l.fills, near ? at : null, l.waters); if (!p) return null;
  const o = new Uint8ClampedArray(CHUNK * CHUNK * 4); for (let i = 0; i < p.d.length; i++) { const c = p.d[i]; if (c >= 0) { o[i * 4] = c >> 16; o[i * 4 + 1] = (c >> 8) & 255; o[i * 4 + 2] = c & 255; o[i * 4 + 3] = 255; } } return o;
}
const isWorker = typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope;
declare const WorkerGlobalScope: any;
if (isWorker) self.onmessage = (e: MessageEvent) => { const m = e.data; if (m.k === 'level') { L = buildLevel(m.w, m.act); id = m.id; } else if (L) { const d = paint(L, m.cx, m.cy); (self as any).postMessage({ id, cx: m.cx, cy: m.cy, d }, d ? [d.buffer] : []); } };
