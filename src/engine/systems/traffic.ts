import type { Ctx, Module } from '../context';
import type { DoneFlight, Flight, FlightState, Reason } from '../flights';
import { AIR, GONE, OUT, PARKED, PRE } from '../flights';
import { FINAL, NM, at, atRest, poseAt, dirOf, edgeBetween, getPath, other, startMover, stepMover, taxiRoute, type Runway } from '../motion';
import { CITY, TYPES } from '@/seed/fleet';
import { daySchedule, type Plan } from '@/seed/schedule';
import { ENTRIES, RAPID, STAND, STANDS, TAXI_EDGE, TAXI_EDGES, TAXI_NODE } from '@/seed/site';
import { DAY, localHour } from '../time';
import type { WeatherState } from './weather';
import type { NavState } from './navaids';
import type { AglState } from './agl';

export interface TrafficState {
  days: number[];
  flights: Record<string, Flight>;
  done: DoneFlight[];
  occ: Record<string, string>; // taxi segment or stand -> flight
  rwy: { use: Runway; next?: Runway; auto: boolean; closed: boolean; closedBy?: string; ev: number; landing?: string; dep?: string; lastDep?: { t: number; wake: string; type: string }; wind: number; lastLanding: number };
  autoPush: boolean; autoStand: boolean;
  closed: string[]; // segments closed by a person
  standsClosed: string[];
  lastFinal?: { id: string; t: number; type: string };
  inspect?: number; // end time of a runway inspection
  tow?: number; // end time of the recovery of a disabled aircraft or a blocked taxiway
  counts: { landings: number; takeoffs: number; goarounds: number; diversions: number; cancelled: number; occ: number[] };
  moves: number[]; // landings and take-offs of the last hour
  cat: number; // landing category in use: 0 = none, 1, 2
  tick: number;
}

/** Distance in nautical miles behind an aircraft in front. */
const WAKE_NM: Record<string, number> = { 'J>H': 5, 'J>M': 7, 'J>L': 8, 'H>H': 4, 'H>M': 5, 'H>L': 6, 'M>L': 5 };
export const wakeNm = (lead: string, follow: string) => WAKE_NM[`${lead}>${follow}`] ?? 3;
/** Time between two take-offs in seconds. */
export const wakeTime = (lead: string, follow: string) => (lead === 'J' ? (follow === 'J' ? 60 : follow === 'H' ? 120 : 180) : lead === 'H' ? (follow === 'H' ? 90 : 120) : lead === 'M' && follow === 'L' ? 120 : 60);

export const standEdge = (stand: string) => edgeBetween(laneNode(stand), `S${stand}`);
export const laneNode = (stand: string) => { const s = STAND.get(stand)!; return s.lane === 'B' ? `B${s.nose[0]}` : `${s.lane}${s.nose[1]}`; };
const edgeLen = new Map(TAXI_EDGES.map((e) => { const a = TAXI_NODE.get(e.a)!, b = TAXI_NODE.get(e.b)!; return [e.id, Math.hypot(a.x - b.x, a.z - b.z)]; }));

// Time from the start of the final to every distance, for each type. It is a pure function, so it is outside the state.
const clocks = new Map<string, Float64Array>();
const STEP = 100;
export function finalClock(type: string): Float64Array {
  let c = clocks.get(type);
  if (!c) {
    const p = `A|09|X2|A912|${type}|0`, m = startMover(0, p, 0, 92), thr = getPath(p).mark.thr!;
    c = new Float64Array(Math.ceil(thr / STEP) + 2).fill(0);
    let t = 0, i = 0;
    while (i < c.length) { const s0 = m.s; stepMover(m, t, 1e9); while (i < c.length && i * STEP <= m.s) { c[i] = t + (i * STEP - s0) / Math.max(1, m.s - s0); i++; } t++; }
    clocks.set(type, c);
  }
  return c;
}
const thrTime = (type: string) => finalClock(type)[Math.round(FINAL / STEP)]!;
const timeAt = (type: string, s: number) => { const c = finalClock(type), i = Math.min(c.length - 2, Math.max(0, Math.floor(s / STEP))); return c[i]! + (c[i + 1]! - c[i]!) * (s / STEP - i); };
const distAt = (type: string, t: number) => { const c = finalClock(type); let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m]! <= t) lo = m; else hi = m; } return lo * STEP; };
/** Seconds until an aircraft on final crosses the threshold. */
export const toThreshold = (f: Flight) => (f.m ? thrTime(f.type) - timeAt(f.type, f.m.s) : Infinity);
const thrMark = (f: Flight) => getPath(f.m!.p).mark.thr!;

export const isWet = (w: WeatherState) => w.rain > 1;
/** Headwind on a runway in knots. A negative value is a tailwind. */
export const headwind = (w: WeatherState, rw: Runway) => w.windKt * Math.cos(((w.windDir - (rw === '09' ? 90 : 270)) * Math.PI) / 180);
export const crosswind = (w: WeatherState) => Math.abs(w.windKt * Math.cos((w.windDir * Math.PI) / 180));

export function setState(ctx: Ctx, f: Flight, st: FlightState) { f.st = st; f.since = ctx.t; f.why = undefined; f.whyEv = undefined; }
export function flEvent(ctx: Ctx, f: Flight, type: string, no: string, data: Record<string, string | number> = {}, cause?: number) {
  f.ev = ctx.emit(type, undefined, { no, ac: f.id, ...data }, { cause: cause ?? f.ev });
  return f.ev;
}
const wait = (f: Flight, why: string, ev?: number) => { if (f.why !== why) { f.why = why; f.whyEv = ev; } };

