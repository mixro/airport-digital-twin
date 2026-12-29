import type { Ctx, Module } from '../context';
import type { Flight, TaskKey } from '../flights';
import { AIR, GONE, OUT, PARKED, PRE } from '../flights';
import { placePos, usesLift, walk } from '../walk';
import { TYPES } from '@/seed/fleet';
import { STAND } from '@/seed/site';
import { GROUP, GROUPS, laneId, STAFF, type GroupDef, type GroupId, type Pool } from '@/seed/passengers';
import { GATES, PROGRESS } from './stands';
import { evacuated } from './fire';
import { flEvent, type TrafficState } from './traffic';
import { appEvent, appUp, areaEvent, areaUp, type ItState } from './it';
import { liftDelay, type LiftsState } from './lifts';
import { waterOk } from './utility';
import { closedArea, slowLane } from './security';
import type { HvacState } from './hvac';
import { atKerb, leaveAirport, leaveHome } from './landside';
import { bagMissed, bagsAboard, bagsOnBelt, collectorEvent, dropBags, landBags, takeBags, type BagState } from './baggage';

/** What a person is like. One number holds all marks. */
export const F = { online: 1, biz: 2, assist: 4, transfer: 8, domestic: 16, kiosk: 32, inspect: 64, egate: 128, arrival: 256, missed: 512, called: 1024 } as const;
export type Stage = 'cab' | 'home' | 'walk' | 'queue' | 'serve' | 'dwell' | 'gate' | 'reclaim';
/** People who travel together. The group moves as one, and every member counts in the balance. */
export interface Party {
  i: number; f: string; n: number; s: Stage; m: number; // marks from F
  a: string; b: string; t0: number; t1: number; // way from a to b between two times
  nx?: string; // what happens at the end of the way
  g?: GroupId; tq?: number; w: number; // queue, time of joining, total waiting time in seconds
  v: number; // walking speed
  bg: number; bl?: number[]; // number of bags and their IDs
  x?: string | undefined; // escalators and moving walks that stood still when the walk began
  o?: string; // flight that brings a transfer passenger
  gs?: string; // stand that the person goes to
  rd?: 1; // on the road to the airport
}
interface Server { p: number; t: number; b?: number } // person served, end of service, blocked since
export interface Group { q: number[]; sv: Server[]; up: number[]; open: number; good: number; wt: number; srv: number[]; busy: number; us: number; auto: number; ev?: number }
/** Account of one departure: every booked passenger must end in one of the columns. */
export interface Account { bk: number; ab: number; ms: number; bags: number; closed?: number; wait?: number; cr: number; isl: number; call?: number; off?: number; offN?: number; ev?: number; gone?: boolean }
export interface Fids { g: string; etd: number }
export interface PaxState {
  n: number; p: Record<string, Party>;
  g: Record<GroupId, Group>;
  acc: Record<string, Account>;
  cab: Record<string, number[]>; // people still in an arriving aircraft
  seen: string[]; // arrivals already unloaded into the model
  fids: Record<string, Fids>; fidsT: number; link: boolean; linkEv?: number;
  sign: 'auto' | 'W' | 'E'; egates: { 'PPD-1': boolean; 'PPA-1': boolean };
  c: { made: number; flown: number; exit: number; missed: number };
  hist: { missed: number[]; wait: number }; // times of missed flights in the last 24 h, average total wait
  occ: { land: number; air: number; arr: number };
}
const has = (p: Party, m: number) => (p.m & m) !== 0;
const cls = (f: Flight) => (f.type === 'T72' ? 0 : TYPES[f.type]!.size === 'E' ? 2 : 1);
/** The time that the airport tells to everybody: the plan, or the estimate when it is much later. */
export const etd = (f: Flight) => (f.tobt !== undefined && f.tobt > f.std + 600 ? f.tobt : f.std);
const HORIZON = 210 * 60;
/** Check-in closes 40 minutes before departure. */
const CLOSE = 40 * 60;
const callAt = (f: Flight) => [32, 47, 62][cls(f)]! * 60;

// ------------------------------------------------------------ people
const normal = (ctx: Ctx) => (ctx.rng('pax') + ctx.rng('pax') + ctx.rng('pax') + ctx.rng('pax') - 2) * 1.73; // about -3 to 3
function create(ctx: Ctx, s: PaxState, f: Flight, left: number, m: number): Party {
  const u = ctx.rng('pax'), n = Math.min(left, u < 0.55 ? 1 : u < 0.82 ? 2 : u < 0.91 ? 3 : 4), i = s.n++;
  if (ctx.rng('pax') < 0.09) m |= F.biz;
  if (ctx.rng('pax') < 0.45) m |= F.online; else if (ctx.rng('pax') < 0.4) m |= F.kiosk;
  if (n === 1 && ctx.rng('pax') < 0.025) m |= F.assist;
  if (ctx.rng('pax') < 0.86 && !(m & F.assist)) m |= F.egate;
  if (ctx.rng('pax') < 0.06) m |= F.inspect;
  if (cls(f) === 0) m |= F.domestic;
  let bg = 0; for (let k = 0; k < n; k++) if (ctx.rng('pax') < (cls(f) === 0 ? 0.5 : 0.84)) bg++;
  const p: Party = { i, f: f.id, n, s: 'home', m, a: 'K0.0', b: 'K0.0', t0: ctx.t, t1: ctx.t, w: 0, v: m & F.assist ? 0.75 : ctx.range('pax', 1.02, 1.42) - (n > 2 ? 0.12 : 0), bg };
  s.p[i] = p; s.c.made += n;
  return p;
}
/** Counter island of a flight. */
const island = (s: PaxState, f: Flight) => s.acc[f.id]?.isl ?? 0;
/** Gives a new flight the island with the fewest passengers in the same hours. */
function pickIsland(s: PaxState, tr: TrafficState, f: Flight): number {
  const load = [0, 0, 0, 0];
  for (const [id, A] of Object.entries(s.acc)) { const x = tr.flights[id]; if (x) load[A.isl]! += A.bk * Math.max(0, 1 - Math.abs(x.std - f.std) / 5400); }
  return load.indexOf(Math.min(...load));
}

