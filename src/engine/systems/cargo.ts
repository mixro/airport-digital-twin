import type { Ctx, Module } from '../context';
import { GONE, type Flight } from '../flights';
import { BUILDS, CARGO, DOCKS, SCANS } from '@/seed/cargo';
import { TYPES } from '@/seed/fleet';
import { areaUp } from './it';
import { PROGRESS } from './stands';
import type { TrafficState } from './traffic';
import type { WeatherState } from './weather';
import './baggage';

/**
 * Way out: road → yard → dock → scanq → scan → buildq → build → store → ramp → aboard.
 * Way in: ramp → checkq → scan → store → yard → dock → out. A lot that is too late stays in the store for the next freighter.
 */
export type LotStage = 'road' | 'yard' | 'dock' | 'scanq' | 'scan' | 'buildq' | 'build' | 'store' | 'ramp';
export interface Lot { i: number; f: string; n: number; cool: boolean; out: boolean; s: LotStage; t1: number; at?: string; warm?: number }
export interface CargoState {
  n: number; l: Record<string, Lot>; seen: Record<string, number>; done: Record<string, number>; // units of a flight that are aboard
  temp: number; box: boolean; first?: string; wait: Record<string, number>; etv: number;
  c: { in: number; flown: number; left: number; landed: number; out: number; spoiled: number };
}
const HORIZON = 8 * 3600;
const no = (reason: string) => ({ ok: false, reason });
const units = (f: Flight) => (f.cargo ? CARGO.freighter : TYPES[f.type]!.size === 'E' ? CARGO.belly : 0);
export const cutoff = (f: Flight) => f.std - (f.cargo ? CARGO.cut : CARGO.cut + 900);

function open(ctx: Ctx, s: CargoState, f: Flight) {
  const N = units(f), t = ctx.t; s.seen[f.id] = N; s.done[f.id] = 0;
  for (let k = 0; k < N; k += CARGO.lot) {
    const t1 = f.std - (3.6 + ctx.range('cargo', 0, 3.8)) * 3600, n = Math.min(CARGO.lot, N - k), late = t - t1;
    s.l[s.n] = { i: s.n++, f: f.id, n, cool: ctx.rng('cargo') < 0.25, out: true, s: late > 5400 || f.std - t < 9000 ? 'store' : 'road', t1: Math.max(t1, late > 0 ? t + ctx.range('cargo', 60, 2400) : t1) }; s.c.in += n;
  }
}
/** Machines that work now. Power, faults and the network of the cargo building decide. */
const scans = (ctx: Ctx) => SCANS.filter((id) => ctx.powered(id) && !ctx.fault(id, 'cargo_scan') && areaUp(ctx, 'SW-CG'));
const docks = (ctx: Ctx) => DOCKS.filter((id) => !ctx.fault(id, 'dock_block'));