// ---------------------------------------------------------------- stands
const window_ = (f: Flight, t: number): [number, number] => [f.aibt ?? (PRE.includes(f.st) ? Math.max(f.sta, f.eta + 540) : t) - 300, Math.max(f.std, f.tobt ?? 0, PARKED.includes(f.st) ? t : 0) + 780];
/** Finds a stand that is free in the time window of the flight. Contact stands come first. */
export function findStand(ctx: Ctx, s: TrafficState, f: Flight, now = false): string | null {
  const T = TYPES[f.type]!, [a, b] = window_(f, ctx.t);
  let best: string | null = null, score = Infinity;
  for (const q of STANDS) {
    if (!!q.cargo !== f.cargo || (T.size === 'E' && q.size !== 'E') || s.standsClosed.includes(q.id)) continue;
    if (now && s.occ[standEdge(q.id)] && s.occ[standEdge(q.id)] !== f.id) continue;
    let ok = true;
    for (const o of Object.values(s.flights)) {
      if (o.id === f.id || o.stand !== q.id || GONE.includes(o.st) || OUT.includes(o.st)) continue;
      const [c, d] = window_(o, ctx.t);
      if (a < d && c < b) { ok = false; break; }
    }
    if (!ok) continue;
    const k = (q.contact ? 0 : 100) + (q.size !== T.size ? 60 : 0) + (f.type === 'T72' && q.contact ? 40 : 0) + (STANDS.indexOf(q) * 7 + f.sta / 300) % 13;
    if (k < score) { score = k; best = q.id; }
  }
  return best;
}
export function moveStand(ctx: Ctx, s: TrafficState, f: Flight, stand: string, cause?: number): boolean {
  if (stand === f.stand) return true;
  const old = f.stand;
  if (f.m && f.route) {
    if (!['final', 'landed', 'taxiin'].includes(f.st)) return false;
    const i = Math.max(0, f.own - 2), from = f.route[i];
    if (!from || from.startsWith('S')) return false;
    const tail = taxiRoute(from, `S${stand}`, f.rw!, true, closedSet(ctx, s));
    if (!tail) return false;
    f.stand = stand;
    setArrival(f, [...f.route.slice(0, i), ...tail], f.m.p.endsWith('|1'));
  } else if (f.m || !PRE.includes(f.st)) return false;
  f.stand = stand;
  flEvent(ctx, f, 'fl_stand', f.arrNo, { from: old, to: stand }, cause);
  return true;
}

// ---------------------------------------------------------------- taxiways
export const twyAsset = (edge: string) => `TWY-${edge}`;
export function closedSet(ctx: Ctx, s: TrafficState): Set<string> {
  const c = new Set(s.closed);
  for (const f of ctx.state.faults) if (f.active && f.target.startsWith('TWY-')) c.add(f.target.slice(4));
  const ext = ctx.state.mods.water as { flooded?: string[] } | undefined;
  for (const e of ext?.flooded ?? []) c.add(e);
  return c;
}
function setArrival(f: Flight, route: string[], wet: boolean) {
  const x = RAPID.find((q) => q.n === f.exit)!;
  f.route = route;
  f.edges = [edgeBetween(`R${x.x}`, `H${x.x}`), edgeBetween(`H${x.x}`, `A${x.to}`)]; f.ends = ['clear', route[0]!];
  for (let i = 1; i < route.length; i++) { f.edges.push(edgeBetween(route[i - 1]!, route[i]!)); f.ends.push(route[i]!); }
  const p = `A|${f.rw}|${f.exit}|${route.join(',')}|${f.type}|${wet ? 1 : 0}`;
  if (f.m) f.m.p = p;
  return p;
}
const markOf = (f: Flight, i: number) => getPath(f.m!.p).mark[f.ends![i]!] ?? 0;
const free = (s: TrafficState, f: Flight, e: string, closed: Set<string>) => (!s.occ[e] || s.occ[e] === f.id) && !closed.has(e);
/** Reserves the next segments. Short segments are taken together with the next one, so nobody stops across a junction. */
function reserve(ctx: Ctx, s: TrafficState, f: Flight, closed: Set<string>) {
  const E = f.edges!;
  while (f.own < E.length) {
    const from = f.own ? markOf(f, f.own - 1) : 0;
    if (from - f.m!.s > 320) return;
    const arr = f.st === 'landed' || f.st === 'taxiin' || f.st === 'final';
    if (arr && f.own === 2 && s.occ[E[E.length - 1]!] && s.occ[E[E.length - 1]!] !== f.id) {
      if (s.autoStand && ctx.t % 20 === 0) { const n = findStand(ctx, s, f, true); if (n) { moveStand(ctx, s, f, n, s.flights[s.occ[E[E.length - 1]!]!]?.ev); return; } }
      return wait(f, 'stand', s.flights[s.occ[E[E.length - 1]!]!]?.ev);
    }
    let j = f.own;
    while (j < E.length - 1 && edgeLen.get(E[j]!)! < 120) j++;
    for (let i = f.own; i <= j; i++) if (!free(s, f, E[i]!, closed)) {
      const shut = closed.has(E[i]!);
      if (shut && ctx.t % 20 === 0 && f.route) reroute(ctx, f, closed);
      return wait(f, shut ? 'twy_closed' : 'traffic', shut ? ctx.faultEvent(twyAsset(E[i]!)) : s.flights[s.occ[E[i]!]!]?.ev);
    }
    for (let i = f.own; i <= j; i++) s.occ[E[i]!] = f.id;
    f.own = j + 1;
    if (f.why === 'traffic' || f.why === 'stand' || f.why === 'twy_closed') f.why = undefined;
  }
}
/** Finds another way from the last reserved junction. */
function reroute(ctx: Ctx, f: Flight, closed: Set<string>, via?: string): boolean {
  const arr = f.st === 'landed' || f.st === 'taxiin' || f.st === 'final', off = arr ? 2 : f.edges!.length - (f.route!.length - 1);
  const i = Math.max(0, f.own - off), from = f.route![i], to = f.route![f.route!.length - 1]!;
  if (!from) return false;
  const tail = taxiRoute(from, to, f.rw!, arr, closed, via);
  if (!tail) return false;
  const route = [...f.route!.slice(0, i), ...tail];
  if (new Set(route).size !== route.length || route.join() === f.route!.join()) return false;
  if (arr) setArrival(f, route, f.m!.p.endsWith('|1'));
  else { f.route = route; const pre = f.edges!.slice(0, off); f.edges = pre; f.ends = f.ends!.slice(0, off); for (let k = 1; k < route.length; k++) { f.edges.push(edgeBetween(route[k - 1]!, route[k]!)); f.ends.push(route[k]!); } f.m!.p = `D|${f.stand}|${route.join(',')}|${f.rw}|${f.type}`; }
  flEvent(ctx, f, 'fl_reroute', arr ? f.arrNo : f.depNo, {});
  return true;
}
function release(s: TrafficState, f: Flight, len: number) {
  const P = getPath(f.m!.p);
  while (f.rel < f.own - (f.st === 'taxiin' ? 1 : 0) && f.m!.s - len > (P.mark[f.ends![f.rel]!] ?? 0) + 5) { const e = f.edges![f.rel]!; if (s.occ[e] === f.id) delete s.occ[e]; f.rel++; }
}
export function releaseAll(s: TrafficState, f: Flight, keep?: string) { for (const e of Object.keys(s.occ)) if (s.occ[e] === f.id && e !== keep) delete s.occ[e]; }

