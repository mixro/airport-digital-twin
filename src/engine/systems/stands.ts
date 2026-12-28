import type { Ctx, Module } from '../context';
import type { Flight, Reason, Task, TaskKey } from '../flights';
import { PARKED } from '../flights';
import { at, atRest, getPath, startMover, stepMover, type Mover } from '../motion';
import { TYPES } from '@/seed/fleet';
import { STAND, STANDS } from '@/seed/site';
import { addReason, flEvent, setState, type TrafficState } from './traffic';
import type { WeatherState } from './weather';

/** Number of vehicles of each kind. A shortage makes flights late. */
export const FLEET = { tug: 9, gpu: 10, stairs: 14, bus: 10, loader: 15, dolly: 15, catering: 9, cleaning: 8, water: 6, dispenser: 8, refueller: 7 } as const;
export type VehicleKind = keyof typeof FLEET;
export interface Vehicle {
  id: string; k: VehicleKind; home: string; at: string; m?: Mover;
  f?: string; task?: TaskKey; until?: TaskKey; // the job
  plan?: string[]; // places still to visit
  dwell?: number; // seconds to wait at the present place
  out?: boolean; // not available
  q?: number; // seconds in a queue
}
export interface StandsState { v: Record<string, Vehicle>; short: Partial<Record<VehicleKind, number>>; ctot: number; docked: Record<string, number> }

interface Need { k: VehicleKind; spot: string; until?: TaskKey }
interface Def { deps: TaskKey[]; dur: (f: Flight) => number; need?: (f: Flight) => Need[]; before?: (f: Flight) => number; reason: Reason }
const size = (f: Flight) => (f.type === 'T72' ? 0 : f.cargo ? 3 : TYPES[f.type]!.size === 'E' ? 2 : 1);
const contact = (f: Flight) => STAND.get(f.stand)!.contact;
const by = (f: Flight, v: [number, number, number, number]) => v[size(f)]! * 60;
const loaders = (f: Flight): Need[] => (size(f) >= 2 ? [{ k: 'loader', spot: 'loader', until: 'load' }, { k: 'loader', spot: 'loader2', until: 'load' }, { k: 'dolly', spot: 'dolly', until: 'load' }, { k: 'dolly', spot: 'dolly2', until: 'load' }] : [{ k: 'loader', spot: 'loader', until: 'load' }, { k: 'dolly', spot: 'dolly', until: 'load' }]);
const buses = (f: Flight): Need[] => (contact(f) || f.cargo ? [] : f.paxOut > 90 ? [{ k: 'bus', spot: 'bus' }, { k: 'bus', spot: 'bus2' }] : [{ k: 'bus', spot: 'bus' }]);
/** The turnaround: what depends on what, how long it takes and which vehicles it needs. */
export const TASKS: Record<TaskKey, Def> = {
  chocks: { deps: [], dur: () => 80, reason: 'handling' },
  gpu: { deps: ['chocks'], dur: () => 60, need: (f) => (contact(f) ? [] : [{ k: 'gpu', spot: 'gpu', until: 'bridgeoff' }]), reason: 'power' },
  bridge: { deps: ['chocks'], dur: (f) => (contact(f) ? 100 : 80), need: (f) => (contact(f) ? [] : [{ k: 'stairs', spot: 'stairs', until: 'bridgeoff' }]), reason: 'handling' },
  deboard: { deps: ['bridge'], dur: (f) => (f.cargo ? 60 : 60 + (f.paxIn / (size(f) === 2 ? 26 : 19)) * 60), need: buses, reason: 'pax' },
  unload: { deps: ['chocks'], dur: (f) => by(f, [8, 13, 24, 38]), need: loaders, reason: 'bags' },
  toilet: { deps: ['deboard'], dur: (f) => by(f, [6, 7, 14, 6]), need: () => [{ k: 'water', spot: 'toilet' }], reason: 'handling' },
  clean: { deps: ['deboard'], dur: (f) => by(f, [6, 10, 22, 4]), need: () => [{ k: 'cleaning', spot: 'cleaning' }], reason: 'handling' },
  cater: { deps: ['deboard'], dur: (f) => by(f, [5, 10, 22, 3]), need: (f) => (size(f) === 2 ? [{ k: 'catering', spot: 'catering' }, { k: 'catering', spot: 'catering2' }] : [{ k: 'catering', spot: 'catering' }]), reason: 'handling', before: (f) => f.std - 100 * 60 },
  fuel: { deps: ['deboard'], dur: (f) => 240 + (f.fuel / (size(f) >= 2 ? 1900 : 1050)) * 60, need: (f) => [{ k: contact(f) && !f.truck ? 'dispenser' : 'refueller', spot: 'fuel' }], reason: 'fuel', before: (f) => f.std - 100 * 60 },
  load: { deps: ['unload'], dur: (f) => by(f, [9, 14, 27, 40]), need: (f) => (f.night ? loaders(f) : []), reason: 'bags', before: (f) => f.std - by(f, [35, 45, 70, 90]) },
  board: { deps: ['clean', 'cater', 'fuel'], dur: (f) => (f.cargo ? 60 : 90 + (f.paxOut / (size(f) === 2 ? 17 : 11)) * 60), need: buses, reason: 'pax', before: (f) => f.std - by(f, [30, 38, 52, 20]) },
  doors: { deps: ['board', 'load', 'toilet', 'gpu'], dur: () => 90, reason: 'handling', before: (f) => f.std - 540 },
  tug: { deps: ['unload'], dur: () => 60, need: () => [{ k: 'tug', spot: 'tug', until: 'tug' }], reason: 'handling', before: (f) => f.std - 14 * 60 },
  bridgeoff: { deps: ['doors'], dur: () => 90, reason: 'handling' },
};
export const TASK_ORDER = Object.keys(TASKS) as TaskKey[];

