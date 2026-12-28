import type { Ctx, Module } from '../context';
import type { CommandResult } from '../types';
import { PARKED, type Flight } from '../flights';
import { FUEL_PUMPS, FUEL_RATE, PITS, PUMP_LMIN, ROAD_TANKER_L, SECTIONS, TANK_M3, TRUCK_L, VALVES } from '@/seed/fuel';
import { TYPES } from '@/seed/fleet';
import { STAND, TANKS } from '@/seed/site';
import { GATES, PROGRESS, type StandsState } from './stands';
import type { TrafficState } from './traffic';
import type { WeatherState } from './weather';
import { oilToDrain } from './water';

/** A tank goes round: receive, settle, check for water, ready, in service. */
export type TankStep = 'receive' | 'settle' | 'ready' | 'service' | 'blocked';
export interface Tank { l: number; st: TankStep; at: number; water: number }
export interface Job { con: number; kg: number; need: number; truck: boolean; rate: number; veh?: string }
export interface Spill { l: number; total: number; t0: number; ev: number; stop?: number; drain: number }
export interface FuelState {
  tk: Record<string, Tank>; bar: number; esd?: { t: number; ev: number }; pump: Record<string, { on: boolean; man?: boolean; since: number }>; duty: number;
  open: Record<string, boolean>; sec: Record<string, { bar: number; live: boolean }>; job: Record<string, Job>; tr: Record<string, number>; pit: Record<string, number>; spill: Record<string, Spill>;
  bay: [number, number]; order: boolean; imb: number; test?: { t0: number; bar: Record<string, number> }; res?: { t: number; drop: Record<string, number> }; leakEv?: number; lowSince: number; flow: number;
  c: { start: number; received: number; given: number; leaked: number; spilled: number; water: number };
}
export type FuelView = FuelState & { rho: number; total: number };

/** Density of Jet A-1: warm fuel is lighter. */
export const density = (temp: number) => 0.804 - 0.00073 * (temp - 15);
const size = (f: Flight) => TYPES[f.type]!.size;
const litres = (s: FuelState) => Object.values(s.tk).reduce((a, k) => a + k.l, 0);
const inTrucks = (s: FuelState) => Object.values(s.tr).reduce((a, b) => a + b, 0);
/** Fuel that came in = fuel in tanks and trucks + fuel given away. The difference must stay zero. */
export const fuelBalance = (s: FuelState) => s.c.start + s.c.received - (litres(s) + inTrucks(s) + s.c.given + s.c.leaked + s.c.spilled + s.c.water);
export const pierSection = (stand: string) => SECTIONS.find((q) => q.pier === STAND.get(stand)!.pier)!.id;
/** Can this stand get fuel from the ground now? */
export const hydrant = (s: FuelState, stand: string) => !s.esd && s.sec[pierSection(stand)]!.bar > 3 && !s.pit[stand] && !s.spill[stand];

function take(s: FuelState, l: number): number {
  const id = Object.keys(s.tk).find((k) => s.tk[k]!.st === 'service'); if (!id) return 0;
  const k = s.tk[id]!, n = Math.min(l, Math.max(0, k.l - TANK_M3 * 20)); k.l -= n; return n; // the last 2% stay in the tank
}
const shut = (s: FuelState, v: string) => !s.open[v] || !!s.test || (!!s.esd && (v === 'V-1' || v === 'V-5'));

function stop(ctx: Ctx, s: FuelState, at: string) { if (s.esd) return; s.esd = { t: ctx.t, ev: ctx.emit('fu_esd', at, undefined, { kind: 'safety' }) }; }