function openFlight(ctx: Ctx, s: PaxState, tr: TrafficState, f: Flight) {
  const t = ctx.t, A: Account = (s.acc[f.id] = { bk: f.paxOut, ab: 0, ms: 0, bags: 0, cr: 0, isl: pickIsland(s, tr, f) });
  let left = f.paxOut;
  // The flight has already left the stand, or everybody is in the aircraft.
  const board = f.tasks?.find((x) => x.k === 'board'), share = OUT.includes(f.st) ? 1 : board ? board.p / board.d : 0;
  if (share > 0) { const n = Math.round(f.paxOut * share); A.ab = n; s.c.made += n; left -= n; if (share >= 1) A.closed = t; }
  // Transfer passengers come with other flights.
  if (cls(f) > 0 && !OUT.includes(f.st)) {
    const from = Object.values(tr.flights).filter((x) => !x.cargo && x.id !== f.id && (PRE.includes(x.st) || AIR.includes(x.st)) && Math.max(x.sta, x.eta) > f.std - 175 * 60 && Math.max(x.sta, x.eta) < f.std - 65 * 60).sort((a, b) => a.sta - b.sta);
    let n = from.length ? Math.round(f.paxOut * ctx.range('pax', 0.06, 0.16)) : 0; left -= n;
    while (n > 0) {
      const x = from[Math.floor(ctx.rng('pax') * from.length)]!, p = create(ctx, s, f, Math.min(n, 4), F.transfer);
      const room = x.paxIn * 0.4 - Object.values(s.cab[x.id] ?? []).reduce((a, q) => a + (s.p[q]?.n ?? 0), 0);
      n -= p.n;
      if (room < p.n) { p.m &= ~F.transfer; left += p.n; s.c.made -= p.n; delete s.p[p.i]; continue; } // the arriving aircraft is full: a local passenger takes the seat
      p.s = 'cab'; p.o = x.id; p.m &= ~(F.assist | F.kiosk); (s.cab[x.id] ??= []).push(p.i);
    }
  }
  const mean = [78, 118, 150][cls(f)]! * 60, sd = [17, 27, 30][cls(f)]! * 60, lo = [48, 58, 78][cls(f)]! * 60;
  while (left > 0) {
    const p = create(ctx, s, f, left, 0); left -= p.n;
    const show = f.std - Math.min(HORIZON - 300, Math.max(lo, mean + sd * normal(ctx) - (has(p, F.online) && !p.bg ? 900 : 0))), k = island(s, f), key = `K${k}.${p.i % 97}`;
    p.a = p.b = key; p.t0 = p.t1 = show;
    if (show < t - 25 * 60) { // this person came before the simulation started
      p.bg = 0; p.gs = f.stand; p.a = p.b = has(p, F.biz) ? `L.${p.i % 97}` : `M${p.i % 2 ? 'W' : 'E'}.${p.i % 97}`; p.t0 = p.t1 = t; p.s = 'walk'; p.nx = 'dwell';
    } else if (show < t) p.t1 = t + (show - (t - 25 * 60)) * 0.4;
  }
}
function go(ctx: Ctx, p: Party, to: string, nx: string, extra = 0) {
  p.a = p.b; p.b = to; p.nx = nx; p.s = 'walk'; p.g = undefined; p.t0 = ctx.t;
  const out = (ctx.state.mods.lifts as LiftsState | undefined)?.out ?? ''; p.x = out || undefined; if (out && usesLift(p.a, p.b, out)) extra += liftDelay(ctx, placePos(p.a)[0] < 0 ? 'PA' : 'PB') * (0.5 + (p.i % 10) / 10);
  p.t1 = ctx.t + walk(p.a, p.b, out).len / p.v + extra;
}
const gateSpot = (st: string, p: Party) => `G${st}.${p.i % 97}`;
const gateShut = (ctx: Ctx, stand: string) => evacuated(ctx, 'pier', STAND.get(stand)!.pier) !== undefined;
const HALL: Record<string, 'departures' | 'arrivals'> = { CK: 'departures', KSK: 'departures', SEC: 'departures', PPD: 'departures', TRF: 'departures', PPA: 'arrivals', CUS: 'arrivals' };
const hallOf = (id: string) => HALL[id.slice(0, 3).replace('-', '')];
const west = (p: Party) => placePos(p.b)[0] < 0;
/** Fire alarm: people leave the fire zone on foot. Before security they go outside, after security they go to the next fire zone. */
function evacuate(ctx: Ctx, s: PaxState, tr: TrafficState) {
  const dep = evacuated(ctx, 'departures') !== undefined, arr = evacuated(ctx, 'arrivals') !== undefined, A = evacuated(ctx, 'pier', 'A') !== undefined, B = evacuated(ctx, 'pier', 'B') !== undefined;
  if (!dep && !arr && !A && !B) return;
  for (const k in s.p) {
    const p = s.p[k]!, f = tr.flights[p.f], g = p.s === 'walk' ? p.nx! : (p.g ?? serving(s, p));
    if ((A || B) && f && (p.s === 'gate' || p.nx === 'gate') && p.gs && gateShut(ctx, p.gs)) { go(ctx, p, `M${west(p) ? 'W' : 'E'}.${p.i % 97}`, 'dwell'); continue; }
    const hall = g ? hallOf(g) : undefined;
    if (dep && hall === 'departures') { unqueue(s, p); if (g!.startsWith('TRF')) go(ctx, p, `G${west(p) ? 'A1' : 'B1'}.${p.i % 97}`, 'backT'); else if (g!.startsWith('PPD')) go(ctx, p, `G${west(p) ? 'A1' : 'B1'}.${p.i % 97}`, 'backD'); else { if (p.b[0] === 'S') p.b = `Q${west(p) ? 'W' : 'E'}.0`; go(ctx, p, `K${p.i % 4}.${p.i % 97}`, 'outside'); } }
    else if (arr && hall === 'arrivals' && g!.startsWith('PPA')) { unqueue(s, p); go(ctx, p, `G${west(p) ? 'R1' : 'R6'}.${p.i % 97}`, 'backP'); }
    else if (arr && (hall === 'arrivals' || p.s === 'reclaim' || p.nx === 'reclaim')) { unqueue(s, p); go(ctx, p, `X${west(p) ? 'W' : 'E'}`, 'backR'); }
  }
}
/** People have been in a zone that must be searched. Everybody there goes out through arrivals, up the escalator and through security again. */
export function rescreen(ctx: Ctx): number {
  const s = ctx.mod<PaxState>('pax'), tr = ctx.mod<TrafficState>('traffic'); let n = 0;
  for (const k in s.p) {
    const p = s.p[k]!, f = tr.flights[p.f]; if (!f || has(p, F.arrival) || p.nx === 'aboard') continue; const c = p.b[0]!;
    const inside = (p.s === 'dwell' || p.s === 'gate' || p.g === 'PPD-1' || (p.s === 'walk' && ['dwell', 'gate', 'PPD-1', 'regate'].includes(p.nx ?? '')) || serving(s, p) === 'PPD-1') && 'MLGqpS'.includes(c) && !(c === 'G' && !STAND.get(p.b.slice(1).split('.')[0]!)!.contact); if (!inside) continue;
    unqueue(s, p); n += p.n; if (p.s === 'walk') p.b = c === 'S' || c === 'q' ? `M${west(p) ? 'W' : 'E'}.${p.i % 97}` : p.b; const w = west(p) ? 'W' : 'E'; go(ctx, p, `Q${w}.${Math.min(200, s.g[`SEC-${w}`].q.length + (p.i % 60))}`, `SEC-${w}`);
  }
  return n;
}
const serving = (s: PaxState, p: Party): string | undefined => { if (p.s !== 'serve') return undefined; for (const d of GROUPS) if (s.g[d.id].sv.some((v) => v.p === p.i)) return d.id; return undefined; };
/** The person is through all checks: shops, lounge or directly to the gate. */
function airside(ctx: Ctx, s: PaxState, f: Flight | undefined, p: Party) {
  if (!f) { leave(ctx, p); return; }
  const fi = s.fids[f.id], time = (fi?.etd ?? etd(f)) - callAt(f) - (p.i % 13) * 60; // time to walk to the gate
  if (time - ctx.t > 900) { const w = placePos(p.b)[0] < 0 ? 'W' : 'E'; go(ctx, p, has(p, F.biz) && p.i % 3 ? `L.${p.i % 97}` : `M${w}.${p.i % 97}`, 'dwell'); }
  else toGate(ctx, s, f, p);
}
function toGate(ctx: Ctx, s: PaxState, f: Flight, p: Party) {
  p.gs = s.fids[f.id]?.g ?? f.stand;
  if (gateShut(ctx, p.gs)) { p.s = 'dwell'; p.a = p.b; p.nx = undefined; p.t0 = ctx.t; p.t1 = ctx.t + 60; return; } // fire alarm in the pier: wait in the shops
  go(ctx, p, gateSpot(p.gs, p), 'gate'); }
