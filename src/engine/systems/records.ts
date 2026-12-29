import type { Ctx, Module } from '../context';
import type { DoneFlight, Reason } from '../flights';
import { TYPES } from '@/seed/fleet';
import { hashSeed, nextRandom } from '../rng';
import type { BagState } from './baggage';
import type { EnergyState } from './energy';
import type { FuelState } from './fuel';
import type { MaintState } from './maint';
import type { PaxState } from './pax';
import type { CargoState } from './cargo';
import type { TrafficState } from './traffic';

const HOUR = 3600, DAY = 86400;
/** One line of the record: an hour of the live twin or a day of history. */
export interface Rec {
  t: number; arr: number; dep: number; late: number; delay: number; reasons: Partial<Record<Reason, number>>; west: number; east: number; closed: number; diverted: number; cancelled: number;
  stands: number; turnN: number; turnW: number; nN: number; nW: number; pax: number; missed: number; wait: number; bags: number; left: number; kwh: number; cost: number; co2: number; fuel: number; alarms: [number, number, number, number]; ack: number; wo: number; plan: number; safety: number; cargo: number;
}
export interface RecordState { h: Rec[]; cur: Rec; base: Base; n: number; seen: string[] }
interface Base { land: number; take: number; div: number; can: number; pax: number; missed: number; bags: number; left: number; kwh: number; cost: number; co2: number; fuel: number; wo: number; plan: number; cargo: number; ev: number }
export const blankRec = (t: number): Rec => ({ t, arr: 0, dep: 0, late: 0, delay: 0, reasons: {}, west: 0, east: 0, closed: 0, diverted: 0, cancelled: 0, stands: 0, turnN: 0, turnW: 0, nN: 0, nW: 0, pax: 0, missed: 0, wait: 0, bags: 0, left: 0, kwh: 0, cost: 0, co2: 0, fuel: 0, alarms: [0, 0, 0, 0], ack: 0, wo: 0, plan: 0, safety: 0, cargo: 0 });
function read(ctx: Ctx): Base {
  const m = ctx.state.mods, tr = m.traffic as TrafficState, p = m.pax as PaxState, b = m.baggage as BagState, e = m.energy as EnergyState | undefined, f = m.fuel as FuelState, w = m.maint as MaintState, c = m.cargo as CargoState;
  return { land: tr.counts.landings, take: tr.counts.takeoffs, div: tr.counts.diversions, can: tr.counts.cancelled, pax: p.c.flown + p.c.exit, missed: p.c.missed, bags: b.c.flown + b.c.claimed, left: b.c.left, kwh: e?.kwh ?? 0, cost: e?.cost ?? 0, co2: e?.co2 ?? 0, fuel: f.c.given / 1000, wo: w.c.done, plan: w.c.plan, cargo: c.c.flown + c.c.landed, ev: ctx.state.nextEvent };
}
const up = (a: number, b: number) => (a >= b ? a - b : a); // a counter may start again at midnight
/** Adds one flight that left its stand. */
function flight(r: Rec, d: DoneFlight) {
  if (d.end !== 'departed' || d.aobt === undefined) return; const late = d.aobt - d.std;
  r.delay += Math.max(0, late) / 60; if (late > 900) r.late++;
  for (const [k, v] of Object.entries(d.reasons) as [Reason, number][]) r.reasons[k] = (r.reasons[k] ?? 0) + v / 60;
  if (d.aibt && d.aobt - d.aibt < 4 * HOUR) { const T = TYPES[d.type]!; if (T.cargo) return; if (T.size === 'E') { r.turnW += (d.aobt - d.aibt) / 60; r.nW++; } else { r.turnN += (d.aobt - d.aibt) / 60; r.nN++; } }
}
export const records: Module<RecordState> = {
  id: 'records',
  init: (ctx) => ({ h: [], cur: blankRec(ctx.t - (ctx.t % HOUR)), base: { ...read(ctx) }, n: 0, seen: [] }),
  slow(ctx, s, dt) {
    const t = ctx.t, r = s.cur, tr = ctx.mod<TrafficState>('traffic'), now = read(ctx), b = s.base;
    const arr = up(now.land, b.land), dep = up(now.take, b.take); r.arr += arr; r.dep += dep; if (tr.rwy.use === '09') r.west += arr + dep; else r.east += arr + dep; if (tr.rwy.closed) r.closed += dt / 60;
    r.diverted += up(now.div, b.div); r.cancelled += up(now.can, b.can); r.pax += up(now.pax, b.pax); r.missed += up(now.missed, b.missed); r.bags += up(now.bags, b.bags); r.left += up(now.left, b.left); r.kwh += up(now.kwh, b.kwh); r.cost += up(now.cost, b.cost); r.co2 += up(now.co2, b.co2); r.fuel += up(now.fuel, b.fuel); r.wo += up(now.wo, b.wo); r.plan += up(now.plan, b.plan); r.cargo += up(now.cargo, b.cargo);
    for (const d of tr.done.slice(-20)) if (!s.seen.includes(d.id)) { s.seen.push(d.id); if (s.seen.length > 80) s.seen.shift(); flight(r, d); }
    const ev = ctx.state.events; for (let i = ev.length - 1; i >= 0 && ev[i]!.id >= b.ev; i--) { const e = ev[i]!; if (e.type === 'alarm_on') r.alarms[(ctx.reg.alarms.get(String(e.data?.code))?.prio ?? 4) - 1]!++; else if (e.type === 'command' && e.data?.cmd === 'alarm.ack') r.ack++; if (e.kind === 'safety') r.safety++; }
    s.n++; r.stands += (ctx.val('GSE-1.standsused') - r.stands) / Math.min(s.n, 720); r.wait = Math.max(r.wait, ctx.val('SEC-W.wait'), ctx.val('SEC-E.wait')); s.base = now;
    if (t % HOUR === 0) { s.h.push(r); if (s.h.length > 72) s.h.shift(); s.cur = blankRec(t); s.n = 0; }
  },
  view: () => undefined,
  query: (ctx, s, name, arg) => {
    if (name !== 'days') return [...s.h, s.cur];
    const today = Math.floor(ctx.t / DAY), n = Math.min(60, Math.max(1, Number(arg) || 7)), live = [...s.h, s.cur].filter((r) => r.t >= today * DAY);
    return [...Array.from({ length: n }, (_, i) => historyDay(ctx.state.cfg.seed, today - n + i, (today - n + i) * DAY)), live.slice(1).reduce(addRec, live[0]!)];
  },
};
export function addRec(a: Rec, b: Rec): Rec {
  const o = { ...a, reasons: { ...a.reasons }, alarms: [...a.alarms] as Rec['alarms'] };
  for (const k of Object.keys(b) as (keyof Rec)[]) { if (k === 't') continue; if (k === 'reasons') for (const [x, v] of Object.entries(b.reasons) as [Reason, number][]) o.reasons[x] = (o.reasons[x] ?? 0) + v; else if (k === 'alarms') b.alarms.forEach((v, i) => { o.alarms[i]! += v; }); else if (k === 'wait' || k === 'stands') o[k] = Math.max(o[k], b[k]); else o[k] += b[k]; }
  return o;
}
/** Typical day of this model, used to draw a history. It is synthetic: these days never ran. */
const DAY_NORMAL = { flights: 138, late: 0.05, delay: 2.4, pax: 45_000, missed: 12, wait: 11, bags: 37_500, left: 18, kwh: 103_000, fuel: 2_650, stands: 16, turnN: 62, turnW: 114, alarms: [0.4, 9, 14, 6] as const, cargo: 500 };
const REASON_SHARE: [Reason, number][] = [['handling', 0.24], ['late_arrival', 0.21], ['pax', 0.17], ['atc', 0.15], ['bags', 0.08], ['fuel', 0.07], ['weather', 0.05], ['aircraft', 0.03]];
export function historyDay(seed: number, day: number, midnight: number): Rec {
  let c = hashSeed(seed, `history-${day}`); const u = () => { const [v, n] = nextRandom(c); c = n; return v; }, N = DAY_NORMAL, wk = [0.94, 0.96, 1, 1.06, 1.08, 0.98, 1.04][((day % 7) + 7) % 7]!, k = wk * (0.96 + u() * 0.08), bad = u() < 0.12 ? 1.6 + u() : 0.8 + u() * 0.45, f = Math.round(N.flights * k);
  const r = blankRec(midnight), delay = f * N.delay * bad, west = u() < 0.75 ? 1 : u();
  r.arr = f; r.dep = f; r.late = Math.round(f * Math.min(0.5, N.late * bad)); r.delay = delay; for (const [x, v] of REASON_SHARE) r.reasons[x] = delay * v * (x === 'weather' && bad > 1.5 ? 4 : 0.7 + u() * 0.6);
  r.west = Math.round(2 * f * west); r.east = 2 * f - r.west; r.closed = u() < 0.4 ? Math.round(8 + u() * 14) : 0; r.diverted = bad > 1.7 ? Math.round(u() * 3) : 0; r.cancelled = bad > 1.9 ? 1 : 0; r.stands = Math.round(N.stands * k); r.nN = Math.round(f * 0.76); r.nW = Math.round(f * 0.19); r.turnN = r.nN * N.turnN * (0.97 + u() * 0.08); r.turnW = r.nW * N.turnW * (0.97 + u() * 0.08);
  r.pax = Math.round(N.pax * k * (0.96 + u() * 0.08)); r.missed = Math.round(N.missed * bad * (0.6 + u() * 0.8)); r.wait = N.wait * k * (0.85 + u() * 0.35); r.bags = Math.round(N.bags * k); r.left = Math.round(N.left * bad * (0.5 + u())); r.kwh = N.kwh * (0.93 + u() * 0.14); r.cost = r.kwh * 0.109; r.co2 = r.kwh * 0.37; r.fuel = N.fuel * k * (0.95 + u() * 0.1);
  r.alarms = N.alarms.map((a) => Math.round(a * bad * (0.5 + u()))) as Rec['alarms']; r.ack = r.alarms.reduce((a, b) => a + b, 0); r.wo = Math.round(4 + u() * 6); r.plan = Math.round(2 + u() * 3); r.safety = Math.round(u() * 3 * bad); r.cargo = Math.round(N.cargo * k);
  return r;
}