function network(ctx: Ctx, s: FuelState) {
  const t = ctx.t, power = ctx.powered('P-F1'), svc = Object.values(s.tk).some((k) => k.st === 'service' && k.l > TANK_M3 * 25);
  const leak: Record<string, number> = {}; let lost = 0;
  for (const q of SECTIONS) { const v = ctx.fault(q.id, 'hydrant_leak'), b = s.sec[q.id]!.bar; leak[q.id] = v ? (120 + 420 * v) * Math.sqrt(Math.max(0, b) / 9) : 0; }
  // Which sections can the farm feed?
  const live = new Set<string>(), ok = (v: string) => !shut(s, v);
  if (ok('V-1')) { live.add('HS-1'); for (let i = 0; i < 3 && ok(VALVES[i + 1]!.id); i++) live.add(SECTIONS[i + 1]!.id); }
  if (ok('V-5')) { live.add('HS-4'); for (let i = 3; i > 0 && ok(VALVES[i]!.id); i--) live.add(SECTIONS[i - 1]!.id); }
  let demand = 0; for (const [id, j] of Object.entries(s.job)) if (!j.truck && j.rate > 0) { void id; demand += j.rate; }
  let leakFlow = 0; for (const q of SECTIONS) if (live.has(q.id)) leakFlow += leak[q.id]!;
  const Q = demand + leakFlow; s.flow += (Q - s.flow) * 0.4;
  // Pumps: one keeps the pressure, more start with the demand. A pump that trips gives its place to the next one.
  const well = (id: string) => power && !ctx.fault(id, 'pump_trip'), n = s.esd || s.test || !svc ? 0 : Math.min(3, Math.max(1, Math.ceil(Q / (PUMP_LMIN * 0.92))));
  const order = [0, 1, 2].map((i) => FUEL_PUMPS[(s.duty + i) % 3]!); let started = 0;
  for (const id of order) {
    const p = s.pump[id]!, auto = started < n && well(id) && p.man === undefined, on = s.esd || s.test ? false : p.man !== undefined ? p.man && well(id) && svc : auto;
    if (auto) started++;
    if (on !== p.on && (on ? true : t - p.since > 60 || !well(id) || !!s.esd || !!s.test || p.man !== undefined)) { p.on = on; p.since = t; if (!on && ctx.fault(id, 'pump_trip')) ctx.emit('fu_pump_trip', id, undefined, { cause: ctx.faultEvent(id, 'pump_trip') }); }
    ctx.alarm(id, 'FU_PUMP', !!ctx.fault(id, 'pump_trip'), ctx.faultEvent(id, 'pump_trip'));
  }
  const run = FUEL_PUMPS.filter((id) => s.pump[id]!.on && t - s.pump[id]!.since >= 3).length, filt = ['FF-1', 'FF-2'].reduce((a, id) => a + (ctx.fault(id, 'filter_block') ? 0.12 : 1), 0) / 2, cap = run * PUMP_LMIN * filt;
  const target = run ? 9.5 * Math.min(1, cap / Math.max(1, Q)) - 0.8 * Math.min(1, Q / 15000) : 0;
  if (run) s.bar += (target - s.bar) * 0.12; else s.bar = Math.max(0, s.bar - (Q > 60 || s.esd ? 0.35 : 0.004));
  for (const q of SECTIONS) {
    const x = s.sec[q.id]!; x.live = live.has(q.id);
    if (x.live) x.bar += (s.bar - 0.2 - 0.3 * Math.min(1, Q / 12000) - x.bar) * 0.25;
    else { let use = 0; for (const [id, j] of Object.entries(s.job)) if (!j.truck && j.rate > 0) { const f = ctx.mod<TrafficState>('traffic').flights[id]; if (f && pierSection(f.stand) === q.id) use += j.rate; } x.bar -= use > 0 ? 0.35 : leak[q.id]! > 0 ? 0.012 * (leak[q.id]! / 100) : 0.0002; }
    x.bar = Math.max(0, x.bar);
    if (leak[q.id]! > 0) { const got = Math.min(leak[q.id]! / 60, x.live ? take(s, leak[q.id]! / 60) : 0); s.c.leaked += got; lost += got; }
  }
  // Meters at the farm and at the aircraft must agree. A lasting difference is a leak.
  s.imb = Math.max(0, s.imb * (lost ? 0.99995 : 0.997) + lost);
  if (s.imb > 1500 && s.leakEv === undefined) s.leakEv = ctx.emit('fu_leak', 'FUEL-1', { l: Math.round(s.imb) }, { cause: ctx.state.faults.find((f) => f.active && f.type === 'hydrant_leak')?.ev, kind: 'safety' });
  if (s.imb < 100) s.leakEv = undefined;
  ctx.alarm('FUEL-1', 'FU_LEAK', s.leakEv !== undefined, s.leakEv); ctx.alarm('FUEL-1', 'FU_ESD', !!s.esd, s.esd?.ev);
  const why = s.esd?.ev ?? (!power ? ctx.supplyEvent('P-F1') : FUEL_PUMPS.map((id) => ctx.faultEvent(id, 'pump_trip')).find((x) => x !== undefined) ?? ctx.faultEvent('FF-1') ?? ctx.faultEvent('FF-2'));
  ctx.alarm('FUEL-1', 'FU_PRESS', s.bar < 6 && !s.test, why);
  // Tightness test: all valves close for two minutes. The section that loses pressure has the leak.
  if (s.test && t - s.test.t0 >= 120) { const b = s.test.bar; s.res = { t, drop: Object.fromEntries(SECTIONS.map((q) => [q.id, Math.max(0, b[q.id]! - s.sec[q.id]!.bar)])) }; const bad = SECTIONS.filter((q) => s.res!.drop[q.id]! > 0.5); s.test = undefined; ctx.emit(bad.length ? 'fu_test_bad' : 'fu_test_ok', bad[0]?.id ?? 'FUEL-1', undefined, bad[0] ? { cause: ctx.faultEvent(bad[0].id, 'hydrant_leak') } : {}); }
}