/** The person goes back to the city. */
function leave(ctx: Ctx, p: Party) {
  p.m |= F.missed; p.f = '';
  const c = p.b[0]!;
  if ('KkcC'.includes(c)) go(ctx, p, `K${Math.max(0, Number(p.b[1]) || 0) % 4}.${p.i % 97}`, 'out');
  else if (c === 'Q') { p.b = p.b.slice(0, 3) + '0'; go(ctx, p, `K1.${p.i % 97}`, 'out'); }
  else go(ctx, p, `X${placePos(p.b)[0] < 0 ? 'W' : 'E'}`, 'out');
}
function join(ctx: Ctx, s: PaxState, p: Party, id: GroupId) {
  const G = s.g[id]; p.s = 'queue'; p.g = id; p.tq = ctx.t; p.a = p.b; p.nx = undefined;
  // Business passengers and passengers who need help use the short line.
  if (has(p, F.biz | F.assist | F.called) && id !== 'KSK-1') G.q.splice(Math.min(G.q.length, 4), 0, p.i); else G.q.push(p.i);
}
const people = (s: PaxState, q: number[]) => { let n = 0; for (const i of q) n += s.p[i]?.n ?? 0; return n; };
function toSecurity(ctx: Ctx, s: PaxState, p: Party) {
  const x = placePos(p.b)[0], W = s.g['SEC-W'], E = s.g['SEC-E'], cost = (G: Group, away: number) => (G.q.length + 1) / Math.max(0.2, Math.min(G.open, G.good)) + away;
  let k: 'W' | 'E' = x < 0 ? 'W' : 'E';
  if (s.sign === 'auto') { if (p.i % 8) k = cost(W, x < 0 ? 0 : 3) <= cost(E, x > 0 ? 0 : 3) ? 'W' : 'E'; } else if (p.i % 12) k = s.sign;
  go(ctx, p, `Q${k}.${Math.min(200, s.g[`SEC-${k}`].q.length)}`, `SEC-${k}`);
}

/** End of a walk or of a service: what comes next? */
function next(ctx: Ctx, s: PaxState, tr: TrafficState, p: Party, at: string) {
  const f = p.f ? tr.flights[p.f] : undefined;
  switch (at) {
    // After a fire alarm people come back when the zone is free again.
    case 'outside': case 'backD': case 'backT': case 'backP': case 'backR': {
      if (evacuated(ctx, at === 'outside' || at === 'backT' || at === 'backD' ? 'departures' : 'arrivals') !== undefined) { p.a = p.b; p.t0 = ctx.t; p.t1 = ctx.t + 20 + (p.i % 11); return; }
      if (at === 'outside') next(ctx, s, tr, p, 'kerb'); else if (at === 'backT') go(ctx, p, `T.${Math.min(140, s.g['TRF-1'].q.length)}`, 'TRF-1'); else if (at === 'backD') go(ctx, p, `q.${Math.min(270, s.g['PPD-1'].q.length)}`, 'PPD-1'); else if (at === 'backP') go(ctx, p, `i.${Math.min(700, s.g['PPA-1'].q.length)}`, 'PPA-1'); else next(ctx, s, tr, p, 'PPA-1.done');
      return;
    }
    case 'kerb': {
      if (!f || GONE.includes(f.st)) { missed(ctx, s, p, f, 'cancelled'); return; }
      const k = island(s, f);
      if (p.bl) toSecurity(ctx, s, p); // the bags are already checked in
      else if (has(p, F.kiosk)) go(ctx, p, `k${(k * 3 + (p.i % 3)) % 12}`, 'KSK-1');
      else if (p.bg || !has(p, F.online)) go(ctx, p, `c${k}.${Math.min(170, s.g[`CK-${k + 1}` as GroupId].q.length)}`, `CK-${k + 1}`);
      else toSecurity(ctx, s, p);
      return;
    }
    case 'KSK-1.done': if (p.bg) { const k = f ? island(s, f) : 1; go(ctx, p, `c${k}.${Math.min(170, s.g[`CK-${k + 1}` as GroupId].q.length)}`, `CK-${k + 1}`); } else toSecurity(ctx, s, p); return;
    case 'SEC-W.done': case 'SEC-E.done': if (has(p, F.domestic)) airside(ctx, s, f, p); else go(ctx, p, `q.${Math.min(270, s.g['PPD-1'].q.length)}`, 'PPD-1'); return;
    case 'PPD-1.done': case 'TRF-1.done': airside(ctx, s, f, p); return;
    case 'dwell': p.s = 'dwell'; p.a = p.b; p.t0 = ctx.t; p.t1 = f ? Math.max(ctx.t + 60, (s.fids[f.id]?.etd ?? etd(f)) - callAt(f) - (p.i % 13) * 60) : ctx.t; return;
    case 'aboard': { const A = s.acc[p.f]; if (A) A.ab += p.n; delete s.p[p.i]; return; }
    case 'gate': p.s = 'gate'; p.a = p.b; p.t0 = p.t1 = ctx.t; return;
    // Arrivals
    case 'cabin': {
      if (has(p, F.missed)) { p.b = p.a; go(ctx, p, `X${placePos(p.b)[0] < 0 ? 'W' : 'E'}`, 'out'); return; }
      if (has(p, F.transfer)) go(ctx, p, `T.${Math.min(140, s.g['TRF-1'].q.length)}`, 'TRF-1');
      else if (has(p, F.domestic)) next(ctx, s, tr, p, 'PPA-1.done');
      else go(ctx, p, `i.${Math.min(700, s.g['PPA-1'].q.length)}`, 'PPA-1');
      return;
    }
    case 'PPA-1.done': { const car = ctx.mod<BagState>('baggage').car[p.f]; if (p.bg && car !== undefined) go(ctx, p, `R${car}.${p.i % 97}`, 'reclaim'); else next(ctx, s, tr, p, 'claimed'); return; }
    case 'reclaim': p.s = 'reclaim'; p.a = p.b; p.t0 = p.t1 = ctx.t; return;
    case 'claimed': if (has(p, F.inspect)) go(ctx, p, `U${p.i % 4}`, 'CUS-1'); else go(ctx, p, `X${placePos(p.b)[0] < 0 ? 'W' : 'E'}`, 'exit'); return;
    case 'CUS-1.done': go(ctx, p, `X${placePos(p.b)[0] < 0 ? 'W' : 'E'}`, 'exit'); return;
    case 'exit': s.c.exit += p.n; leaveAirport(ctx, p.i, p.n); delete s.p[p.i]; return;
    case 'out': s.c.missed += p.n; delete s.p[p.i]; return;
    default: {
      if (at.startsWith('CK-') && at.endsWith('.done')) { toSecurity(ctx, s, p); return; }
      if (GROUP.has(at as GroupId)) { join(ctx, s, p, at as GroupId); return; }
      throw new Error(`No next step ${at}`);
    }
  }
}
function unqueue(s: PaxState, p: Party) { const at = p.g ?? serving(s, p); if (at) p.g = at as GroupId; if (p.g) { const G = s.g[p.g], i = G.q.indexOf(p.i); if (i >= 0) G.q.splice(i, 1); for (const v of G.sv) if (v.p === p.i) v.p = 0; } }
/** A passenger did not reach the flight. The bags must come out of the hold. */
function missed(ctx: Ctx, s: PaxState, p: Party, f: Flight | undefined, why: string) {
  const A = s.acc[p.f];
  if (A) A.ms += p.n;
  for (let k = 0; k < p.n; k++) s.hist.missed.push(ctx.t);
  if (f && A) { const n = bagMissed(ctx, p); if (n) { A.offN = (A.offN ?? 0) + n; A.off = Math.max(A.off ?? ctx.t + 150, ctx.t) + 40 * n; } }
  void why; unqueue(s, p); p.m |= F.missed;
  if (p.s === 'cab') { // still in the other aircraft
    p.f = ''; const x = p.o ? ctx.mod<TrafficState>('traffic').flights[p.o] : undefined;
    if (!x || GONE.includes(x.st)) { s.c.missed += p.n; delete s.p[p.i]; if (p.o && s.cab[p.o]) s.cab[p.o] = s.cab[p.o]!.filter((i) => i !== p.i); }
    return;
  }
  if (p.s === 'home') { p.f = ''; s.c.missed += p.n; delete s.p[p.i]; return; }
  // A person on the way turns back at the next place.
  if (p.s === 'walk' && ctx.t < p.t1) { p.f = ''; p.nx = 'turn'; return; }
  leave(ctx, p);
}