// ---------------------------------------------------------------- schedule
function link(plans: Plan[]): Map<string, string> {
  const out = new Map<string, string>(), used = new Set<string>();
  for (const p of plans) {
    if (p.night) continue;
    const nm = CITY.get(p.to)!.nm, back = p.std + 2 * ((nm / 430) * 3600 + 1300) + 3000;
    const q = plans.find((o) => !used.has(o.id) && o.type === p.type && o.airline === p.airline && o.sta >= back && o.sta < back + 5400 && o.from === p.to) ?? plans.find((o) => !used.has(o.id) && o.type === p.type && o.airline === p.airline && o.sta >= back && o.sta < back + 2400);
    if (q) { used.add(q.id); out.set(q.id, p.id); }
  }
  return out;
}
function addDay(ctx: Ctx, s: TrafficState, day: number) {
  s.days.push(day);
  const plans = daySchedule(ctx.state.cfg.seed, day, ctx.state.cfg.traffic), links = link(plans);
  for (const p of plans) {
    if (day === Math.min(...s.days) && s.days.length === 1 && !p.night) continue;
    const u = ctx.rng('delay'), late = u < 0.1 ? ctx.range('delay', 900, 2700) : ctx.range('delay', -420, 420), T = TYPES[p.type]!;
    const prev = links.get(p.id), nm = CITY.get(p.to)!.nm;
    const f: Flight = { ...p, ...(prev ? { prev, reg: s.flights[prev]?.reg ?? plans.find((x) => x.id === prev)!.reg } : {}), st: 'scheduled', since: ctx.t, ev: 0, stand: '', eta: p.sta - 560 + Math.round(late), own: 0, rel: 0, ms: Array.from({ length: 16 }, () => null), reasons: {}, fuel: Math.round(Math.min(T.tank, (nm + 260) * T.burn) * (p.night ? 1 : 0.92)), apu: 0 };
    s.flights[f.id] = f;
    // Slot coordination: a flight without a free stand is planned later.
    for (let k = 0; k < 24 && !f.stand; k++) { f.stand = findStand(ctx, s, f) ?? ''; if (!f.stand) { f.sta += 600; f.eta += 600; if (!f.night) f.std += 600; } }
    f.stand ||= STANDS.find((q) => (T.size === 'C' || q.size === 'E') && !!q.cargo === p.cargo && !q.contact)!.id;
  }
}
/** Flights whose aircraft already stands at the airport when the session starts. */
function prefill(ctx: Ctx, s: TrafficState) {
  for (const f of Object.values(s.flights)) {
    if (f.sta > ctx.t - 240) { if (f.eta < ctx.t) f.eta = ctx.t + ((f.sta * 7) % 400); continue; }
    const e = f.stand && standEdge(f.stand);
    if (f.std < ctx.t + 420 || s.occ[e]) { delete s.flights[f.id]; continue; }
    s.occ[e] = f.id; f.ata = f.sta - 300; f.aibt = f.sta; f.st = 'onstand'; f.since = f.sta; f.rw = '09';
    for (const i of [0, 1, 2, 3, 4, 5, 6]) f.ms[i] = f.sta - [10800, 7200, 5400, 2400, 560, 300, 0][i]!;
    f.m = startMover(ctx.t, `P|${f.stand}|09|${f.type}`);
  }
}

// ---------------------------------------------------------------- module
const count = (s: TrafficState, st: FlightState[]) => { let n = 0; for (const f of Object.values(s.flights)) if (st.includes(f.st)) n++; return n; };
export function runwayBlocked(ctx: Ctx, s: TrafficState): string | undefined {
  for (const k of ['rwy_debris', 'rwy_disabled', 'rwy_incursion', 'rwy_birds']) if (ctx.fault('RWY-1', k)) return k;
  const r = ctx.state.mods.rescue as { rwy?: string | undefined } | undefined;
  return r?.rwy ?? (s.rwy.closed ? 'closed' : undefined);
}
/** Landing category of the runway in use: the navigation model checks signals, lights, sensors and power. */
const category = (ctx: Ctx, s: TrafficState): number => ctx.mod<NavState>('navaids').cat[s.rwy.use];
/** If the equipment is the reason that nobody can land, name the equipment and not the weather. */
function noLanding(ctx: Ctx, s: TrafficState): { why: 'weather' | 'equipment'; ev: number } {
  const w = ctx.mod<WeatherState>('weather'), best = minima(s.rwy.use === '09' ? 2 : 1), n = ctx.mod<NavState>('navaids');
  return s.cat < (s.rwy.use === '09' ? 2 : 1) && w.vis >= best.rvr && w.ceiling >= best.dh && w.gustKt < 45 && crosswind(w) < (isWet(w) ? 25 : 33) ? { why: 'equipment', ev: n.ev[s.rwy.use] } : { why: 'weather', ev: w.ev };
}
export function minima(cat: number): { rvr: number; dh: number } { return cat === 2 ? { rvr: 300, dh: 100 } : cat === 1 ? { rvr: 550, dh: 200 } : { rvr: 3000, dh: 600 }; }
export function canLand(ctx: Ctx, s: TrafficState): boolean { const w = ctx.mod<WeatherState>('weather'), m = minima(s.cat); return w.vis >= m.rvr && w.ceiling >= m.dh && w.gustKt < 45 && crosswind(w) < (isWet(w) ? 25 : 33); }
/** Did a person switch the stop bar in front of this aircraft on? */
function barsHeld(ctx: Ctx, f: Flight): boolean { const man = ctx.mod<AglState>('agl').man; if (!Object.values(man).some(Boolean) || !f.m) return false; const x = poseAt(f.m, ctx.t, 0).x; return ENTRIES.some((e) => man[e.n] && Math.abs(e.x - x) < 60); }
const RFF = (ctx: Ctx, f: Flight) => { const r = ctx.state.mods.rescue as { cat?: number } | undefined; return r?.cat === undefined || r.cat >= (TYPES[f.type]!.size === 'E' ? 9 : 6) || !!f.emergency; };