function tanks(ctx: Ctx, s: FuelState, dt: number) {
  const t = ctx.t, ids = Object.keys(s.tk), of = (st: TankStep) => ids.find((k) => s.tk[k]!.st === st), pct = (k: Tank) => k.l / (TANK_M3 * 10);
  const total = litres(s) / 1000, cap = TANK_M3 * ids.length;
  if (total < cap * 0.78) s.order = true; else if (total > cap * 0.9) s.order = false;
  // Road tankers fill the tank that receives. High level closes the valve at 95%.
  const rx = of('receive');
  for (const i of [0, 1] as const) {
    const bay = `BAY-${i + 1}`;
    if (s.bay[i] <= -600) s.bay[i] = s.order && rx ? ROAD_TANKER_L : -600; // the next tanker comes ten minutes later
    else if (s.bay[i] <= 0) s.bay[i] -= dt;
    else if (rx && ctx.powered(bay) && (pct(s.tk[rx]!) < 95 || (ctx.fault(rx, 'overfill') && pct(s.tk[rx]!) < 98.5))) { const n = Math.min(s.bay[i], (1700 * dt) / 60); s.bay[i] -= n; s.tk[rx]!.l += n; s.c.received += n; s.tk[rx]!.water += n * 0.00002; ctx.use(bay, 25); if (s.bay[i] <= 0) s.bay[i] = 0; } else ctx.use(bay, 0.5);
  }
  for (const id of ids) {
    const k = s.tk[id]!, bad = ctx.fault(id, 'tank_water');
    if (bad && k.water < 400) k.water = 400;
    if (k.st === 'receive' && pct(k) >= 94.5) step(ctx, k, id, 'settle');
    else if (k.st === 'settle' && t - k.at > 3 * 3600) step(ctx, k, id, k.water > 150 ? 'blocked' : 'ready'); // 3 h for a teaching day; a real tank often needs longer
    else if (k.st === 'blocked' && k.water <= 150) step(ctx, k, id, 'ready');
    else if (k.st === 'service' && pct(k) < 12) { const next = ids.find((q) => s.tk[q]!.st === 'ready'); if (next) { step(ctx, k, id, 'receive'); step(ctx, s.tk[next]!, next, 'service'); } }
    else if (k.st === 'service' && k.water > 150) { step(ctx, k, id, 'blocked'); const next = ids.find((q) => s.tk[q]!.st === 'ready'); if (next) step(ctx, s.tk[next]!, next, 'service'); }
    ctx.alarm(id, 'FU_WATER', k.water > 150, ctx.faultEvent(id, 'tank_water')); ctx.alarm(id, 'FU_HIGH', pct(k) > 96, ctx.faultEvent(id, 'overfill'));
    ctx.setPoint(`${id}.level`, pct(k)); ctx.setPoint(`${id}.volume`, k.l / 1000); ctx.setPoint(`${id}.watercut`, k.water);
  }
  if (!of('service')) { const n = of('ready'); if (n) step(ctx, s.tk[n]!, n, 'service'); }
  if (!of('receive') && !ids.some((k) => s.tk[k]!.st === 'settle')) { const n = ids.filter((k) => s.tk[k]!.st === 'ready' && pct(s.tk[k]!) < 60)[0]; if (n) step(ctx, s.tk[n]!, n, 'receive'); }
  ctx.alarm('FUEL-1', 'FU_LOW', total < cap * 0.2);
}
function step(ctx: Ctx, k: Tank, id: string, st: TankStep) { k.st = st; k.at = ctx.t; ctx.emit('fu_tank', id, { step: st }); }