// ------------------------------------------------------------ service points
const serve: Record<string, (ctx: Ctx, p: Party, i: number, s: PaxState) => number> = {
  CK: (ctx, p) => (has(p, F.online) || has(p, F.kiosk) ? 28 + 34 * Math.max(1, p.bg) : 45 + 22 * p.n + 30 * p.bg) * ctx.range('svc', 0.75, 1.35),
  KSK: (ctx, p) => (40 + 14 * p.n) * ctx.range('svc', 0.7, 1.5),
  SEC: (ctx, p) => p.n * 21.5 * ctx.range('svc', 0.72, 1.28) + (has(p, F.assist) ? 40 : 0),
  TRF: (ctx, p) => p.n * 21.5 * ctx.range('svc', 0.72, 1.28),
  PPD: (ctx, p, i) => (i >= 6 ? 19 * p.n : 38 + 30 * p.n) * ctx.range('svc', 0.75, 1.35),
  PPA: (ctx, p, i) => (i >= 6 ? 19 * p.n : 38 + 32 * p.n) * ctx.range('svc', 0.75, 1.35),
  CUS: (ctx) => ctx.range('svc', 90, 260),
};
const RATE: Record<string, number> = { CK: 1 / 58, SEC: 1 / 21.5, TRF: 1 / 21.5, PPD: 1 / 62, PPA: 1 / 64, CUS: 1 / 170, KSK: 1 / 40 }; // people per second at one position
/** Time in the lane after the last tray: the person collects the things. */
const TAIL: Record<string, number> = { SEC: 70, TRF: 60 };

function groupStep(ctx: Ctx, s: PaxState, tr: TrafficState, d: GroupDef) {
  const G = s.g[d.id], t = ctx.t, k = d.id.slice(0, 3).replace('-', ''), power = ctx.powered(d.id) && evacuated(ctx, hallOf(d.id)!) === undefined && closedArea(ctx, d.id) === undefined && !(d.id === 'KSK-1' && !(appUp(ctx, 'DCS-1') && areaUp(ctx, 'SW-T'))), fn = serve[k === 'CK' ? 'CK' : k]!;
  const auto = d.auto && d.desks ? s.egates[d.id as 'PPD-1'] && !ctx.fault(d.id, 'egates_down') : true;
  // Positions that can work
  let active = 0, busy = 0, good = 0;
  for (let i = 0; i < d.desks + d.auto; i++) {
    const v = G.sv[i]!, machine = i >= d.desks;
    const lane = d.id === 'SEC-W' ? laneId(4 - i) : d.id === 'SEC-E' ? laneId(5 + i) : d.id;
    const ok = power && !ctx.fault(lane, 'lane_down') && (machine ? auto : true);
    if (ok && !machine) good++;
    const want = ok && (machine || active < G.open);
    if (want && !machine) active++;
    if (!want) G.up[i] = 0; else if (!G.up[i]) G.up[i] = t < s.fidsT + 5 || machine ? t : t + 120; // opening a position takes two minutes
    if (v.p) {
      busy++;
      const p = s.p[v.p];
      if (!p) { v.p = 0; continue; }
      if (!power || (!ok && !machine && d.id !== 'CUS-1')) { v.t++; continue; } // the service stands still
      if (t >= v.t) {
        if (d.id.startsWith('CK') && p.bg && !p.bl) { if (!dropBags(ctx, Number(d.id[3]), p)) { v.b ??= t; G.ev = collectorEvent(ctx, Number(d.id[3])); continue; } v.b = undefined; const A = s.acc[p.f]; if (A) A.bags += p.bg; }
        v.p = 0; G.srv.push(t); if (p.n > 1) for (let c = 1; c < p.n; c++) G.srv.push(t);
        if (!p.f || has(p, F.missed)) { leave(ctx, p); continue; }
        p.b = d.server(i); const tail = TAIL[k] ?? 0; next(ctx, s, tr, p, `${d.id}.done`); if (tail) { p.t0 += tail; p.t1 += tail; }
      }
    }
    if (!v.p && G.up[i] && t >= G.up[i]! && G.q.length) {
      let j = 0;
      if (machine && d.desks) { j = -1; for (let q = 0; q < Math.min(40, G.q.length); q++) if (has(s.p[G.q[q]!]!, F.egate)) { j = q; break; } }
      if (j < 0) continue;
      const id = G.q.splice(j, 1)[0]!, p = s.p[id]!, f = tr.flights[p.f], w = t - (p.tq ?? t);
      p.w += w; G.wt += (w - G.wt) * 0.06;
      if (d.id.startsWith('CK') && (!f || GONE.includes(f.st) || etd(f) - t < CLOSE)) { p.b = d.queue(0); missed(ctx, s, p, f, 'checkin'); continue; }
      const to = d.server(i), step = Math.min(12, walk(d.queue(0), to).len / 1.4), slow = d.id.startsWith('CK') && ctx.fault(d.id, 'system_slow') ? 2.2 : d.id.startsWith('CK') && !(appUp(ctx, 'DCS-1') && areaUp(ctx, 'SW-T')) ? 2 : k === 'SEC' ? slowLane(ctx, lane) : 1;
      p.s = 'serve'; p.a = d.queue(0); p.b = to; p.t0 = t; p.t1 = t + step; v.p = id; v.t = t + fn(ctx, p, i, s) * slow + (d.id === 'CUS-1' || k === 'CK' ? step : 0); busy++;
    }
  }
  G.good = good; G.busy = busy;
  while (G.srv.length && G.srv[0]! < t - 900) G.srv.shift();
}