export const cargo: Module<CargoState> = {
  id: 'cargo',
  init: () => ({ n: 1, l: {}, seen: {}, done: {}, temp: 4, box: false, wait: {}, etv: 0, c: { in: 0, flown: 0, left: 0, landed: 0, out: 0, spoiled: 0 } }),
  slow(ctx, s, dt) {
    const t = ctx.t, fl = ctx.mod<TrafficState>('traffic').flights, lots = Object.values(s.l), alive = (id: string) => { const f = fl[id]; return f && !GONE.includes(f.st) ? f : undefined; };
    for (const f of Object.values(fl)) {
      if (units(f) && s.seen[f.id] === undefined && f.std - t < HORIZON && f.std > t && !GONE.includes(f.st)) open(ctx, s, f);
      const key = `in:${f.id}`;
      if (units(f) && f.aibt && t > f.aibt + 900 && s.seen[key] === undefined) {
        const N = units(f); s.seen[key] = N; s.c.landed += N;
        for (let k = 0; k < N; k += CARGO.lot) s.l[s.n] = { i: s.n++, f: f.id, n: Math.min(CARGO.lot, N - k), cool: ctx.rng('cargo') < 0.25, out: false, s: 'ramp', t1: t + 240 * (1 + k / CARGO.lot) };
      }
    }
    for (const k of Object.keys(s.seen)) if (!fl[k.replace('in:', '')]) { delete s.seen[k]; delete s.done[k]; delete s.wait[k]; }
    // A flight that is gone or cancelled leaves its lots behind. They wait for the next freighter.
    const next = Object.values(fl).filter((f) => f.cargo && !GONE.includes(f.st) && !f.aobt && cutoff(f) > t + 1800).sort((a, b) => a.std - b.std)[0];
    for (const l of lots) if (l.out) {
      const f = alive(l.f);
      if (f && !f.aobt && (l.s === 'ramp' || t < cutoff(f) + (s.wait[f.id] ?? 0) + 60 || l.s === 'store')) continue;
      if (f && !f.aobt && f.cargo && t < f.std + 900) continue; // a freighter waits a short time
      if (l.f !== '') { s.c.left += l.n; if (l.s === 'ramp') { l.s = 'store'; } ctx.emit('cg_left', 'BLD-CG', { n: l.n }); l.f = ''; }
      if (next) l.f = next.id;
    }
    const by = (a: Lot, b: Lot) => Number(b.f === s.first) - Number(a.f === s.first) || (fl[a.f]?.std ?? 9e12) - (fl[b.f]?.std ?? 9e12) || a.i - b.i;
    const D = docks(ctx), X = scans(ctx), B = BUILDS.filter((id) => ctx.powered(id)), free = (list: string[]) => list.filter((id) => !lots.some((l) => l.at === id));
    const fill = (from: LotStage, to: LotStage, list: string[], dur: (l: Lot) => number) => { const f = free(list), q = lots.filter((l) => l.s === from && (from !== 'yard' || l.t1 <= t)).sort(by); for (const at of f) { const l = q.shift(); if (!l) break; l.s = to; l.at = at; l.t1 = t + dur(l); } };
    // A lot whose machine stops goes back into the queue.
    for (const l of lots) { if (l.s === 'scan' && !X.includes(l.at!)) { l.s = 'scanq'; delete l.at; } if (l.s === 'build' && !B.includes(l.at!)) l.t1 += dt; if (l.s === 'dock' && !D.includes(l.at!)) { l.s = 'yard'; delete l.at; } }
    const etv = ctx.powered('ETV-1') && !ctx.fault('ETV-1', 'etv_fail'), pace = etv ? 1 : 4; let ramps = lots.filter((l) => l.s === 'ramp' && l.out).length;
    for (const l of lots) {
      if (l.s === 'road' && t >= l.t1) { l.s = 'yard'; continue; }
      if (t < l.t1) continue;
      const f = fl[l.f];
      if (l.s === 'dock') { delete l.at; if (l.out) { l.s = 'scanq'; } else { s.c.out += l.n; delete s.l[l.i]; } }
      else if (l.s === 'scan') { delete l.at; if (l.out) l.s = 'buildq'; else { l.s = 'store'; l.t1 = t + ctx.range('cargo', 1800, 12_600); } }
      else if (l.s === 'build') { delete l.at; l.s = 'store'; }
      else if (l.s === 'ramp') { if (l.out) { if (f?.tasks && !f.aobt) { s.done[l.f] = (s.done[l.f] ?? 0) + l.n; s.c.flown += l.n; delete s.l[l.i]; } } else l.s = 'scanq'; }
      else if (l.s === 'store') { if (!l.out) { l.s = 'yard'; l.t1 = t; } else if (f?.aibt && !f.aobt && t > f.std - (f.cargo ? 5400 : 4500) && t > f.aibt + 1500 && ramps < (etv ? 4 : 1)) { l.s = 'ramp'; l.t1 = t + CARGO.move * pace * (0.6 + ramps * 0.4); ramps++; } }
    }
    fill('yard', 'dock', D, (l) => (CARGO.unload * l.n) / CARGO.lot); fill('scanq', 'scan', X, (l) => CARGO.scan * l.n); fill('buildq', 'build', B, () => CARGO.build);
    // Cold store: the machine holds the setpoint. Without it the outside air warms the room.
    const w = ctx.mod<WeatherState>('weather'), sp = ctx.setpoint('CST-1.temp', 4), run = ctx.powered('CST-1') && !ctx.fault('CST-1', 'cold_fail'), cool = Object.values(s.l).filter((l) => l.cool && l.s === 'store');
    s.temp += ((w.temp - s.temp) / 9000 + (run ? Math.max(-0.006, (sp - s.temp) * 0.004) : 0)) * dt; if (run && s.temp < sp) s.temp += (sp - s.temp) * 0.02 * dt;
    for (const l of cool) { l.warm = s.temp > CARGO.coolMax && !s.box ? (l.warm ?? 0) + dt : 0; if (l.warm > 3600) { l.cool = false; delete l.warm; s.c.spoiled += l.n; ctx.emit('cg_spoiled', 'CST-1', { n: l.n }, { cause: ctx.faultEvent('CST-1') ?? ctx.supplyEvent('CST-1') }); } }
    if (s.box && run && s.temp < sp + 1) s.box = false;
    // Loads, readings and alarms
    ctx.use('CST-1', run ? 14 + Math.max(0, w.temp - s.temp) * 1.7 : 0); ctx.use('ETV-1', etv && ramps ? 40 : etv ? 2 : 0);
    const now = Object.values(s.l), q = now.filter((l) => l.s === 'scanq').reduce((a, l) => a + l.n, 0), store = now.filter((l) => l.s === 'store').reduce((a, l) => a + l.n, 0), sum = (o: boolean) => now.filter((l) => l.out === o && l.s !== 'road').reduce((a, l) => a + l.n, 0);
    SCANS.forEach((id, i) => { const busy = now.some((l) => l.at === id); ctx.use(id, X.includes(id) ? (busy ? 18 : 3) : 0); ctx.setPoint(`${id}.cgqueue`, X.length ? (X.includes(id) ? Math.ceil((q + (i ? 0 : 1)) / X.length) : 0) : Math.ceil(q / 2)); ctx.alarm(id, 'CG_SCAN', !X.includes(id), ctx.faultEvent(id) ?? ctx.supplyEvent(id)); });
    for (const id of BUILDS) ctx.use(id, now.some((l) => l.at === id) ? 5 : 0.3); for (const id of DOCKS) { ctx.use(id, now.some((l) => l.at === id) ? 4 : 0.2); ctx.alarm(id, 'CG_DOCK', !!ctx.fault(id, 'dock_block'), ctx.faultEvent(id)); }
    ctx.setPoint('CST-1.temp', s.temp); ctx.setPoint('CST-1.units', now.filter((l) => l.cool && l.s === 'store').reduce((a, l) => a + l.n, 0)); ctx.setPoint('RACK-1.used', Math.min(100, (store * 100) / CARGO.rack));
    ctx.setPoint('BLD-CG.trucks', now.filter((l) => l.s === 'yard' || l.s === 'dock').length); ctx.setPoint('BLD-CG.export', sum(true)); ctx.setPoint('BLD-CG.import', sum(false)); ctx.setPoint('BLD-CG.cgleft', s.c.left);
    ctx.alarm('CST-1', 'CG_COLD', s.temp > CARGO.coolMax, ctx.faultEvent('CST-1') ?? ctx.supplyEvent('CST-1')); ctx.alarm('ETV-1', 'CG_ETV', !etv, ctx.faultEvent('ETV-1') ?? ctx.supplyEvent('ETV-1'));
    const risk = Object.values(fl).some((f) => f.cargo && !GONE.includes(f.st) && !f.aobt && f.std > t && cutoff(f) - t < 1200 && notReady(s, f.id) > CARGO.freighter * 0.25);
    ctx.alarm('BLD-CG', 'CG_CUT', risk, ctx.faultEvent('CGX-1') ?? ctx.faultEvent('CGX-2') ?? ctx.faultEvent('ETV-1'));
  },
  commands: {
    'cargo.first': (_c, s, c) => { if (c.target && s.seen[c.target] === undefined) return no('not_found'); if (c.target && s.first !== c.target) s.first = c.target; else delete s.first; return { ok: true }; },
    'cargo.cool': (_c, s) => { if (s.box) return no('already'); s.box = true; return { ok: true }; },
    'cargo.wait': (_c, s, c) => { const id = c.target ?? ''; if (s.seen[id] === undefined) return no('not_found'); if ((s.wait[id] ?? 0) >= 2700) return no('not_now'); s.wait[id] = (s.wait[id] ?? 0) + 900; return { ok: true }; },
  },
  view: (_c, s) => s,
};
/** Units of a flight that are still before the store. */
export const notReady = (s: CargoState, id: string) => Object.values(s.l).filter((l) => l.out && l.f === id && !['store', 'ramp'].includes(l.s)).reduce((a, l) => a + l.n, 0);

/** The loading of a freighter ends when its lots are aboard or the last loading time is over. */
const bags = PROGRESS.load;
PROGRESS.load = (ctx, f) => {
  const s = ctx.state.mods.cargo as CargoState | undefined; if (!s || !f.cargo) return bags?.(ctx, f);
  const left = Object.values(s.l).filter((l) => l.out && l.f === f.id && l.s !== 'road'), n = left.reduce((a, l) => a + l.n, 0), all = n + (s.done[f.id] ?? 0);
  return left.length && ctx.t < f.std - 600 + (s.wait[f.id] ?? 0) + (n > all * 0.2 ? 1200 : 0) ? { max: 0.96 } : undefined;
};