/** Other systems can slow or stop a task. They return 0 to 1 and a reason. */
export type Gate = (ctx: Ctx, f: Flight, k: TaskKey) => { rate: number; why?: string; ev?: number; reason?: Reason } | undefined;
export const GATES: Gate[] = [
  // Lightning stops all work on the open apron.
  (ctx, f, k) => (contact(f) && (k === 'bridge' || k === 'bridgeoff') && !ctx.powered(`LV-P${f.stand[0]}-E`) ? { rate: 0, why: 'nopower', ev: ctx.supplyEvent(`LV-P${f.stand[0]}-E`), reason: 'power' } : undefined),
  (ctx, f, k) => { const w = ctx.mod<WeatherState>('weather'); return w.lightning && !(contact(f) && (k === 'deboard' || k === 'board' || k === 'clean')) ? { rate: 0, why: 'lightning', ev: w.ev, reason: 'weather' } : undefined; },
];

/** Real flows of people and bags drive a task: `p` is its progress, `max` holds it before the end. */
export const PROGRESS: Partial<Record<TaskKey, (ctx: Ctx, f: Flight) => { p?: number; max?: number } | undefined>> = {};

const tasks = (ctx: Ctx, f: Flight): Task[] => TASK_ORDER.map((k) => ({ k, st: 0, p: 0, d: Math.round(TASKS[k].dur(f) * (ctx.rng('turn') < 0.05 ? ctx.range('turn', 1.3, 1.9) : ctx.range('turn', 0.85, 1.12))), est: 0 }));
/** Predicts the end of the turnaround and marks the critical path. */
export function forecast(f: Flight, t: number): number {
  const T = f.tasks!, end: Partial<Record<TaskKey, number>> = {}, from: Partial<Record<TaskKey, TaskKey>> = {}, get = new Map(T.map((x) => [x.k, x]));
  const est = (k: TaskKey): number => {
    if (end[k] !== undefined) return end[k];
    const x = get.get(k)!, D = TASKS[k];
    if (x.st === 2) return (end[k] = x.t1!);
    let start = x.st === 1 ? t : Math.max(t, D.before?.(f) ?? 0);
    if (x.st === 0) for (const d of D.deps) { const e = est(d); if (e >= start) { start = e; from[k] = d; } }
    return (end[k] = start + x.d - x.p + (x.st === 0 && D.need?.(f).length ? 30 : 0));
  };
  let last: TaskKey | undefined, max = 0;
  for (const x of T) { x.crit = false; x.est = est(x.k); if (x.est > max) { max = x.est; last = x.k; } }
  for (let k = last; k; k = from[k]) get.get(k)!.crit = true;
  return max;
}