/** Staff: the automatic plan looks 20 minutes ahead. A person can set the number of open positions. */
function staffing(ctx: Ctx, s: PaxState, tr: TrafficState) {
  const t = ctx.t, need: Record<string, number> = {};
  const add = (id: string, n: number) => { need[id] = (need[id] ?? 0) + n; };
  for (const k in s.p) {
    const p = s.p[k]!, f = tr.flights[p.f];
    if (p.s === 'home' && p.t1 < t + 1200 && f) { if (p.bg || !has(p, F.online | F.kiosk)) add(`CK-${island(s, f) + 1}`, p.n); if (p.t1 < t + 700) add('SEC', p.n); }
    else if (p.s === 'cab' && !has(p, F.missed)) { const x = tr.flights[p.o ?? p.f]; if (x && PARKED.includes(x.st)) { if (has(p, F.transfer)) add('TRF-1', p.n); else if (!has(p, F.domestic)) add('PPA-1', p.n); } }
    else if ((p.s === 'walk' && p.nx) || p.s === 'queue') {
      const g = p.s === 'queue' ? p.g! : p.nx!;
      if (GROUP.has(g as GroupId)) add(g.startsWith('SEC') ? 'SEC' : g, p.n);
      if (g.startsWith('CK') || g === 'KSK-1') add('SEC', p.n * 0.8);
      if (g.startsWith('SEC') && !has(p, F.domestic)) add('PPD-1', p.n);
    }
  }
  for (const d of GROUPS) {
    if (!d.desks) continue;
    const G = s.g[d.id], sec = d.id.startsWith('SEC'), r = RATE[d.id.slice(0, 3).replace('-', '')] ?? RATE.CK!, n = (need[sec ? 'SEC' : d.id] ?? 0) * (sec ? 0.5 : 1);
    let want = n / (900 * r * 0.88);
    if (d.auto) want = Math.max(d.min, (n - 900 * d.auto * 0.045 * (s.egates[d.id as 'PPD-1'] ? 0.8 : 0)) / (900 * r * 0.85), n * 0.2 / (900 * r * 0.85)); // the rest needs a desk
    const w = Math.min(d.desks, Math.max(d.min, Math.ceil(want)));
    G.auto = w >= G.auto ? w : t % 300 === 0 ? G.auto - 1 : G.auto; // positions close one by one
  }
  apply(ctx, s);
}
/** Takes the plan or the manual number and checks the people on duty. */
function apply(ctx: Ctx, s: PaxState) {
  const short = ctx.fault('SEC-W', 'staff_short'), left = Object.fromEntries(Object.entries(STAFF).map(([k, n]) => [k, Math.round(n * (1 - short * 0.6))])) as Record<Pool, number>;
  ctx.alarm('SEC-W', 'PX_STAFF', short > 0, ctx.faultEvent('SEC-W', 'staff_short'));
  for (const manual of [true, false]) for (const d of GROUPS) {
    if (!d.pool) continue;
    const id = `${d.id}.open`; ctx.output(id, s.g[d.id].auto);
    if ((ctx.state.ctl[id]!.mode === 'manual') !== manual) continue;
    const n = Math.min(Math.round(ctx.state.ctl[id]!.out), d.desks, Math.floor(left[d.pool] / d.staff));
    left[d.pool] -= n * d.staff; if (n !== s.g[d.id].open) { s.g[d.id].open = Math.max(0, n); s.g[d.id].ev = ctx.state.ctl[id]!.by ?? s.g[d.id].ev; }
  }
}

// ------------------------------------------------------------ gates
const atGate = (s: PaxState, f: Flight) => { const l: Party[] = []; for (const k in s.p) { const p = s.p[k]!; if (p.s === 'gate' && p.f === f.id && p.gs === f.stand) l.push(p); } return l; };
/** Latest time to close the gate. A late aircraft, many missing people or the student can move it. */
export function gateClose(f: Flight, A: Account): number {
  const b = f.tasks?.find((x) => x.k === 'board'), other = Math.max(0, ...(f.tasks ?? []).filter((x) => ['load', 'toilet', 'gpu'].includes(x.k)).map((x) => x.est));
  const miss = A.bk - A.ab - A.ms;
  return Math.max(f.std - 600, other - 120, (b?.t0 ?? 0) + 600, A.wait ?? 0) + (miss > A.bk * 0.12 ? 900 : 0);
}
function boarding(ctx: Ctx, s: PaxState, tr: TrafficState) {
  const t = ctx.t;
  for (const f of Object.values(tr.flights)) {
    const A = s.acc[f.id];
    if (!A || A.closed || f.cargo) continue;
    if (OUT.includes(f.st) || GONE.includes(f.st)) { close(ctx, s, f, A, GONE.includes(f.st) ? 'cancelled' : 'gate'); continue; }
    const b = f.tasks?.find((x) => x.k === 'board');
    if (!b || b.st !== 1) continue;
    A.cr = Math.min(A.cr + ((cls(f) === 2 ? 17 : 11) / 60) * (appUp(ctx, 'DCS-1') && areaUp(ctx, `SW-P${STAND.get(f.stand)!.pier}`) ? 1 : 0.4), 5); // without the system, staff tick a paper list
    if (A.cr >= 1) for (const p of atGate(s, f)) {
      if (A.cr < 1) break;
      A.cr -= p.n; bagsAboard(ctx, p); s.hist.wait += (p.w - s.hist.wait) * 0.01;
      go(ctx, p, `D${f.stand}`, 'aboard');
    }
    const miss = A.bk - A.ab - A.ms;
    if (miss <= 0) { A.closed = t; continue; }
    const shut = gateClose(f, A);
    if (!A.call && t > shut - 420) { A.call = t; call(ctx, s, f); } // final call
    if (t > shut) {
      let near = false; for (const k in s.p) { const p = s.p[k]!; if (p.f === f.id && ((p.nx === 'gate' && p.t1 < t + 150) || p.nx === 'aboard' || p.s === 'gate')) { near = true; if (p.s === 'gate' && p.gs !== f.stand) near = false; } if (near) break; }
      if (!near || t > shut + 420) close(ctx, s, f, A, 'gate');
    }
  }
}
function close(ctx: Ctx, s: PaxState, f: Flight, A: Account, why: string) {
  A.closed = ctx.t; let n = 0;
  for (const k in s.p) { const p = s.p[k]!; if (p.f === f.id && p.nx === 'aboard') { A.ab += p.n; delete s.p[k]; } else if (p.f === f.id && !has(p, F.arrival)) { n += p.n; missed(ctx, s, p, f, why); } }
  A.ms = A.bk - A.ab;
  if (n) A.ev = flEvent(ctx, f, 'px_missed', f.depNo, { n }, missCause(ctx, s) ?? f.ev);
}
/** The queue that explains why people came late. */
function missCause(ctx: Ctx, s: PaxState): number | undefined {
  if (!s.link) return s.linkEv;
  for (const id of ['SEC-W', 'SEC-E', 'CK-1', 'CK-2', 'CK-3', 'CK-4', 'PPD-1'] as GroupId[]) { const a = ctx.state.alarms[`${id}|PX_QUEUE`] ?? ctx.state.alarms[`${id}|PX_CROWD`]; if (a) return a.ev; }
  return undefined;
}
function call(ctx: Ctx, s: PaxState, f: Flight, front = false) {
  for (const k in s.p) {
    const p = s.p[k]!; if (p.f !== f.id || has(p, F.arrival)) continue;
    p.m |= F.called;
    if (p.s === 'dwell') p.t1 = Math.min(p.t1, ctx.t + 20 + (p.i % 7) * 15);
    if (front && p.s === 'gate' && p.gs !== f.stand || (front && p.nx === 'gate' && p.gs !== f.stand)) { if (p.s === 'gate') { p.gs = f.stand; go(ctx, p, gateSpot(f.stand, p), 'gate'); } else p.nx = 'regate'; }
    if (front && p.s === 'queue' && p.g) { const q = s.g[p.g].q, i = q.indexOf(p.i); if (i > 3) { q.splice(i, 1); q.splice(3, 0, p.i); } }
  }
}
PROGRESS.board = (ctx, f) => { const A = ctx.mod<PaxState | undefined>('pax')?.acc[f.id]; return !A || f.cargo ? undefined : { p: A.closed ? 1 : Math.min(0.98, (A.ab + A.ms) / A.bk) }; };
// The doors stay open until the bags of missing passengers are out.
GATES.push((ctx: Ctx, f: Flight, k: TaskKey) => { const A = k === 'doors' ? ctx.mod<PaxState | undefined>('pax')?.acc[f.id] : undefined; return A?.off && ctx.t < A.off ? { rate: 0, why: 'bagmatch', reason: 'pax', ...(A.ev !== undefined ? { ev: A.ev } : {}) } : undefined; });