function jobs(ctx: Ctx, s: FuelState, rho: number) {
  const tr = ctx.mod<TrafficState>('traffic'), st = ctx.mod<StandsState>('stands'), t = ctx.t;
  for (const id of Object.keys(s.job)) { const f = tr.flights[id]; if (!f || !PARKED.includes(f.st)) delete s.job[id]; }
  for (const f of Object.values(tr.flights)) {
    if (!f.tasks || !PARKED.includes(f.st)) continue;
    const x = f.tasks.find((q) => q.k === 'fuel')!; if (x.st === 2) { delete s.job[f.id]; continue; }
    const contact = STAND.get(f.stand)!.contact, free = contact && hydrant(s, f.stand);
    // Without the hydrant a truck must come. The first part of the fuel stays in the aircraft.
    if (contact && !free && !f.truck && !s.spill[f.stand] && t - s.lowSince > 60 && t >= f.std - 100 * 60) {
      f.truck = true; ctx.emit('fu_truck', undefined, { no: f.depNo, ac: f.id, stand: f.stand }, { cause: cause(ctx, s, f.stand) });
      for (const v of Object.values(st.v)) if (v.f === f.id && v.k === 'dispenser') { v.f = v.task = v.until = undefined; v.plan = undefined; }
      if (x.st === 1) { x.st = 0; const j = s.job[f.id]; if (j) { j.truck = true; j.con = 0; j.rate = 0; } }
    } else if (f.truck && free && x.st === 0 && !Object.values(st.v).some((v) => v.f === f.id && v.k === 'refueller')) f.truck = undefined;
    if (x.st !== 1) continue;
    const j = (s.job[f.id] ??= { con: 0, kg: (x.p / x.d) * f.fuel, need: f.fuel, truck: !contact || !!f.truck, rate: 0 });
    let gate = 1; for (const g of GATES) { const r = g(ctx, f, 'fuel'); if (r) gate = Math.min(gate, r.rate); }
    if (s.spill[f.stand]) gate = 0;
    if (j.con < 120) { j.con += gate; j.rate = 0; continue; }
    if (j.kg >= j.need - 0.5) { j.rate = 0; j.con += gate; continue; } // disconnect
    const base = FUEL_RATE[size(f)] * gate;
    if (j.truck) {
      const v = Object.values(st.v).find((q) => q.f === f.id && q.k === 'refueller' && !q.m && q.at === `${f.stand}:fuel`), got = v ? s.tr[v.id]! : 0;
      j.rate = v ? (base * 0.7) / rho : 0; if (v) j.veh = v.id;
      const l = Math.min(got, j.rate / 60, (j.need - j.kg) / rho); if (v) s.tr[v.id] = got - l; j.kg += l * rho; s.c.given += l;
      if (v && s.tr[v.id]! < 50) { v.f = v.task = v.until = undefined; x.st = 0; j.con = 0; } // empty: the next truck must come
    } else {
      const bar = s.sec[pierSection(f.stand)]!.bar, k = s.esd || s.test || s.pit[f.stand] || s.spill[f.stand] ? 0 : Math.min(1, Math.max(0, (bar - 2.5) / 4));
      j.rate = (base * k) / rho; const l = take(s, Math.min(j.rate / 60, (j.need - j.kg) / rho)); j.kg += l * rho; s.c.given += l;
    }
  }
  // Trucks fill up at the farm while they wait for the next job.
  for (const v of Object.values(st.v)) if (v.k === 'refueller') {
    s.tr[v.id] ??= 0;
    if (!v.f && !v.m && v.at === v.home && !v.dwell && s.tr[v.id]! < TRUCK_L * 0.7) { const n = take(s, TRUCK_L - s.tr[v.id]!); if (n > 0) { s.tr[v.id]! += n; v.dwell = Math.round(300 + n / 40); } }
  }
}
const cause = (ctx: Ctx, s: FuelState, stand: string): number | undefined => s.esd?.ev ?? s.spill[stand]?.ev ?? (ctx.powered('P-F1') ? s.leakEv ?? ctx.state.alarms['FUEL-1|FU_PRESS']?.ev : ctx.supplyEvent('P-F1'));