const homeOf = (k: VehicleKind, i: number, base: number) => { void k; return `G${(base + i) % 60}`; };
export const stands: Module<StandsState> = {
  id: 'stands',
  init(ctx) {
    const v: Record<string, Vehicle> = {};
    let base = 0;
    for (const [k, n] of Object.entries(FLEET) as [VehicleKind, number][]) { for (let i = 0; i < n; i++) { const id = `VH-${k}-${i + 1}`, h = homeOf(k, i, base); v[id] = { id, k, home: h, at: h }; } base += n; }
    // Aircraft that already stand here have done part of their turnaround.
    const s = ctx.mod<TrafficState>('traffic');
    for (const f of Object.values(s.flights)) if (f.st === 'onstand') {
      f.tasks = tasks(ctx, f);
      const fin: Partial<Record<TaskKey, number>> = {};
      for (const x of f.tasks) {
        const D = TASKS[x.k], a = Math.max(f.aibt!, D.before?.(f) ?? 0, ...D.deps.map((d) => fin[d]!)); fin[x.k] = a + x.d + 60;
        if (fin[x.k]! <= ctx.t) { x.st = 2; x.p = x.d; x.t0 = a; x.t1 = fin[x.k]!; }
      }
      f.ms[7] = f.aibt! + 60;
      const b = f.tasks.find((x) => x.k === 'board')!;
      if (b.st) { f.ms[10] = b.t0!; f.st = 'boarding'; }
    }
    return { v, short: {}, ctot: 0, docked: {} };
  },
  step(ctx, s) {
    const t = ctx.t, tr = ctx.mod<TrafficState>('traffic'), list = Object.values(s.v);
    // Vehicles
    const cars = list.filter((v) => v.m).map((v) => { const P = getPath(v.m!.p), a = at(P, v.m!.s), b = at(P, v.m!.s + 1), l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return { v, x: a.x, z: a.z, hx: (b.x - a.x) / l, hz: (b.z - a.z) / l }; });
    for (const v of list) {
      if (v.m) {
        const L = getPath(v.m.p).len, me = cars.find((c) => c.v === v);
        // Keep a gap to the vehicle in front that goes the same way. After 25 s the driver goes around it.
        let gap = Infinity;
        if (me && v.m.s > 6 && L - v.m.s > 30) for (const o of cars) {
          if (o === me || o.hx * me.hx + o.hz * me.hz < 0.6) continue;
          const dx = o.x - me.x, dz = o.z - me.z, ahead = dx * me.hx + dz * me.hz;
          if (ahead > 0.5 && ahead < 26 && Math.abs(dx * me.hz - dz * me.hx) < 1.6) gap = Math.min(gap, ahead);
        }
        v.q = gap < 14 && v.m.v < 0.5 ? (v.q ?? 0) + 1 : (v.q ?? 0) > 0 && gap < 26 ? v.q : undefined;
        stepMover(v.m, t - 1, gap < 26 && (v.q ?? 0) < 25 ? Math.min(L, v.m.s + Math.max(0, gap - 13)) : L);
        if (atRest(v.m, L)) { v.at = v.m.p.split('|')[2]!; v.m = undefined; v.dwell = v.at.startsWith('BS') ? 100 : 0; }
        continue;
      }
      if (v.dwell) { v.dwell--; continue; }
      if (v.plan?.length) { go(t, v, v.plan.shift()!); continue; }
      const f = v.f ? tr.flights[v.f] : undefined;
      if (v.f && (!f || jobDone(f, v))) {
        // A bus brings arriving passengers to the terminal before it is free again.
        if (v.k === 'bus' && v.task === 'deboard' && f) { v.plan = [`BS${STAND.get(f.stand)!.pier}${Number(v.id.split('-')[2]) % 6}`]; }
        v.f = v.task = v.until = undefined;
        continue;
      }
      if (!v.f && v.at !== v.home) go(t, v, v.home);
    }
    if (t % 2) return;
    s.short = {};
    const by_ = new Map<string, Vehicle[]>();
    for (const v of list) if (v.f) { const a = by_.get(v.f); if (a) a.push(v); else by_.set(v.f, [v]); }
    // Turnarounds
    const parked = Object.values(tr.flights).filter((f) => PARKED.includes(f.st)).sort((a, b) => a.std - b.std);
    for (const f of parked) {
      f.tasks ??= tasks(ctx, f);
      const T = f.tasks, done = (k: TaskKey) => T.find((x) => x.k === k)!.st === 2;
      if (t % 30 === 0 || f.tobt === undefined) { const e = forecast(f, t); if (f.tobt === undefined || Math.abs(e - f.tobt) > 60) { f.tobt = e; } f.tsat = Math.max(f.tobt, f.std - 60); f.ms[8] ??= f.std - 2400 <= t ? t : null; f.ms[9] ??= f.std - 1800 <= t ? t : null; }
      if (f.st === 'ready') continue;
      const mine = by_.get(f.id) ?? [];
      let block: { reason: Reason; ev?: number } | undefined;
      for (const x of T) {
        if (x.st === 2) continue;
        const D = TASKS[x.k], ready = D.deps.every(done), soon = D.deps.every((d) => T.find((y) => y.k === d)!.st > 0), early = t < (D.before?.(f) ?? 0);
        x.why = undefined;
        const need = D.need?.(f) ?? [];
        let here = 0;
        if (need.length && x.st === 0 && soon && !(t < (D.before?.(f) ?? 0) - 240)) here = call(s, f, x, need, mine);
        else if (need.length) here = x.st === 0 && !soon ? 0 : need.filter((n) => atSpot(mine, f, n)).length;
        if (x.st === 0) {
          if (!ready || early) continue;
          if (here < need.length) { x.why ??= 'drive'; if (x.crit) block = { reason: D.reason === 'fuel' ? 'fuel' : 'handling' }; continue; }
          x.st = 1; x.t0 = t;
          if (x.k === 'chocks') f.ms[7] = t;
          if (x.k === 'board') { f.ms[10] = t; setState(ctx, f, 'boarding'); flEvent(ctx, f, 'fl_boarding', f.depNo, { stand: f.stand }); }
        }
        let rate = 1;
        for (const g of GATES) { const r = g(ctx, f, x.k); if (r && r.rate < rate) { rate = r.rate; x.why = r.why; if (x.crit && rate < 0.5) block = { reason: r.reason ?? D.reason, ...(r.ev !== undefined ? { ev: r.ev } : {}) }; } }
        const flow = PROGRESS[x.k]?.(ctx, f);
        x.p = flow?.p !== undefined ? Math.max(x.p, flow.p * x.d) : Math.max(x.p, Math.min(x.d * (flow?.max ?? 1), x.p + 2 * rate));
        if (x.p >= x.d) { x.st = 2; x.t1 = t; }
        if (x.crit && !block) block = { reason: D.reason };
      }
      const want = done('bridgeoff') ? 0 : done('chocks') ? 1 : 0;
      s.docked[f.stand] = Math.min(1, Math.max(0, (s.docked[f.stand] ?? 0) + (want ? 0.02 : -0.03)));
      if (t > f.std) addReason(f, block?.reason ?? 'handling', 2, t, block?.ev);
      if (T.every((x) => x.st === 2)) { f.ms[11] = t; setState(ctx, f, 'ready'); }
      // Without ground power the aircraft runs its auxiliary power unit.
      if (!done('gpu') || GPU_OFF.some((g) => g(ctx, f))) f.apu += (TYPES[f.type]!.apu * 2) / 3600;
    }
    if (t % 10 === 0) {
      for (const S of STANDS) if (S.contact) { const f = parked.find((q) => q.stand === S.id); ctx.use(`STAND-${S.id}`, f && f.tasks!.find((q) => q.k === 'gpu')!.st === 2 && f.tasks!.find((q) => q.k === 'bridgeoff')!.st < 2 ? (S.size === 'E' ? 95 : 42) : 1); }
      ctx.setPoint('GSE-1.busy', (100 * list.filter((v) => v.f).length) / list.length); ctx.setPoint('GSE-1.standsused', parked.length);
      const late = tr.done.filter((x) => x.aobt && x.aobt > t - 7200); ctx.setPoint('GSE-1.avgdelay', late.length ? late.reduce((a, x) => a + Math.max(0, x.aobt! - x.std), 0) / late.length / 60 : 0);
      ctx.alarm('GSE-1', 'ST_SHORTAGE', Object.values(s.short).reduce((a, b) => a + b, 0) > 2, ctx.event(tr.rwy.ev)?.id);
    }
    for (const k of Object.keys(s.docked)) if (!parked.some((f) => f.stand === k) && (s.docked[k] = s.docked[k]! - 0.03) <= 0) delete s.docked[k];
  },
  commands: {
    'vehicle.out': (_c, s, c) => { const v = s.v[c.target ?? '']; if (!v) return { ok: false, reason: 'not_found' }; v.out = c.args?.on !== false; return { ok: true }; },
    'fleet.out': (_c, s, c) => { const k = String(c.args?.kind ?? ''), n = Number(c.args?.n ?? 0), l = Object.values(s.v).filter((v) => v.k === k); if (!l.length) return { ok: false, reason: 'not_found' }; l.forEach((v, i) => { v.out = i < n; }); return { ok: true }; },
  },
  view: (_c, s) => s,
};
/** Reasons why the ground power of a stand does not work. */
export const GPU_OFF: ((ctx: Ctx, f: Flight) => boolean)[] = [(ctx, f) => contact(f) && !ctx.powered(`STAND-${f.stand}`)];