// ------------------------------------------------------------ module
const blank = (d: GroupDef): Group => ({ q: [], sv: Array.from({ length: d.desks + d.auto }, () => ({ p: 0, t: 0 })), up: Array.from({ length: d.desks + d.auto }, () => 0), open: d.min, good: d.desks, wt: 0, srv: [], busy: 0, us: 0, auto: d.min });
export const pax: Module<PaxState> = {
  id: 'pax',
  init(ctx) {
    return { n: 1, p: {}, g: Object.fromEntries(GROUPS.map((d) => [d.id, blank(d)])) as Record<GroupId, Group>, acc: {}, cab: {}, seen: [], fids: {}, fidsT: ctx.t, link: true, sign: 'auto', egates: { 'PPD-1': true, 'PPA-1': true }, c: { made: 0, flown: 0, exit: 0, missed: 0 }, hist: { missed: [], wait: 0 }, occ: { land: 0, air: 0, arr: 0 } };
  },
  step(ctx, s) {
    const t = ctx.t, tr = ctx.mod<TrafficState>('traffic');
    screens(ctx, s, tr);
    if (t % 30 === 0 || !s.seen.length && s.n === 1) {
      for (const f of Object.values(tr.flights)) {
        if (f.cargo || s.acc[f.id] || GONE.includes(f.st) || f.std - t > HORIZON) continue;
        openFlight(ctx, s, tr, f);
      }
      if (s.n > 1 && !s.seen.length) s.seen.push('start');
    }
    if (t % 5 === 0) { evacuate(ctx, s, tr); arrivals(ctx, s, tr); }
    // Everyone whose walk or stay ends now
    for (const k in s.p) {
      const p = s.p[k]!;
      if (t < p.t1) continue;
      if (p.s === 'home') { if (evacuated(ctx, 'departures') !== undefined) { p.t1 = t + 30; continue; } if (!p.rd) { p.rd = 1; const late = leaveHome(ctx, p.i, p.n); if (late > 20) { p.t1 = t + Math.round(late); continue; } } p.t0 = t; atKerb(ctx, p.i, p.n); next(ctx, s, tr, p, 'kerb'); }
      else if (p.s === 'walk') {
        if (p.nx === 'turn') { leave(ctx, p); continue; }
        if (p.nx === 'regate') { const f = tr.flights[p.f]; if (f) { p.gs = f.stand; go(ctx, p, gateSpot(f.stand, p), 'gate'); } else leave(ctx, p); continue; }
        next(ctx, s, tr, p, p.nx!);
      }
      else if (p.s === 'dwell') { const f = tr.flights[p.f]; if (f && !GONE.includes(f.st)) toGate(ctx, s, f, p); else missed(ctx, s, p, f, 'cancelled'); }
      else if (p.s === 'reclaim' && t % 5 === 0 && bagsOnBelt(ctx, p)) { takeBags(ctx, p); next(ctx, s, tr, p, 'claimed'); }
    }
    if (t % 60 === 0 || s.g['SEC-W'].auto === 1 && t % 10 === 0) staffing(ctx, s, tr); else if (t % 5 === 0) apply(ctx, s);
    for (const d of GROUPS) groupStep(ctx, s, tr, d);
    boarding(ctx, s, tr);
    if (t % 10 === 0) report(ctx, s, tr);
  },
  commands: {
    'pax.sign': (_c, s, c) => { const v = String(c.args?.to ?? 'auto'); if (!['auto', 'W', 'E'].includes(v)) return { ok: false, reason: 'not_found' }; s.sign = v as 'auto'; return { ok: true }; },
    'pax.egates': (_c, s, c) => { const k = c.target as 'PPD-1'; if (s.egates[k] === undefined) return { ok: false, reason: 'not_found' }; s.egates[k] = c.args?.on !== false; return { ok: true }; },
    'pax.call': (ctx, s, c) => { const f = ctx.mod<TrafficState>('traffic').flights[c.target ?? ''], A = f && s.acc[f.id]; if (!f || !A || A.closed) return { ok: false, reason: 'not_now' }; A.call = ctx.t; call(ctx, s, f, true); return { ok: true }; },
    'pax.wait': (ctx, s, c) => { const f = ctx.mod<TrafficState>('traffic').flights[c.target ?? ''], A = f && s.acc[f.id]; if (!f || !A || A.closed) return { ok: false, reason: 'not_now' }; A.wait = Math.max(gateClose(f, { ...A, wait: 0 }), ctx.t) + Math.min(30, Number(c.args?.min ?? 10)) * 60; return { ok: true }; },
    'pax.close': (ctx, s, c) => { const f = ctx.mod<TrafficState>('traffic').flights[c.target ?? ''], A = f && s.acc[f.id]; if (!f || !A || A.closed || f.tasks?.find((x) => x.k === 'board')?.st !== 1) return { ok: false, reason: 'not_now' }; close(ctx, s, f, A, 'gate'); return { ok: true }; },
  },
  view: (ctx, s) => ({
    g: Object.fromEntries(Object.entries(s.g).map(([k, G]) => [k, { q: people(s, G.q), sv: G.sv.map((v, i) => (v.p ? (v.b ? 3 : 2) : G.up[i] && ctx.t >= G.up[i]! ? 1 : 0)), open: G.open, good: G.good, wt: G.wt, busy: G.busy, auto: G.auto }])),
    acc: s.acc, fids: s.fids, link: s.link, sign: s.sign, egates: s.egates, c: s.c, occ: s.occ, wait: s.hist.wait, missed24: s.hist.missed.length,
    where: whereabouts(s), age: ctx.t - s.fidsT,
  }),
  query(ctx, s, name, arg) {
    if (name === 'crowd') return crowd(ctx, s);
    if (name === 'person') return s.p[String(arg)] ?? null;
    if (name === 'flight') return Object.values(s.p).filter((p) => p.f === arg).sort((a, b) => a.i - b.i).slice(0, 400);
    return null;
  },
};
export interface PaxView { g: Record<GroupId, { q: number; sv: number[]; open: number; good: number; wt: number; busy: number; auto: number }>; acc: Record<string, Account>; fids: Record<string, Fids>; link: boolean; sign: string; egates: Record<string, boolean>; c: PaxState['c']; occ: PaxState['occ']; wait: number; missed24: number; where: Record<string, Record<string, number>>; age: number }