function spills(ctx: Ctx, s: FuelState) {
  const t = ctx.t, rescue = ctx.state.mods.rescue as { inc?: Record<string, { place: string; t1?: number }> } | undefined;
  for (const p of PITS) {
    const id = `PIT-${p.id}`, sev = ctx.fault(id, 'fuel_spill'); let x = s.spill[p.id];
    if (sev && !x) x = s.spill[p.id] = { l: 0, total: 0, t0: t, ev: ctx.emit('fu_spill', id, { stand: p.id }, { cause: ctx.faultEvent(id, 'fuel_spill'), kind: 'safety' }), drain: 0 };
    if (!x) { ctx.alarm(id, 'FU_SPILL', false); continue; }
    const bar = s.sec[pierSection(p.id)]!.bar;
    if (!x.stop && (bar < 0.6 || s.pit[p.id] || (s.esd && t - s.esd.t >= 5))) x.stop = t; // an emergency stop closes all pit valves
    if (!x.stop) { const n = take(s, ((250 + 700 * sev) / 60) * Math.min(1, bar / 8)); x.l += n; x.total += n; s.c.spilled += n; }
    // The fuelling team lets go of its safety handle. If the valve is stuck, somebody presses the emergency stop.
    if (!x.stop && t - x.t0 > 25 + 60 * sev) stop(ctx, s, id);
    const n = x.l * 0.0022; x.l -= n; x.drain += n; oilToDrain(ctx, n, x.ev);
    const crew = Object.values(rescue?.inc ?? {}).find((i) => i.place === p.id && i.t1 !== undefined);
    if (crew && x.stop) x.l = Math.max(0, x.l - 1.6);
    if (x.stop && x.l < 4 && t - x.t0 > 300) { ctx.emit('fu_spill_end', id, { l: Math.round(x.total) }, { cause: x.ev }); delete s.spill[p.id]; s.pit[p.id] = t; ctx.endFault(id, 'fuel_spill'); }
    ctx.alarm(id, 'FU_SPILL', !!s.spill[p.id], x.ev);
  }
}
/** A spill stops all work at the stand. */
GATES.push((ctx, f) => { const x = (ctx.state.mods.fuel as FuelState | undefined)?.spill[f.stand]; return x ? { rate: 0, why: 'spill', ev: x.ev, reason: 'fuel' } : undefined; });
PROGRESS.fuel = (ctx, f) => {
  const s = ctx.state.mods.fuel as FuelState | undefined, x = f.tasks!.find((q) => q.k === 'fuel')!; if (!s) return undefined; const j = s.job[f.id]; if (!j) return { p: x.p / x.d };
  const full = j.kg >= j.need - 0.5;
  return { p: Math.min(full && j.con >= 240 ? 1 : 0.985, ((full ? j.con : Math.min(120, j.con)) + (j.kg / j.need) * (x.d - 240)) / x.d) };
};