function go(t: number, v: Vehicle, to: string) { if (v.at === to) return; v.m = startMover(t, `V|${v.at}|${to}`, 0, 0, v.m); }
const spotId = (f: Flight, n: Need) => `${f.stand}:${n.spot}`;
const atSpot = (mine: Vehicle[], f: Flight, n: Need) => { const id = spotId(f, n); return mine.some((v) => !v.m && !v.plan?.length && v.at === id); };
function jobDone(f: Flight, v: Vehicle): boolean {
  if (v.k === 'tug') return !(PARKED.includes(f.st) || f.st === 'pushback');
  if (!PARKED.includes(f.st)) return true;
  const x = f.tasks?.find((q) => q.k === (v.until ?? v.task));
  return !x || x.st === 2 || (v.k !== 'loader' && v.k !== 'dolly' ? false : v.task === 'unload' && f.night && f.tasks!.find((q) => q.k === 'unload')!.st === 2);
}
/** Sends vehicles to a task and returns how many have arrived. */
function call(s: StandsState, f: Flight, x: Task, need: Need[], mine: Vehicle[]): number {
  let here = 0;
  for (const n of need) {
    const dst = spotId(f, n), v = mine.find((q) => q.k === n.k && (q.plan?.[q.plan.length - 1] ?? (q.m ? q.m.p.split('|')[2] : q.at)) === dst);
    if (v) { if (!v.m && !v.plan?.length && v.at === dst) { here++; v.task = x.k; } continue; }
    const pool = Object.values(s.v).filter((q) => q.k === n.k && !q.f && !q.m && !q.plan?.length && !q.dwell && !q.out);
    if (!pool.length) { s.short[n.k] = (s.short[n.k] ?? 0) + 1; x.why = `no_${n.k}`; continue; }
    const best = pool[0]!;
    best.f = f.id; best.task = x.k; best.until = n.until; best.plan = [];
    if (n.k === 'bus' && x.k === 'board') best.plan.push(`BS${STAND.get(f.stand)!.pier}${Number(best.id.split('-')[2]) % 6}`);
    best.plan.push(dst); mine.push(best); best.dwell = 1 + (Number(best.id.split('-')[2]) % 4) * 2;
  }
  return here;
}
