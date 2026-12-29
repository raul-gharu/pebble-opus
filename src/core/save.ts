/** Progress and settings. Falls back to memory when the browser blocks storage (private tabs, sandboxed frames). */
export interface Best { time: number; score: number; rank: string; pearls: number; fish: number }
export interface SaveData { v: 1; unlocked: number; best: Record<string, Best>; trial: Record<string, number>; ghost: Record<string, number[]>; opt: { music: number; sfx: number; shake: number; touch: number; flash: number }; done: boolean }
const KEY = 'pebble-the-penguin-save', fresh = (): SaveData => ({ v: 1, unlocked: 0, best: {}, trial: {}, ghost: {}, opt: { music: 7, sfx: 8, shake: 1, touch: 1, flash: 1 }, done: false });
function read(): SaveData { try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.v === 1) { const f = fresh(); return { ...f, ...d, opt: { ...f.opt, ...d.opt } }; } } catch { /* storage unavailable */ } return fresh(); }
export const save: SaveData = read();
export let persistent = true;
export function commit() { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { persistent = false; } }
export function wipe() { const o = save.opt; Object.assign(save, fresh(), { opt: o }); commit(); }