const no = (reason: string): CommandResult => ({ ok: false, reason });
export const fuel: Module<FuelState> = {
  id: 'fuel',
  init(ctx) {
    const lvl = [58, 88, 34], st: TankStep[] = ['service', 'ready', 'receive'], M = TANK_M3 * 10;
    const s: FuelState = {
      tk: Object.fromEntries(TANKS.map((k, i) => [k.id, { l: lvl[i]! * M, st: st[i]!, at: ctx.t, water: 20 }])), bar: 9, pump: Object.fromEntries(FUEL_PUMPS.map((id, i) => [id, { on: i === 0, since: ctx.t - 100 }])), duty: 0, open: Object.fromEntries(VALVES.map((v) => [v.id, true])),
      sec: Object.fromEntries(SECTIONS.map((q) => [q.id, { bar: 8.8, live: true }])), job: {}, tr: {}, pit: {}, spill: {}, bay: [ROAD_TANKER_L * 0.6, 0], order: true, imb: 0, lowSince: ctx.t - 1000, flow: 0, c: { start: 0, received: 0, given: 0, leaked: 0, spilled: 0, water: 0 },
    };
    for (const v of Object.values(ctx.mod<StandsState>('stands').v)) if (v.k === 'refueller') s.tr[v.id] = TRUCK_L * 0.95;
    s.c.start = litres(s) + inTrucks(s);
    return s;
  },
  step(ctx, s) {
    const rho = density(ctx.mod<WeatherState>('weather').temp);
    network(ctx, s); if (s.bar > 4) s.lowSince = ctx.t; spills(ctx, s); jobs(ctx, s, rho);
    if (ctx.t % 6 === 0) {
      ctx.setPoint('FUEL-1.stock', litres(s) / 1000); ctx.setPoint('FUEL-1.fuelflow', s.flow); ctx.setPoint('FUEL-1.bar', s.bar); ctx.setPoint('FUEL-1.rho', rho); ctx.setPoint('FUEL-1.imbalance', s.imb); ctx.setPoint('FUEL-1.given', (s.c.given * rho) / 1000);
      const on = FUEL_PUMPS.filter((id) => s.pump[id]!.on); for (const id of FUEL_PUMPS) { const q = on.includes(id) ? s.flow / on.length : 0; ctx.setPoint(`${id}.fuelflow`, q); ctx.use(id, on.includes(id) ? 35 + 75 * (q / PUMP_LMIN) : 0); }
      for (const id of ['FF-1', 'FF-2']) { const dp = ctx.fault(id, 'filter_block') ? 1.3 : 0.08 + 0.35 * (s.flow / 12000); ctx.setPoint(`${id}.dp`, dp); ctx.alarm(id, 'FU_FILTER', dp > 1, ctx.faultEvent(id, 'filter_block')); }
      for (const q of SECTIONS) ctx.setPoint(`${q.id}.bar`, s.sec[q.id]!.bar);
      const mv = ctx.fault('CP-1', 'cp_fail') || !ctx.powered('CP-1') ? -540 : -1080; ctx.setPoint('CP-1.potential', mv); ctx.alarm('CP-1', 'FU_CP', mv > -850, ctx.faultEvent('CP-1', 'cp_fail') ?? ctx.supplyEvent('CP-1'));
    }
  },
  slow: (ctx, s, dt) => tanks(ctx, s, dt),
  commands: {
    'fuel.estop': (ctx, s, c) => { if (s.esd) return no('already'); stop(ctx, s, c.target ?? 'FUEL-1'); return { ok: true }; },
    'fuel.reset': (_c, s) => { if (!s.esd) return no('no_change'); if (Object.values(s.spill).some((x) => x.l > 4)) return no('spill_open'); s.esd = undefined; return { ok: true }; },
    'fuel.valve': (_c, s, c) => { const id = c.target ?? '', on = Boolean(c.args?.on); if (!(id in s.open)) return no('not_found'); if (s.open[id] === on) return no('no_change'); s.open[id] = on; return { ok: true }; },
    'fuel.pit': (ctx, s, c) => { const id = (c.target ?? '').replace('PIT-', ''); if (!PITS.some((p) => p.id === id)) return no('not_found'); if (c.args?.on) { if (s.spill[id]) return no('spill_open'); if (!s.pit[id]) return no('no_change'); delete s.pit[id]; } else { if (s.pit[id]) return no('no_change'); s.pit[id] = ctx.t; } return { ok: true }; },
    'fuel.pump': (_c, s, c) => { const p = s.pump[c.target ?? '']; if (!p) return no('not_found'); p.man = c.args?.auto ? undefined : Boolean(c.args?.on); return { ok: true }; },
    'fuel.duty': (_c, s) => { s.duty = (s.duty + 1) % 3; return { ok: true }; },
    'fuel.test': (ctx, s) => { if (s.test || s.esd) return no('not_now'); s.test = { t0: ctx.t, bar: Object.fromEntries(SECTIONS.map((q) => [q.id, s.sec[q.id]!.bar])) }; ctx.emit('fu_test', 'FUEL-1'); return { ok: true }; },
    'fuel.drain': (ctx, s, c) => { const k = s.tk[c.target ?? '']; if (!k) return no('not_found'); if (k.water < 5) return no('no_change'); const n = Math.min(k.l, k.water); s.c.water += n; k.l -= n; k.water = 0; ctx.endFault(c.target ?? '', 'tank_water'); return { ok: true }; },
    'fuel.service': (ctx, s, c) => { const id = c.target ?? '', k = s.tk[id]; if (!k) return no('not_found'); if (k.st !== 'ready') return no('tank_not_ready'); for (const [q, x] of Object.entries(s.tk)) if (x.st === 'service') step(ctx, x, q, 'ready'); step(ctx, k, id, 'service'); return { ok: true }; },
  },
  view: (ctx, s) => ({ ...s, rho: density(ctx.mod<WeatherState>('weather').temp), total: litres(s) }),
};