/** For each flight: how many people are where? */
function whereabouts(s: PaxState) {
  const out: Record<string, Record<string, number>> = {};
  for (const k in s.p) {
    const p = s.p[k]!; if (!p.f || has(p, F.arrival)) continue;
    const c = p.b[0]!, w = p.s === 'home' ? 'home' : p.s === 'cab' ? 'connecting' : p.s === 'gate' ? 'gate' : p.nx === 'aboard' ? 'aboard' : p.nx === 'gate' ? 'togate' : 'MLpSt'.includes(c) && p.s !== 'serve' || c === 'q' ? 'airside' : 'landside';
    const o = (out[p.f] ??= {}); o[w] = (o[w] ?? 0) + p.n;
  }
  return out;
}
/** Every person in the terminal as numbers: id, size, start and end of the way, mode, colour. The scene draws them. */
function crowd(ctx: Ctx, s: PaxState) {
  const keys: string[] = [], idx = new Map<string, number>(), rows: number[] = [], key = (k: string) => { let i = idx.get(k); if (i === undefined) { idx.set(k, (i = keys.length)); keys.push(k); } return i; };
  const put = (p: Party, a: string, b: string, t0: number, t1: number, mode: number) => rows.push(p.i, p.n, key(a), key(p.x && mode === 0 ? `${b}|${p.x}` : b), t0, t1, mode, p.m, p.bg && !p.bl ? p.bg : p.nx === 'exit' || p.g === 'CUS-1' ? p.bg : 0);
  for (const k in s.p) { const p = s.p[k]!; if (p.s === 'home' || p.s === 'cab' || p.s === 'queue') continue; put(p, p.a, p.b, p.t0, p.t1, p.s === 'walk' ? 0 : p.s === 'serve' ? 1 : 2); }
  for (const d of GROUPS) s.g[d.id].q.forEach((i, n) => { const p = s.p[i]!, q = d.queue(n); put(p, q, q, 0, 0, 3); });
  return { t: ctx.t, keys, rows };
}
export interface Crowd { t: number; keys: string[]; rows: number[] }

/** Screens copy the airport database every ten seconds. Without the link they keep the old text. */
function screens(ctx: Ctx, s: PaxState, tr: TrafficState) {
  const t = ctx.t, ok = !ctx.fault('LNK-AODB', 'link_down') && ctx.powered('LNK-AODB') && appUp(ctx, 'AODB-1') && appUp(ctx, 'FDS-1') && areaUp(ctx, 'SW-T');
  if (ok !== s.link) { s.link = ok; s.linkEv = ctx.emit(ok ? 'px_link_up' : 'px_link_down', 'LNK-AODB', undefined, { cause: ctx.faultEvent('LNK-AODB') ?? (appUp(ctx, 'AODB-1') ? undefined : appEvent(ctx, 'AODB-1')) ?? (appUp(ctx, 'FDS-1') ? undefined : appEvent(ctx, 'FDS-1')) ?? (areaUp(ctx, 'SW-T') ? undefined : areaEvent(ctx, 'SW-T')) ?? s.linkEv }); }
  // Staff can write the changes by hand every five minutes when the database link is down.
  if (ok ? t % 10 : !((ctx.state.mods.it as ItState | undefined)?.manual && ctx.powered('FIDS-1') && t % 300 === 0)) return;
  s.fidsT = t;
  for (const f of Object.values(tr.flights)) {
    if (f.cargo || GONE.includes(f.st) || OUT.includes(f.st) || f.std - t > HORIZON) { if (s.fids[f.id]) delete s.fids[f.id]; continue; }
    const e = etd(f), o = s.fids[f.id];
    if (!o) { s.fids[f.id] = { g: f.stand, etd: e }; continue; }
    const shift = e - o.etd;
    if (o.g === f.stand && Math.abs(shift) < 240) continue;
    const moved = o.g !== f.stand; o.g = f.stand; if (Math.abs(shift) >= 240) o.etd = e;
    for (const k in s.p) {
      const p = s.p[k]!; if (p.f !== f.id || has(p, F.arrival)) continue;
      if (p.s === 'dwell' && Math.abs(shift) >= 240) p.t1 = Math.max(t + 30, p.t1 + shift);
      if (moved && p.s === 'gate') { p.gs = f.stand; go(ctx, p, gateSpot(f.stand, p), 'gate', 20 + (p.i % 9) * 10); } else if (moved && p.nx === 'gate') p.nx = 'regate';
    }
  }
}

/** Arriving passengers leave the aircraft at the pace of the task “passengers off”. */
function arrivals(ctx: Ctx, s: PaxState, tr: TrafficState) {
  for (const f of Object.values(tr.flights)) {
    if (f.cargo) continue;
    if (!f.aibt) { if (GONE.includes(f.st) && s.cab[f.id]) { for (const i of [...s.cab[f.id]!]) { const p = s.p[i]; if (p) { const o = tr.flights[p.f]; if (p.f && s.acc[p.f]) missed(ctx, s, p, o, 'connection'); else { s.c.missed += p.n; delete s.p[i]; } } } delete s.cab[f.id]; } continue; }
    const off = f.tasks?.find((x) => x.k === 'deboard');
    if (!s.seen.includes(f.id)) {
      if (!off) { if (!PARKED.includes(f.st)) s.seen.push(f.id); continue; }
      s.seen.push(f.id); if (s.seen.length > 200) s.seen.shift();
      if (off.st === 2 && ctx.t - f.aibt > 1500) { delete s.cab[f.id]; continue; } // before the simulation started
      const list = (s.cab[f.id] ??= []); let left = f.paxIn - list.reduce((a, i) => a + (s.p[i]?.n ?? 0), 0);
      while (left > 0) { const p = create(ctx, s, f, left, F.arrival); left -= p.n; p.s = 'cab'; p.m &= ~F.called; list.push(p.i); }
      list.sort((a, b) => ((a * 7919) % 1009) - ((b * 7919) % 1009)); // no order by kind of passenger
      landBags(ctx, f, list.map((i) => s.p[i]!));
    }
    const list = s.cab[f.id]; if (!list?.length || !off?.st) continue;
    let keep = off.st === 2 ? 0 : f.paxIn * (1 - off.p / off.d); let inside = list.reduce((a, i) => a + (s.p[i]?.n ?? 0), 0);
    const door = `D${f.stand}`, remote = !STAND.get(f.stand)!.contact;
    while (list.length && inside > keep) { const p = s.p[list.shift()!]; if (!p) continue; inside -= p.n; p.a = p.b = door; p.s = 'walk'; p.nx = 'cabin'; p.t0 = ctx.t; p.t1 = ctx.t + (remote ? 200 : 20) + (p.i % 5) * 4; keep = Math.max(0, keep); }
    if (!list.length) delete s.cab[f.id];
  }
}

