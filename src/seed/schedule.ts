import { makeRng } from '@/engine/rng';
import { AIRLINES, CITIES, TYPES } from './fleet';
import { DAY } from '@/engine/time';

/** One aircraft visit: it arrives, turns around and leaves. */
export interface Plan {
  id: string; type: string; airline: string; reg: string;
  arrNo: string; from: string; sta: number; depNo: string; to: string; std: number;
  paxIn: number; paxOut: number; cargo: boolean; night: boolean;
}
/** Demand for landings in each local hour. Three waves: morning, midday and evening. */
const PROFILE = [0.2, 0, 0, 0, 0.1, 0.8, 1.7, 2, 1.5, 1.1, 0.9, 1.2, 1.7, 1.6, 1.1, 0.9, 1.2, 1.7, 1.9, 1.7, 1.4, 1, 0.6, 0.3];
export const ROTATIONS = 126;

/** The flight plan of one day. The same seed and day always give the same plan. */
export function daySchedule(seed: number, day: number, traffic: number): Plan[] {
  const r = makeRng(seed, `schedule-${day}`), n = Math.round(ROTATIONS * traffic), out: Plan[] = [];
  const sum = PROFILE.reduce((a, b) => a + b, 0), cum: number[] = [];
  PROFILE.reduce((a, b, i) => (cum[i] = a + b / sum), 0);
  const time = () => { const u = r.next(), h = cum.findIndex((c) => u < c); return (h + r.next()) * 3600; };
  const cities = { T: CITIES.filter((c) => c.nm < 260), N: CITIES.filter((c) => c.nm >= 260 && c.nm < 1500), W: CITIES.filter((c) => c.nm >= 1500) };
  const used = new Set<string>();
  const number = (al: string, lo: number, hi: number) => { let k; do k = `${al}${r.int(lo, hi)}`; while (used.has(k)); used.add(k); return k; };
  const add = (sta: number, night: boolean, idx: number) => {
    const u = (idx + 0.5) / n; // fixed shares in every day
    const cls = night ? (r.next() < 0.16 ? 'W' : r.next() < 0.14 ? 'T' : 'N') : u < 0.65 ? 'N' : u < 0.75 ? 'T' : u < 0.95 ? 'W' : 'F';
    const pool = AIRLINES.filter((a) => (cls === 'T' ? a.code === 'TL' : cls === 'F' ? a.code === 'KV' : a.types.some((t) => t.startsWith(cls))));
    let p = r.next() * pool.reduce((a, b) => a + b.share, 0), al = pool[0]!;
    for (const a of pool) { al = a; p -= a.share; if (p <= 0) break; }
    const type = TYPES[r.pick(al.types.filter((t) => (cls === 'T' ? t[0] === 'T' : cls === 'F' ? t[0] === 'F' : t.startsWith(cls))))]!;
    const cs = cls === 'T' ? cities.T : cls === 'N' ? cities.N : cities.W, from = r.pick(cs), to = r.next() < 0.6 ? from : r.pick(cs);
    const staR = Math.round(sta / 300) * 300, lf = () => Math.min(1, Math.max(0.45, 0.82 + r.range(-0.17, 0.17)));
    let std = staR + (type.turn + r.int(0, 3) * 5) * 60;
    if (night) std = DAY + Math.round(r.range(5.3, 8.6) * 12) * 300;
    const base = cls === 'T' ? 600 : cls === 'F' ? 800 : cls === 'W' ? 10 : 100, hi = base + (cls === 'W' ? 89 : cls === 'N' ? 399 : 99);
    out.push({
      id: '', type: type.id, airline: al.code, reg: `MR-${String.fromCharCode(65 + r.int(0, 25), 65 + r.int(0, 25), 65 + r.int(0, 25))}`,
      arrNo: number(al.code, base, hi), from: from.code, sta: day * DAY + staR, depNo: number(al.code, base, hi), to: to.code, std: day * DAY + Math.round(std / 300) * 300,
      paxIn: Math.round(type.seats * lf()), paxOut: Math.round(type.seats * lf()), cargo: !!type.cargo, night,
    });
  };
  const idx = Array.from({ length: n }, (_, i) => i).map((i) => ({ i, k: r.next() })).sort((a, b) => a.k - b.k).map((x) => x.i);
  for (const i of idx) { let s = time(); if (TYPES.F70 && (i + 0.5) / n >= 0.95) s = r.range(0.2, 23) * 3600; if (s > 22 * 3600 && (i + 0.5) / n < 0.75) s -= 4 * 3600; add(s, false, i); }
  const nights = Math.round(13 * Math.min(1.2, traffic));
  for (let i = 0; i < nights; i++) add(r.range(20.2, 23.4) * 3600, true, i);
  out.sort((a, b) => a.sta - b.sta || a.arrNo.localeCompare(b.arrNo));
  out.forEach((p, i) => { p.id = `AC-${day + 1}${String(i + 1).padStart(3, '0')}`; });
  return out;
}