export const traffic: Module<TrafficState> = {
  id: 'traffic',
  init(ctx) {
    const s: TrafficState = { days: [], flights: {}, done: [], occ: {}, rwy: { use: '09', auto: true, closed: false, ev: 0, wind: 0, lastLanding: -1e9 }, autoPush: true, autoStand: true, closed: [], standsClosed: [], counts: { landings: 0, takeoffs: 0, goarounds: 0, diversions: 0, cancelled: 0, occ: [] }, moves: [], cat: 2, tick: 0 };
    const w = ctx.mod<WeatherState>('weather');
    if (headwind(w, '09') < -5 && w.vis > 1500) s.rwy.use = '27';
    const d = Math.floor(ctx.t / DAY);
    addDay(ctx, s, d - 1); addDay(ctx, s, d); if (localHour(ctx.t) >= 16) addDay(ctx, s, d + 1);
    prefill(ctx, s);
    return s;
  },
  step(ctx, s) {
    const t = ctx.t, w = ctx.mod<WeatherState>('weather'), R = s.rwy, wet = isWet(w), closed = closedSet(ctx, s), fl = Object.values(s.flights);
    if (t % 60 === 0) {
      const d = Math.floor(t / DAY);
      if (localHour(t) >= 16 && !s.days.includes(d + 1)) addDay(ctx, s, d + 1);
      s.days = s.days.filter((x) => x >= d - 1);
      chooseRunway(ctx, s, w);
      for (const f of fl) if (GONE.includes(f.st) && t - f.since > 1800) { delete s.flights[f.id]; }
      s.done = s.done.filter((x) => x.std > t - 2 * DAY);
    }
    // Runway closures
    const block = runwayBlocked(ctx, s), blockEv = ctx.faultEvent('RWY-1') ?? R.ev;
    if (block !== R.closedBy) { R.closedBy = block; R.ev = ctx.emit(block ? 'rwy_closed' : 'rwy_open', 'RWY-1', block ? { reason: block } : undefined, { cause: ctx.faultEvent('RWY-1') ?? R.ev, kind: 'safety' }); }
    ctx.alarm('RWY-1', 'TR_INCURSION', block === 'rwy_incursion', blockEv); ctx.alarm('RWY-1', 'TR_DEBRIS', block === 'rwy_debris', blockEv);
    ctx.alarm('RWY-1', 'TR_BIRDS', block === 'rwy_birds', blockEv); ctx.alarm('RWY-1', 'TR_DISABLED', block === 'rwy_disabled', blockEv);
    if ((block === 'rwy_debris' || block === 'rwy_birds') && !s.inspect && t - (ctx.event(blockEv)?.t ?? t) > 180) { s.inspect = t + 360; ctx.emit('rwy_inspect', 'RWY-1', undefined, { cause: blockEv }); }
    if (block === 'rwy_incursion' && t - (ctx.event(blockEv)?.t ?? t) > 150) clearFaults(ctx, 'rwy_incursion');
    // A recovery team needs 40 minutes. Without an order it is called 20 minutes late.
    const stuck = ctx.state.faults.find((f) => f.active && (f.type === 'rwy_disabled' || f.type === 'twy_blocked') && f.ev !== undefined);
    if (stuck && s.tow === undefined && t - stuck.start > 1200) { s.tow = t + 2400; ctx.emit('rwy_tow', stuck.target, undefined, { cause: stuck.ev }); }
    if (s.tow !== undefined && (!stuck || t >= s.tow)) { s.tow = undefined; clearFaults(ctx, 'rwy_disabled', 'twy_blocked'); }
    if (s.inspect && t >= s.inspect) { s.inspect = undefined; clearFaults(ctx, 'rwy_debris', 'rwy_birds'); }

    if (t % 5 === 0) {
      for (const f of ctx.state.faults) if (f.active && f.type === 'twy_blocked') ctx.alarm(f.target, 'TR_TWY_BLOCKED', true, f.ev);
      for (const a of Object.values(ctx.state.alarms)) if (a.code === 'TR_TWY_BLOCKED' && a.active && !ctx.fault(a.asset, 'twy_blocked')) ctx.alarm(a.asset, a.code, false);
      ctx.setPoint('RWY-1.moves', s.moves.length); ctx.setPoint('RWY-1.occupancy', s.counts.occ.length ? s.counts.occ.reduce((a, b) => a + b, 0) / s.counts.occ.length : 0);
      ctx.setPoint('RWY-1.holding', count(s, ['holding'])); ctx.setPoint('RWY-1.headwind', headwind(w, R.use)); ctx.setPoint('RWY-1.crosswind', crosswind(w));
      while (s.moves.length && s.moves[0]! < t - 3600) s.moves.shift();
    }
    s.cat = category(ctx, s);
    const land = canLand(ctx, s), nl = noLanding(ctx, s);
    ctx.alarm('RWY-1', 'TR_NO_LANDING', !land && !block, nl.ev);
    if (R.next && !fl.some((f) => AIR.includes(f.st) || f.st === 'landed' || OUT.includes(f.st))) { R.use = R.next; R.next = undefined; R.ev = ctx.emit('rwy_change', 'RWY-1', { rw: R.use }, { cause: R.wind }); }

    // Arrivals: who may start the final approach?
    const inbound: Flight[] = [], finals: Flight[] = [];
    let taxiing = 0, waiting = 0, depDemand = 0;
    for (const f of fl) {
      if (f.st === 'scheduled') {
        for (const [i, k] of [[0, 10800], [1, 7200]] as const) if (f.ms[i] === null && t >= f.std - k) f.ms[i] = t;
        const p = f.prev ? s.flights[f.prev] : undefined;
        if (p && !GONE.includes(p.st) && t % 60 === 0) { const need = Math.max(t, p.tobt ?? 0, p.std) + 2 * ((CITY.get(p.to)!.nm / 430) * 3600 + 1300) + 2400; if (need - 560 > f.eta) { f.eta = need - 560; f.whyEv = p.ev; } }
        if (t >= f.eta - 2400) { f.ms[2] ??= f.eta - Math.round((CITY.get(f.from)!.nm / 430) * 3600); setState(ctx, f, 'inbound'); }
      }
      if (f.st === 'inbound' || f.st === 'holding') { if (f.ms[3] === null && t >= f.eta - 1500) f.ms[3] = t; if (t >= f.eta) inbound.push(f); }
      else if (f.st === 'final' && f.m!.s < thrMark(f)) finals.push(f);
      else if (f.st === 'taxiout' || f.st === 'startup') taxiing++;
      else if (f.st === 'holdpoint' || f.st === 'lineup') { taxiing++; depDemand++; }
      if (f.st === 'pushback') taxiing++;
      if (f.why === 'stand') waiting++;
      if (f.st === 'taxiout' || f.st === 'startup' || f.st === 'pushback') depDemand++;
    }
    finals.sort((a, b) => b.m!.s - a.m!.s);
    inbound.sort((a, b) => Number(!!b.emergency) - Number(!!a.emergency) || a.eta - b.eta);
    const first = inbound.find((f) => f.emergency || standReady(ctx, s, f)) ?? inbound[0];
    if (first) {
      const why = block && !first.emergency ? 'runway' : R.next ? 'rwy_change' : !land ? nl.why : waiting >= 2 || !(first.emergency || standReady(ctx, s, first)) ? 'stand' : !RFF(ctx, first) ? 'rescue' : spacing(s, first, t, w, depDemand > 0) ? undefined : 'sequence';
      if (!why) enterFinal(ctx, s, first, wet, closed);
      for (const f of inbound) if (f !== first || why) {
        wait(f, why ?? 'sequence', why === 'weather' || why === 'equipment' ? nl.ev : why === 'runway' ? R.ev : why === 'rescue' ? (ctx.state.mods.rescue as { ev?: number }).ev : undefined);
        if (f.st === 'inbound' && t - f.eta > 240) { const c = f.whyEv, y = f.why!; setState(ctx, f, 'holding'); f.why = y; f.whyEv = c; flEvent(ctx, f, 'fl_hold', f.arrNo, { reason: y }, c); }
        else if (f.st === 'holding' && t - f.since > 2700 && !f.emergency) divert(ctx, s, f);
      }
    }
    ctx.alarm('RWY-1', 'TR_HOLDING', count(s, ['holding']) >= 3, first?.whyEv ?? first?.ev);

    // Every moving aircraft
    const queue = fl.filter((f) => f.st === 'holdpoint').sort((a, b) => a.since - b.since);
    for (const f of fl) {
      if (!f.m || PARKED.includes(f.st)) continue;
      const T = TYPES[f.type]!, P = getPath(f.m.p), m = f.m;
      let stop = Infinity;
      switch (f.st) {
        case 'final': {
          const thr = P.mark.thr!;
          if (f.own === 0 && thr - m.s < 3 * NM) landingExit(s, f, wet, closed);
          const bad = () => (block && !f.emergency ? 'runway' : !canLand(ctx, s) ? nl.why : R.dep && s.flights[R.dep] && s.flights[R.dep]!.st !== 'departed' && !(s.flights[R.dep]!.m!.s > getPath(s.flights[R.dep]!.m!.p).mark.air! - 500) ? 'runway_busy' : R.landing && R.landing !== f.id ? 'runway_busy' : f.own === 0 ? 'exit_busy' : undefined);
          if (thr - m.s < 1300 && !f.checked) { f.checked = true; const b = bad(); if (b && b !== 'runway_busy') { goAround(ctx, s, f, b); break; } }
          if (thr - m.s < 260 && R.landing !== f.id) { const b = bad(); if (b) { goAround(ctx, s, f, b); break; } R.landing = f.id; }
          if (m.s >= thr) { if (m.s >= P.mark.td!) { f.ata = t; f.ms[5] = t; s.counts.landings++; s.moves.push(t); R.lastLanding = t; flEvent(ctx, f, 'fl_landed', f.arrNo, { rw: f.rw! }); setState(ctx, f, 'landed'); } }
          break;
        }
        case 'landed': case 'taxiin': {
          reserve(ctx, s, f, closed); release(s, f, T.len);
          stop = f.own >= f.edges!.length ? P.len : Math.max(0, markOf(f, f.own - 1) - 45);
          if (f.st === 'landed' && m.s - T.len > P.mark.clear!) { if (R.landing === f.id) { R.landing = undefined; s.counts.occ.push(t - f.ata! + 6); if (s.counts.occ.length > 40) s.counts.occ.shift(); } const y = f.why, e = f.whyEv; setState(ctx, f, 'taxiin'); f.why = y; f.whyEv = e; }
          if (f.st === 'taxiin' && f.own >= f.edges!.length && atRest(m, P.len)) {
            f.aibt = t; f.ms[6] = t; releaseAll(s, f, standEdge(f.stand)); setState(ctx, f, 'onstand'); flEvent(ctx, f, 'fl_onblock', f.arrNo, { stand: f.stand });
            f.m = startMover(t, `P|${f.stand}|${R.use}|${f.type}`, 0, 0, m);
            f.route = f.edges = f.ends = undefined; f.own = f.rel = 0;
            continue;
          }
          break;
        }
        case 'pushback': stop = t - f.since < 40 ? 0 : P.mark.end!;
          if (t - f.since > 45 && atRest(m, P.mark.end!)) { setState(ctx, f, 'startup'); }
          break;
        case 'startup': stop = 0;
          if (t - f.since > 95 + (T.size === 'E' ? 45 : 0)) startTaxi(ctx, s, f, closed);
          break;
        case 'taxiout': {
          reserve(ctx, s, f, closed); release(s, f, T.len);
          const h = P.mark[f.route![f.route!.length - 2]!]! - 3;
          stop = f.own >= f.edges!.length ? h : Math.max(0, markOf(f, f.own - 1) - 45);
          if (stop === h && atRest(m, h)) setState(ctx, f, 'holdpoint');
          break;
        }
        case 'holdpoint': {
          stop = m.s; release(s, f, T.len);
          const near = finals[0] ? toThreshold(finals[0]) : Infinity, L = R.landing ? s.flights[R.landing] : undefined, past = !L || (L.m && L.m.s > getPath(L.m.p).mark.td! + 500);
          const left = R.lastDep ? wakeTime(R.lastDep.wake, T.wake) - (t - R.lastDep.t) : 0;
          if (f.hold) wait(f, 'hold'); else if (block) wait(f, 'runway', R.ev); else if (barsHeld(ctx, f)) wait(f, 'stopbar'); else if (f !== queue[0]) wait(f, 'sequence'); else if (w.lightning && w.gustKt > 40) wait(f, 'weather', w.ev);
          else if (!R.dep && past && near > (L ? 148 : 112) + (wet ? 10 : 0) + (w.vis < 800 ? 75 : 0) && left < 30) { R.dep = f.id; setState(ctx, f, 'lineup'); } else wait(f, left >= 30 ? 'wake' : 'runway_busy');
          break;
        }
        case 'lineup': {
          stop = P.mark.lineup!; release(s, f, T.len);
          const near = finals[0] ? toThreshold(finals[0]) : Infinity;
          if (atRest(m, stop) && !R.landing && !block && near > 48 && (!R.lastDep || t - R.lastDep.t >= wakeTime(R.lastDep.wake, T.wake) - 25)) { setState(ctx, f, 'takeoff'); stop = Infinity; }
          else if (block && t - f.since > 60 && block !== 'rwy_incursion') wait(f, 'runway', R.ev);
          break;
        }
        case 'takeoff': {
          release(s, f, T.len);
          if (!f.atd && m.s >= P.mark.air!) { f.atd = t; f.ms[15] = t; s.counts.takeoffs++; s.moves.push(t); R.lastDep = { t, wake: T.wake, type: f.type }; if (R.dep === f.id) R.dep = undefined; releaseAll(s, f); flEvent(ctx, f, 'fl_airborne', f.depNo, { rw: f.rw! }); finish(s, f, 'departed'); f.st = 'takeoff'; }
          if (m.s >= P.len - 200) { f.m = undefined; setState(ctx, f, 'departed'); continue; }
          break;
        }
        case 'goaround':
          if (m.s >= P.len - 60) { f.m = undefined; setState(ctx, f, 'holding'); f.eta = t; f.why = 'sequence'; continue; }
          break;
      }
      if (f.st === 'startup' || (f.hold && ['taxiin', 'taxiout', 'pushback'].includes(f.st))) { stop = Math.min(stop, m.v < 0.05 ? m.s : m.s + (m.v * m.v) / 1.4 + 2); if (f.hold) f.why = 'hold'; }
      stepMover(m, t - 1, stop);
    }

    // Pushback approvals
    const asks = fl.filter((f) => f.st === 'ready').sort((a, b) => (a.tsat ?? a.std) - (b.tsat ?? b.std));
    for (const f of asks) {
      f.ms[12] ??= t;
      if (t < (f.tsat ?? 0)) { wait(f, 'tsat'); continue; }
      if (f.hold) { wait(f, 'hold'); continue; }
      if (!s.autoPush && !f.approved) { wait(f, 'approval'); continue; }
      if (R.next) { wait(f, 'rwy_change', R.wind); continue; }
      if (block && block !== 'rwy_incursion') { wait(f, 'runway', R.ev); continue; }
      if (w.lightning) { wait(f, 'weather', w.ev); continue; }
      if (taxiing >= (w.vis < 800 ? 3 : 6)) { wait(f, 'flow'); continue; }
      const T = TYPES[f.type]!, need = pushEdges(f.stand, R.use, T.len);
      const busy = need.find((e) => !free(s, f, e, closed));
      if (busy) { wait(f, 'traffic', s.occ[busy] ? s.flights[s.occ[busy]!]?.ev : undefined); continue; }
      for (const e of need) s.occ[e] = f.id;
      f.rw = R.use; f.m = startMover(t, `P|${f.stand}|${R.use}|${f.type}`, 0, 0, f.m);
      f.ms[13] = t; f.aobt = t; f.ms[14] = t; taxiing++;
      setState(ctx, f, 'pushback');
      flEvent(ctx, f, 'fl_push', f.depNo, { stand: f.stand });
      const d = t - f.std;
      if (d > 900) flEvent(ctx, f, 'fl_late', f.depNo, { min: Math.round(d / 60), reason: mainReason(f) }, f.lateEv ?? f.ev);
    }
    if (t % 5 === 0) for (const f of fl) if (f.st === 'ready' && t > f.std) addReason(f, f.why === 'weather' || (f.why === 'runway' && !!ctx.faultEvent('WX-1')) ? 'weather' : f.why === 'equipment' ? 'equipment' : 'atc', 5, t, f.whyEv);
  },
  commands: {
    'rwy.use': (ctx, s, c) => {
      const v = String(c.args?.value ?? 'auto');
      if (v === 'auto') { s.rwy.auto = true; return { ok: true }; }
      if (v !== '09' && v !== '27') return { ok: false, reason: 'not_found' };
      if (headwind(ctx.mod<WeatherState>('weather'), v) < -10) return { ok: false, reason: 'tailwind' };
      s.rwy.auto = false; s.rwy.wind = ctx.cause ?? 0; s.rwy.next = v === s.rwy.use ? undefined : v; return { ok: true };
    },
    'rwy.close': (ctx, s, c) => { s.rwy.closed = c.args?.on !== false; s.rwy.ev = ctx.cause ?? s.rwy.ev; return { ok: true }; },
    'rwy.inspect': (ctx, s) => { if (s.inspect) return { ok: false, reason: 'already' }; s.inspect = ctx.t + 360; ctx.emit('rwy_inspect', 'RWY-1'); return { ok: true }; },
    'rwy.recover': (ctx, s) => { const x = ctx.state.faults.find((f) => f.active && (f.type === 'rwy_disabled' || f.type === 'twy_blocked')); if (!x) return { ok: false, reason: 'no_change' }; if (s.tow !== undefined) return { ok: false, reason: 'already' }; s.tow = ctx.t + 2400; ctx.emit('rwy_tow', x.target); return { ok: true }; },
    'twy.close': (_ctx, s, c) => {
      const e = (c.target ?? '').replace('TWY-', '');
      if (!TAXI_EDGE.has(e)) return { ok: false, reason: 'not_found' };
      if (c.args?.on === false) s.closed = s.closed.filter((x) => x !== e); else if (!s.closed.includes(e)) { if (s.occ[e]) return { ok: false, reason: 'occupied' }; s.closed.push(e); }
      return { ok: true };
    },
    'stand.close': (_ctx, s, c) => {
      const id = (c.target ?? '').replace('STAND-', '');
      if (!STAND.has(id)) return { ok: false, reason: 'not_found' };
      if (c.args?.on === false) s.standsClosed = s.standsClosed.filter((x) => x !== id);
      else if (!s.standsClosed.includes(id)) s.standsClosed.push(id);
      return { ok: true };
    },
    'atc.auto': (_ctx, s, c) => { if (c.args?.push !== undefined) s.autoPush = !!c.args.push; if (c.args?.stand !== undefined) s.autoStand = !!c.args.stand; return { ok: true }; },
    'flight.hold': (_ctx, s, c) => { const f = s.flights[c.target ?? '']; if (!f) return { ok: false, reason: 'not_found' }; if (AIR.includes(f.st) || ['landed', 'lineup', 'takeoff'].includes(f.st)) return { ok: false, reason: 'not_now' }; f.hold = c.args?.on !== false; if (!f.hold) f.why = undefined; return { ok: true }; },
    'flight.push': (_ctx, s, c) => { const f = s.flights[c.target ?? '']; if (!f) return { ok: false, reason: 'not_found' }; f.approved = true; return { ok: true }; },
    'flight.stand': (ctx, s, c) => {
      const f = s.flights[c.target ?? ''], q = STAND.get(String(c.args?.stand ?? ''));
      if (!f || !q) return { ok: false, reason: 'not_found' };
      if ((TYPES[f.type]!.size === 'E' && q.size !== 'E') || !!q.cargo !== f.cargo) return { ok: false, reason: 'too_small' };
      if (s.standsClosed.includes(q.id) || (s.occ[standEdge(q.id)] && s.occ[standEdge(q.id)] !== f.id && !PRE.includes(f.st))) return { ok: false, reason: 'occupied' };
      return moveStand(ctx, s, f, q.id, ctx.cause) ? { ok: true } : { ok: false, reason: 'not_now' };
    },
    'flight.route': (ctx, s, c) => {
      const f = s.flights[c.target ?? ''], via = String(c.args?.via ?? '');
      if (!f || !TAXI_NODE.has(via)) return { ok: false, reason: 'not_found' };
      if (!f.route || !['landed', 'taxiin', 'taxiout'].includes(f.st)) return { ok: false, reason: 'not_now' };
      return reroute(ctx, f, closedSet(ctx, s), via) ? { ok: true } : { ok: false, reason: 'no_route' };
    },
    'flight.goaround': (ctx, s, c) => { const f = s.flights[c.target ?? '']; if (!f || f.st !== 'final') return { ok: false, reason: 'not_now' }; goAround(ctx, s, f, 'command'); return { ok: true }; },
    'flight.divert': (ctx, s, c) => { const f = s.flights[c.target ?? '']; if (!f || !['inbound', 'holding'].includes(f.st)) return { ok: false, reason: 'not_now' }; divert(ctx, s, f); return { ok: true }; },
    'flight.cancel': (ctx, s, c) => { const f = s.flights[c.target ?? '']; if (!f || !(f.st === 'scheduled')) return { ok: false, reason: 'not_now' }; flEvent(ctx, f, 'fl_cancel', f.arrNo, {}, ctx.cause); finish(s, f, 'cancelled'); setState(ctx, f, 'cancelled'); return { ok: true }; },
    'flight.emergency': (ctx, s, c) => { const f = s.flights[c.target ?? ''] ?? Object.values(s.flights).find((x) => x.st === 'inbound' && !x.cargo); if (!f || !PRE.includes(f.st)) return { ok: false, reason: 'not_now' }; f.emergency = true; f.eta = Math.min(f.eta, ctx.t + 120); if (f.st === 'scheduled') setState(ctx, f, 'inbound'); flEvent(ctx, f, 'fl_emergency', f.arrNo, {}, ctx.cause); return { ok: true }; },
  },
  view: (ctx, s) => ({ ...s, done: s.done.slice(-60), doneCount: s.done.length, flights: Object.fromEntries(Object.entries(s.flights).filter(([, f]) => f.m || (f.sta < ctx.t + 9 * 3600 && !GONE.includes(f.st)) || (GONE.includes(f.st) && ctx.t - f.since < 1800))) }),
};