function report(ctx: Ctx, s: PaxState, tr: TrafficState) {
  const t = ctx.t, o = { land: 0, air: 0, arr: 0 }, wait: Record<string, number> = {}; let risk = 0;
  for (const k in s.p) {
    const p = s.p[k]!; if (p.s === 'home' || p.s === 'cab') continue;
    const c = p.b[0]!; if (has(p, F.arrival)) o.arr += p.n; else if ('KkcCQS'.includes(c)) o.land += p.n; else o.air += p.n;
    if (p.s === 'gate' && p.gs) wait[p.gs] = (wait[p.gs] ?? 0) + p.n;
    if (p.f && 'KkcCQ'.includes(c) && !has(p, F.arrival)) { const f = tr.flights[p.f]; if (f && gateGoal(f) - t < walkLeft(p)) risk += p.n; }
  }
  s.occ = o;
  ctx.setPoint('BLD-T.people', o.land + o.air + o.arr); ctx.setPoint('BLD-T.landside', o.land); ctx.setPoint('BLD-T.airside', o.air); ctx.setPoint('BLD-T.arrivals', o.arr);
  while (s.hist.missed.length && s.hist.missed[0]! < t - 86400) s.hist.missed.shift();
  ctx.setPoint('BLD-T.missed', s.hist.missed.length); ctx.setPoint('BLD-T.atrisk', risk);
  let discomfort = 0;
  for (const d of GROUPS) {
    const G = s.g[d.id], n = people(s, G.q), k = d.id.slice(0, 3).replace('-', ''), act = Math.min(G.open, G.good) + (d.auto && (!d.desks || (s.egates[d.id as 'PPD-1'] && !ctx.fault(d.id, 'egates_down'))) ? d.auto : 0);
    G.us += ((act ? (100 * G.busy) / Math.max(act, G.busy) : 0) - G.us) * 0.02; // average of the last quarter of an hour
    const blocked = G.sv.filter((v) => v.b).length, w0 = G.q.length ? t - (s.p[G.q[0]!]?.tq ?? t) : 0, rate = Math.max(G.srv.length / 900, act * (RATE[k] ?? 0.02) * 0.3);
    const w = G.q.length ? Math.max(w0, Math.min(5400, rate ? n / rate : 5400)) : G.wt * 0.3; // time that a new person must expect
    ctx.setPoint(`${d.id}.queue`, n); ctx.setPoint(`${d.id}.wait`, w / 60); ctx.setPoint(`${d.id}.open`, act); ctx.setPoint(`${d.id}.use`, G.us); ctx.setPoint(`${d.id}.density`, Math.min(99, d.area / Math.max(1, n))); ctx.setPoint(`${d.id}.served`, G.srv.length * 4);
    if (d.id !== 'KSK-1') { const why = blocked ? G.ev : lanes(ctx, d) ?? G.ev; ctx.alarm(d.id, 'PX_QUEUE', w > 1200 && n > 20, why); ctx.alarm(d.id, 'PX_CROWD', d.area / Math.max(1, n) < 1, why); if (d.id === 'TRF-1' || d.id.startsWith('PP')) ctx.alarm(d.id, 'PX_LANE', !!(ctx.fault(d.id, 'lane_down') || ctx.fault(d.id, 'egates_down')), ctx.faultEvent(d.id)); }
    discomfort += Math.min(12, (w / 60) * 0.4) + (d.area / Math.max(1, n) < 1.2 ? 6 : 0);
  }
  // Heat, bad air and closed toilets also cost comfort.
  const hv = ctx.state.mods.hvac as HvacState | undefined; if (hv) for (const id of ['HZ-CHK', 'HZ-AIR', 'HZ-ARR', 'HZ-PA', 'HZ-PB']) { const z = hv.z[id]!; discomfort += Math.min(9, Math.max(0, z.t - 25.5) * 2.6) + Math.min(3, Math.max(0, z.co2 - 1100) * 0.006); } if (!waterOk(ctx)) discomfort += 12;
  for (let i = 0; i < 10; i++) { const id = laneId(i); ctx.alarm(id, 'PX_LANE', ctx.fault(id, 'lane_down') > 0, ctx.faultEvent(id)); }
  ctx.setPoint('BLD-T.comfort', Math.max(0, 100 - discomfort));
  for (const id of Object.keys(ctx.state.points)) if (id.startsWith('GATE-')) ctx.setPoint(id, wait[id.slice(5, -8)] ?? 0);
  for (const g of Object.keys(wait)) ctx.setPoint(`GATE-${g}.waiting`, wait[g]!);
  ctx.alarm('BLD-T', 'PX_RISK', risk >= 15, missCause(ctx, s));
  const age = t - s.fidsT; ctx.setPoint('FIDS-1.age', age, age > 60 ? 'stale' : 'good'); ctx.setPoint('LNK-AODB.link', s.link ? 1 : 0);
  ctx.alarm('LNK-AODB', 'PX_LINK', !s.link, s.linkEv); ctx.alarm('FIDS-1', 'PX_FIDS', age > 60 || !ctx.powered('FIDS-1'), s.link ? ctx.supplyEvent('FIDS-1') : s.linkEv);
  // Accounts of flights that have left
  for (const [id, A] of Object.entries(s.acc)) {
    const f = tr.flights[id];
    if (f && !GONE.includes(f.st)) continue;
    if (!A.closed && f) close(ctx, s, f, A, 'cancelled');
    if (!A.gone) { s.c.flown += f?.st === 'departed' || !f ? A.ab : 0; if (f && f.st !== 'departed') { s.c.missed += A.ab; } A.gone = true; }
    if (!f && t - (A.closed ?? t) > 7200) delete s.acc[id];
  }
}
const lanes = (ctx: Ctx, d: GroupDef) => { if (!d.id.startsWith('SEC')) return ctx.faultEvent(d.id) ?? (ctx.powered(d.id) ? undefined : ctx.supplyEvent(d.id)); for (let i = 0; i < 5; i++) { const e = ctx.faultEvent(laneId(d.id === 'SEC-W' ? i : 5 + i)); if (e !== undefined) return e; } return ctx.powered(d.id) ? undefined : ctx.supplyEvent(d.id); };
const gateGoal = (f: Flight) => etd(f) - 720;
const walkLeft = (p: Party) => (p.b[0] === 'Q' ? 420 : 600) / p.v;
