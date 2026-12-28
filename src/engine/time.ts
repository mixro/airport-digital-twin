import type { StartConfig } from './types';

/** The simulation epoch: 00:00 local on the first simulated day, stored as a UTC instant. */
export const UTC_OFFSET_H = 3;
export const EPOCH_UTC_MS = Date.UTC(2027, 2, 15, 0, 0, 0) - UTC_OFFSET_H * 3600_000;
export const DAY = 86400;

export const startTime = (cfg: StartConfig) => Math.round(cfg.startLocalHour * 3600);
export const localSecond = (t: number) => ((t % DAY) + DAY) % DAY;
export const localHour = (t: number) => localSecond(t) / 3600;
const p2 = (n: number) => String(Math.floor(n)).padStart(2, '0');
export const hms = (t: number) => { const s = localSecond(t); return `${p2(s / 3600)}:${p2((s % 3600) / 60)}:${p2(s % 60)}`; };
export const hm = (t: number) => hms(t).slice(0, 5);
export const utcHms = (t: number) => new Date(EPOCH_UTC_MS + Math.floor(t) * 1000).toISOString().slice(11, 19);
export const isoUtc = (t: number) => new Date(EPOCH_UTC_MS + Math.floor(t) * 1000).toISOString();
export const localDate = (t: number) => new Date(EPOCH_UTC_MS + UTC_OFFSET_H * 3600_000 + Math.floor(t) * 1000).toISOString().slice(0, 10);