export function clearFaults(ctx: Ctx, ...types: string[]) {
  const hit = ctx.state.faults.filter((f) => f.active && types.includes(f.type));
  ctx.state.faults = ctx.state.faults.filter((f) => !hit.includes(f));
  for (const f of hit) ctx.emit('repaired', f.target, { type: f.type }, { cause: f.ev });
}
function chooseRunway(ctx: Ctx, s: TrafficState, w: WeatherState) {
  const R = s.rwy;
  if (!R.auto || R.next) return;
  const o = other(R.use), here = headwind(w, R.use), there = headwind(w, o);
  // Runway 09 has the better instrument landing system, so it stays in use in poor visibility up to 10 kt of tailwind.
  const want: Runway = w.vis < 1500 ? (headwind(w, '09') >= -10 ? '09' : '27') : here < -5 && there > here ? o : R.use;
  if (want !== R.use) { R.next = want; R.wind = ctx.emit('rwy_plan', 'RWY-1', { rw: want }, { cause: w.ev }); }
}
/** Is the gap behind the last aircraft on final large enough, now and when that aircraft lands? */
function spacing(s: TrafficState, f: Flight, t: number, w: WeatherState, departures: boolean): boolean {
  const L = s.lastFinal;
  if (!L || !s.flights[L.id] || s.flights[L.id]!.st === 'goaround') return !Object.values(s.flights).some((o) => o.st === 'final' && o.m!.s < 5 * NM);
  const lead = TYPES[L.type]!, me = TYPES[f.type]!, sep = Math.max(wakeNm(lead.wake, me.wake), w.vis < 800 ? 6 : 3) + 0.35 + (isWet(w) ? 0.5 : 0);
  const tl = L.t + thrTime(L.type), mine = t + thrTime(f.type), leadDist = distAt(L.type, t - L.t);
  if (t < tl && leadDist < sep * NM) return false;
  if (tl > t && FINAL - distAt(f.type, tl - t) < sep * NM) return false;
  return mine - tl >= (departures ? 172 : 88) + (isWet(w) ? 15 : 0) + (w.vis < 800 ? (departures ? 95 : 30) : 0); // in fog the beam area must stay free
}
/** Will the stand be free when the aircraft reaches it? If not, another stand is chosen. */
function standReady(ctx: Ctx, s: TrafficState, f: Flight): boolean {
  const ok = (stand: string) => {
    if (s.standsClosed.includes(stand)) return false;
    const id = s.occ[standEdge(stand)], o = id && id !== f.id ? s.flights[id] : undefined;
    if (o && !(OUT.includes(o.st) || (o.tobt ?? Infinity) < ctx.t + 300)) return false;
    for (const x of Object.values(s.flights)) if (x.id !== f.id && x.stand === stand && ['final', 'landed', 'taxiin', 'goaround'].includes(x.st)) return false;
    return true;
  };
  if (ok(f.stand)) return true;
  if (!s.autoStand || ctx.t % 30) return false;
  const n = findStand(ctx, s, f);
  if (!n || !ok(n)) return false;
  return moveStand(ctx, s, f, n, s.flights[s.occ[standEdge(f.stand)] ?? '']?.ev);
}
function enterFinal(ctx: Ctx, s: TrafficState, f: Flight, wet: boolean, closed: Set<string>) {
  f.rw = s.rwy.use; f.own = f.rel = 0; f.checked = false;
  const long = TYPES[f.type]!.size === 'E' || (wet && f.type !== 'T72');
  f.exit = f.rw === '09' ? (long ? 'X2' : 'X1') : long ? 'X4' : 'X3';
  const route = taxiRoute(`A${RAPID.find((q) => q.n === f.exit)!.to}`, `S${f.stand}`, f.rw, true, closed) ?? taxiRoute(`A${RAPID.find((q) => q.n === f.exit)!.to}`, `S${f.stand}`, f.rw, true, new Set())!;
  f.m = undefined; f.m = startMover(ctx.t - 1, setArrival(f, route, wet), 0, 92);
  s.lastFinal = { id: f.id, t: ctx.t, type: f.type };
  f.ms[4] = ctx.t; setState(ctx, f, 'final');
}
/** Reserves a runway exit three miles before landing, the usual one or the other one. */
function landingExit(s: TrafficState, f: Flight, wet: boolean, closed: Set<string>) {
  const two = f.rw === '09' ? ['X1', 'X2'] : ['X3', 'X4'], long = TYPES[f.type]!.size === 'E' || (wet && f.type !== 'T72');
  const occupied = !!s.occ[standEdge(f.stand)] && s.occ[standEdge(f.stand)] !== f.id;
  for (const x of long || occupied ? [two[1]!] : two) {
    const r = RAPID.find((q) => q.n === x)!, e = [edgeBetween(`R${r.x}`, `H${r.x}`), edgeBetween(`H${r.x}`, `A${r.to}`)];
    if (!e.every((q) => free(s, f, q, closed))) continue;
    if (x !== f.exit) { const route = taxiRoute(`A${r.to}`, `S${f.stand}`, f.rw!, true, closed); if (!route) continue; f.exit = x; setArrival(f, route, wet); }
    for (const q of e) s.occ[q] = f.id;
    f.own = 2;
    return;
  }
}
function goAround(ctx: Ctx, s: TrafficState, f: Flight, reason: string) {
  releaseAll(s, f); f.own = f.rel = 0; f.route = f.edges = f.ends = undefined;
  if (s.rwy.landing === f.id) s.rwy.landing = undefined;
  s.counts.goarounds++;
  f.m = startMover(ctx.t - 1, `G|${f.rw}|${Math.round(f.m!.s)}`, 0, f.m!.v, f.m);
  setState(ctx, f, 'goaround');
  flEvent(ctx, f, 'fl_goaround', f.arrNo, { reason }, reason === 'weather' || reason === 'equipment' ? noLanding(ctx, s).ev : reason === 'runway' ? s.rwy.ev : f.ev);
}
function divert(ctx: Ctx, s: TrafficState, f: Flight) { s.counts.diversions++; flEvent(ctx, f, 'fl_divert', f.arrNo, { reason: f.why ?? 'weather' }, f.whyEv); finish(s, f, 'diverted'); setState(ctx, f, 'diverted'); releaseAll(s, f); }
function finish(s: TrafficState, f: Flight, end: DoneFlight['end']) {
  if (end !== 'departed') s.counts.cancelled++;
  s.done.push({ id: f.id, arrNo: f.arrNo, depNo: f.depNo, airline: f.airline, type: f.type, stand: f.stand, sta: f.sta, std: f.std, paxIn: f.paxIn, paxOut: f.paxOut, end, reasons: { ...f.reasons }, ...(f.aibt ? { aibt: f.aibt } : {}), ...(f.aobt ? { aobt: f.aobt } : {}) });
}
/** Segments that an aircraft covers while it is pushed back: the lane up to taxiway B and the part under the tail. */
export function pushEdges(stand: string, rw: Runway, len: number): string[] {
  const q = STAND.get(stand)!, out = [standEdge(stand)];
  if (q.lane === 'B') {
    const d = rw === '09' ? 1 : -1, x = q.nose[0];
    for (const e of TAXI_EDGES) if (e.name === 'B') { const a = Math.min(TAXI_NODE.get(e.a)!.x, TAXI_NODE.get(e.b)!.x), b = Math.max(TAXI_NODE.get(e.a)!.x, TAXI_NODE.get(e.b)!.x), lo = d > 0 ? x : x - len - 10, hi = d > 0 ? x + len + 10 : x; if (a < hi - 1 && b > lo + 1) out.push(e.id); }
    return out;
  }
  for (const e of TAXI_EDGES) if (e.name === `Lane ${q.lane}`) { const a = Math.min(TAXI_NODE.get(e.a)!.z, TAXI_NODE.get(e.b)!.z); if (a < q.nose[1] + len + 10) out.push(e.id); }
  return out;
}
function startTaxi(ctx: Ctx, s: TrafficState, f: Flight, closed: Set<string>) {
  const d = dirOf(f.rw!), ln = laneNode(f.stand), ends = d > 0 ? ['R-1800', 'R-1690'] : ['R1800', 'R1690'];
  let route: string[] | null = null;
  for (const e of ends) { route = taxiRoute(ln, e, f.rw!, false, closed); if (route) break; }
  if (!route) return wait(f, 'twy_closed');
  const pre = pushEdges(f.stand, f.rw!, TYPES[f.type]!.len);
  // The lane towards taxiway B is part of the route. The rest is behind the aircraft.
  const ahead: string[] = []; for (let i = 1; i < route.length - 1; i++) ahead.push(edgeBetween(route[i - 1]!, route[i]!));
  const behind = pre.filter((e) => !ahead.includes(e));
  f.route = route; f.edges = [...behind, ...ahead]; f.ends = [...behind.map(() => ''), ...route.slice(1, -1)];
  f.own = behind.length; while (f.own < f.edges.length && s.occ[f.edges[f.own]!] === f.id) f.own++;
  f.rel = 0;
  f.m = startMover(ctx.t - 1, `D|${f.stand}|${route.join(',')}|${f.rw}|${f.type}`, 0, 0, f.m);
  setState(ctx, f, 'taxiout');
}
export function addReason(f: Flight, r: Reason, sec: number, t: number, ev?: number) {
  const T = TYPES[f.type]!;
  const k: Reason = f.aibt && t < f.aibt + T.turn * 60 && f.aibt > f.sta + 300 ? 'late_arrival' : r;
  f.reasons[k] = (f.reasons[k] ?? 0) + sec;
  if (ev !== undefined && k !== 'late_arrival') f.lateEv = ev;
}
export const mainReason = (f: Pick<Flight, 'reasons'>): Reason => (Object.entries(f.reasons) as [Reason, number][]).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'atc';
export const posOf = (f: Flight) => (f.m ? at(getPath(f.m.p), f.m.s) : null);

