import { evacuated } from './fire';
import type { Command, CommandResult } from '../types';
import type { Ctx, Module } from '../context';
import type { Flight } from '../flights';
import { GONE, OUT } from '../flights';
import { MAKEUPS, ZONES, ZONE, type ZoneDef } from '@/seed/baggage';
import { PROGRESS } from './stands';
import { flEvent, type TrafficState } from './traffic';
import { etd, F, type PaxState, type Party } from './pax';
import { appUp, areaUp } from './it';

/**
 * One bag. `z` is the belt zone or one of these places:
 * CART (sorted, on a cart), HOLD (in the aircraft), TOW (cart from the aircraft), LEFT (missed the flight).
 */
export interface Bag { i: number; f: string; p: number; z: string; e: number; h: (string | number)[]; ok?: 1; off?: 1; nr?: 0 | 1; sc?: 0 | 1 | 2; tx?: 1; t0: number }
export interface Zone {
  n: string[] | number[]; // bags in the order of the belt
  c: number; // running time of the belt in seconds
  last: number; // time of the last bag that entered
  stop?: boolean; es?: boolean; iso?: boolean; // stopped, emergency stop pressed, isolated for work
  jam?: number; crew?: number; clr?: number; // jam since, time when the team is done, end of the clearing work
  held?: boolean; hev?: number; ev?: number; // waits for the next belt, and why
  up: number; // time when it may run again
  on: boolean;
}
export interface BagState {
  n: number; b: Record<string, Bag>; z: Record<string, Zone & { n: number[] }>;
  mu: Record<string, number>; car: Record<string, number>; carB: number[];
  tow: { i: number; f: string; k: number; n: number }[]; // bags that wait for unloading: k of n
  div: 0 | 1 | 2; // 0 both lines, 1 or 2: all bags on one line
  c: { made: number; flown: number; left: number; off: number; claimed: number; noread: number; read: number; jams: number };
  left24: number[]; time: number; rate: number[];
  fl: Record<string, { sys: number; cart: number[]; hold: number; loaded: number; left: number; cr: number; gone?: boolean }>;
  fire?: number | undefined; // event of a fire alarm in the baggage hall
  bad: number; // bags that flew without their owner: must stay 0
}
const B = (ctx: Ctx) => ctx.mod<BagState>('baggage');
const EARLY = 150 * 60, LONG = 100;
const running = (z: Zone) => z.on;
const flightOf = (s: BagState, f: string) => (s.fl[f] ??= { sys: 0, cart: [], hold: 0, loaded: 0, left: 0, cr: 0 });

// ------------------------------------------------------------ used by the passenger model
const room = (ctx: Ctx, s: BagState, id: string) => { const z = s.z[id]!, d = ZONE.get(id)!; return running(z) && z.n.length < d.cap && ctx.t - z.last >= d.gap; };
function enter(ctx: Ctx, s: BagState, b: Bag, id: string) {
  const z = s.z[id]!, d = ZONE.get(id)!;
  b.z = id; b.e = z.c + (d.kind === 'inspect' ? ctx.range('bag', 150, 290) : d.time); z.last = ctx.t; z.n.push(b.i); b.h.push(id, ctx.t);
  // Now and then a bag gets stuck. Fast sorters jam more often.
  if (['sorter', 'trunk', 'collector'].includes(d.kind) && !z.jam && ctx.rng('jam') < 0.00006 * speed(ctx, d) ** 3) jam(ctx, s, id, ctx.t + ctx.range('jam', 240, 480));
}
const speed = (ctx: Ctx, d: ZoneDef) => (d.kind === 'sorter' ? Math.min(1.3, Math.max(0.4, ctx.output(`${d.id}.speed`, 100) / 100)) : 1);
function jam(ctx: Ctx, s: BagState, id: string, crew?: number, cause?: number) { const z = s.z[id]!; z.jam = ctx.t; z.crew = crew; s.c.jams++; z.ev = ctx.emit('bg_jam', id, undefined, { cause: cause ?? 0 }); }
/** Puts the bags of a party on the collector belt. Returns false when the belt has no room. */
export function dropBags(ctx: Ctx, isl: number, p: Party): boolean {
  const s = B(ctx), id = `CB-${isl}`, z = s.z[id]!;
  if (!running(z) || z.n.length + p.bg > ZONE.get(id)!.cap) return false;
  p.bl = [];
  for (let k = 0; k < p.bg; k++) { const b = make(ctx, s, p, p.f); enter(ctx, s, b, id); b.e += k * 2; flightOf(s, p.f).sys++; }
  return true;
}
function make(ctx: Ctx, s: BagState, p: Party, f: string): Bag { const b: Bag = { i: s.n++, f, p: p.i, z: '', e: 0, h: [], t0: ctx.t }; s.b[b.i] = b; (p.bl ??= []).push(b.i); s.c.made++; return b; }
export const collectorEvent = (ctx: Ctx, isl: number) => { const z = B(ctx).z[`CB-${isl}`]!; return z.on ? z.hev ?? z.ev : z.ev; };
/** The owner is on board: the bag may fly. */
export function bagsAboard(ctx: Ctx, p: Party) { const s = B(ctx); for (const i of p.bl ?? []) if (s.b[i]) s.b[i]!.ok = 1; }
/** The owner missed the flight. Returns the number of bags that must come out of the aircraft. */
export function bagMissed(ctx: Ctx, p: Party): number {
  const s = B(ctx); let n = 0;
  for (const i of p.bl ?? []) {
    const b = s.b[i]; if (!b) continue;
    b.off = 1;
    if (b.z === 'HOLD') { n++; flightOf(s, b.f).hold--; s.c.off++; ctx.emit('bg_off', undefined, { bag: tag(i) }, { cause: undefined }); delete s.b[i]; }
    else if (b.z === 'CART') { const l = flightOf(s, b.f).cart, k = l.indexOf(i); if (k >= 0) l.splice(k, 1); s.c.off++; delete s.b[i]; }
  }
  return n;
}
export const tag = (i: number) => `MR ${String(100000 + i).slice(-6)}`;
/** Bags of an arriving aircraft: they leave the hold at the pace of the task “unloading”. */
export function landBags(ctx: Ctx, f: Flight, list: Party[]) {
  const s = B(ctx), all: Bag[] = [];
  if (!s.car[f.id]) { let best = 0; for (let i = 1; i < 5; i++) if (s.carB[i]! < s.carB[best]!) best = i; s.car[f.id] = best; s.carB[best]! += f.paxIn; }
  for (const p of list) for (let k = 0; k < p.bg; k++) { const b = make(ctx, s, p, p.f); b.z = 'TOW'; b.h.push('TOW', ctx.t); if ((p.m & F.transfer) && p.f) { b.tx = 1; flightOf(s, p.f).sys++; } all.push(b); }
  all.sort((a, b) => ((a.i * 6151) % 997) - ((b.i * 6151) % 997));
  all.forEach((b, k) => s.tow.push({ i: b.i, f: f.id, k, n: all.length }));
}
export const bagsOnBelt = (ctx: Ctx, p: Party) => { const s = B(ctx); return (p.bl ?? []).every((i) => { const b = s.b[i]; return !b || (b.z.startsWith('CAR-') && b.e <= s.z[b.z]!.c && b.e > 0); }); };
export function takeBags(ctx: Ctx, p: Party) { const s = B(ctx); for (const i of p.bl ?? []) { const b = s.b[i]; if (!b) continue; const l = s.z[b.z]!.n, k = l.indexOf(i); if (k >= 0) l.splice(k, 1); s.c.claimed++; s.time += 0; delete s.b[i]; } }

// ------------------------------------------------------------ the way of a bag
const SORT = [1, 2] as const;
const lineUp = (s: BagState, k: 1 | 2) => (s.div ? s.div : k);
/** After a check by a person a bag can go to either sorter. It takes the one that runs. */
const either = (s: BagState, b: Bag) => { const k = s.div || SORT[b.i % 2]!; return `SRT-${s.z[`SRT-${k}`]!.on ? k : 3 - k}`; };
/** Next zone for a bag at the end of its zone. An empty text means: it leaves the belts here. */
function nextZone(ctx: Ctx, s: BagState, tr: TrafficState, b: Bag, d: ZoneDef): string {
  const no = Number(d.id.split('-')[1]);
  switch (d.kind) {
    case 'collector': return `TL-${lineUp(s, no <= 2 ? 1 : 2)}`;
    case 'transferin': return `TL-${lineUp(s, 2)}`;
    case 'trunk': return `XR-${no}`;
    // Most bags are clear at once. A person looks at the pictures of the others, and a few are inspected by hand.
    case 'xray': b.sc ??= ctx.rng('bag') < 0.8 ? 0 : ctx.rng('bag') < 0.88 ? 1 : 2; return b.sc ? 'OPR-1' : `SRT-${lineUp(s, no as 1 | 2)}`;
    case 'review': return b.sc === 2 ? 'INS-1' : either(s, b);
    case 'coding': b.nr = 0; return either(s, b); // a person typed the number
    case 'inspect': return either(s, b);
    case 'store': return either(s, b);
    case 'sorter': {
      if (b.nr === undefined) { s.c.read++; if (ctx.rng('bag') < (!appUp(ctx, 'BMSG-1') || !areaUp(ctx, 'SW-BH') ? 0.5 : ctx.fault('BHS-1', 'reader_dirty') ? 0.05 + 0.4 * ctx.fault('BHS-1', 'reader_dirty') : 0.015)) { b.nr = 1; s.c.noread++; } else b.nr = 0; }
      if (b.nr) return 'MES-1';
      const f = tr.flights[b.f];
      if (f && !b.off && etd(f) - ctx.t > EARLY && s.z['EBS-1']!.n.length < ZONE.get('EBS-1')!.cap) return 'EBS-1';
      return `MU-${makeup(ctx, s, tr, b.f) + 1}`;
    }
    default: return '';
  }
}
function makeup(_ctx: Ctx, s: BagState, tr: TrafficState, f: string): number {
  if (s.mu[f] !== undefined) return s.mu[f];
  const load = Array.from({ length: MAKEUPS }, () => 0);
  for (const [k, m] of Object.entries(s.mu)) { const x = tr.flights[k]; if (x && !OUT.includes(x.st) && !GONE.includes(x.st)) load[m]! += x.paxOut; }
  let best = 0; for (let i = 1; i < MAKEUPS; i++) if (load[i]! < load[best]!) best = i;
  return (s.mu[f] = best);
}
/** The bag reached the end of the belts. */
function finish(ctx: Ctx, s: BagState, tr: TrafficState, b: Bag) {
  const f = tr.flights[b.f], A = flightOf(s, b.f);
  A.sys--; s.rate.push(ctx.t); s.time += (ctx.t - b.t0 - s.time) * 0.02;
  const load = f?.tasks?.find((x) => x.k === 'load');
  if (b.off) { s.c.off++; delete s.b[b.i]; return; }
  if (!f || GONE.includes(f.st) || OUT.includes(f.st) || load?.st === 2) { leftBehind(ctx, s, b); return; }
  b.z = 'CART'; b.h.push('CART', ctx.t); A.cart.push(b.i);
}
function leftBehind(ctx: Ctx, s: BagState, b: Bag) { s.c.left++; flightOf(s, b.f).left++; s.left24.push(ctx.t); delete s.b[b.i]; }

function zoneStep(ctx: Ctx, s: BagState, tr: TrafficState, d: ZoneDef, i: number) {
  const z = s.z[d.id]!, t = ctx.t, power = ctx.powered(d.id), trip = ctx.fault(d.id, 'motor_trip') || ctx.fault(d.id, 'xray_down');
  if (ctx.fault(d.id, 'bag_jam') && !z.jam) jam(ctx, s, d.id, undefined, ctx.faultEvent(d.id, 'bag_jam'));
  if (z.jam && z.crew && t >= z.crew && !z.stop) clearJam(ctx, s, d.id);
  if (z.clr && t >= z.clr) { z.clr = undefined; clearJam(ctx, s, d.id); }
  const want = power && !trip && !z.jam && !z.stop && !z.es && !z.iso && s.fire === undefined;
  if (!want) {
    if (z.on) { z.on = false; if (!z.jam) z.ev = ctx.emit('bg_stop', d.id, { reason: !power ? 'nopower' : s.fire !== undefined ? 'evacuation' : trip ? 'motor' : 'person' }, { cause: s.fire !== undefined ? s.fire : !power ? ctx.supplyEvent(d.id) : trip ? ctx.faultEvent(d.id) : ctx.cause ?? z.ev }); }
    z.up = t + 3 + i; // belts start one after the other, so the supply is not overloaded
  } else if (!z.on && t >= z.up) { z.on = true; z.ev = ctx.emit('bg_start', d.id, undefined, { cause: z.ev }); }
  z.held = false; if (t % 5 === 0) ctx.use(d.id, z.on ? (ctx.asset(d.id).kw ?? 5) * (0.35 + 0.4 * Math.min(1, z.n.length / d.cap)) : 0.1);
  if (!z.on) return;
  const sp = speed(ctx, d); z.c += sp;
  if (d.kind === 'carousel') return;
  if (d.kind === 'store') { // bags wait until their flight opens
    let n = 0;
    for (let k = 0; k < z.n.length && n < 1; k++) {
      const b = s.b[z.n[k]!]!, f = tr.flights[b.f];
      if (f && !b.off && !GONE.includes(f.st) && etd(f) - t > EARLY - 240) continue;
      const to = nextZone(ctx, s, tr, b, d); if (!room(ctx, s, to) || s.z[to]!.n.length > LONG) break;
      z.n.splice(k, 1); enter(ctx, s, b, to); n++;
    }
    return;
  }
  for (let guard = 0; guard < 6 && z.n.length; guard++) {
    const b = s.b[z.n[0]!]; if (!b) { z.n.shift(); continue; }
    if (b.e > z.c) break;
    const to = nextZone(ctx, s, tr, b, d);
    if (!to) { z.n.shift(); finish(ctx, s, tr, b); continue; }
    if (room(ctx, s, to)) { z.n.shift(); enter(ctx, s, b, to); continue; }
    if (d.kind === 'sorter') { b.e = z.c + d.time; z.n.shift(); z.n.push(b.i); continue; } // one more round
    const y = s.z[to]!; if (y.n.length >= ZONE.get(to)!.cap || !y.on) { z.held = true; z.hev = y.on ? y.hev ?? y.ev : y.ev; }
    z.c -= sp; break;
  }
  if (d.kind === 'sorter' && z.n.length >= d.cap) z.hev = undefined;
}
function clearJam(ctx: Ctx, s: BagState, id: string) {
  const z = s.z[id]!; z.jam = undefined; z.crew = undefined; z.ev = ctx.emit('bg_clear', id, undefined, { cause: z.ev });
  ctx.state.faults = ctx.state.faults.filter((f) => !(f.active && f.type === 'bag_jam' && f.target === id));
}

/** Loading: carts go to the aircraft while the task “loading” runs. */
function loading(ctx: Ctx, s: BagState, tr: TrafficState) {
  for (const f of Object.values(tr.flights)) {
    const A = s.fl[f.id], x = f.tasks?.find((q) => q.k === 'load');
    if (!A || !x) continue;
    if (x.st === 1 || (x.st === 2 && A.cart.length)) {
      A.cr = Math.min(12, A.cr + Math.max(0.15, (f.paxOut * 0.85) / (x.d * 0.7)));
      while (A.cart.length && (A.cr >= 1 || x.st === 2)) { A.cr--; const b = s.b[A.cart.shift()!]; if (!b) continue; b.z = 'HOLD'; b.h.push('HOLD', ctx.t); A.hold++; A.loaded++; }
    }
  }
}
/** Bags that may still reach the aircraft. After the last loading time the aircraft leaves without them. */
PROGRESS.load = (ctx, f) => {
  const s = ctx.mod<BagState | undefined>('baggage'), A = s?.fl[f.id]; if (!s || !A || f.cargo) return undefined;
  const wait = A.sys + A.cart.length; if (wait <= 0) return undefined;
  const cut = Math.max(f.std - 480, f.tasks!.find((x) => x.k === 'load')!.t0 ?? 0) + (A.sys > (A.sys + A.loaded + A.cart.length) * 0.1 ? 900 : 0);
  return ctx.t < cut || A.cart.length ? { max: 0.96 } : undefined;
};

const zone = (s: BagState, c: Command) => s.z[c.target ?? ''];
const no = (reason: string): CommandResult => ({ ok: false, reason });
export const baggage: Module<BagState> = {
  id: 'baggage',
  init(ctx) {
    return { n: 1, b: {}, z: Object.fromEntries(ZONES.map((d) => [d.id, { n: [], c: 0, last: 0, up: ctx.t, on: true }])), mu: {}, car: {}, carB: [0, 0, 0, 0, 0], tow: [], div: 0, c: { made: 0, flown: 0, left: 0, off: 0, claimed: 0, noread: 0, read: 0, jams: 0 }, left24: [], time: 420, rate: [], fl: {}, bad: 0 };
  },
  step(ctx, s) {
    const t = ctx.t, tr = ctx.mod<TrafficState>('traffic'); s.fire = evacuated(ctx, 'bags');
    for (let i = ZONES.length - 1; i >= 0; i--) zoneStep(ctx, s, tr, ZONES[i]!, i);
    if (t % 2 === 0) { loading(ctx, s, tr); unload(ctx, s, tr); }
    if (t % 10 === 0) report(ctx, s, tr);
  },
  commands: {
    'bag.stop': (_c, s, c) => { const z = zone(s, c); if (!z) return no('not_found'); z.stop = true; return { ok: true }; },
    'bag.start': (ctx, s, c) => { const z = zone(s, c); if (!z) return no('not_found'); if (z.es) return no('reset_first'); if (z.iso) return no('release_first'); if (z.jam) return no('clear_first'); z.stop = false; z.up = ctx.t + 5; return { ok: true }; },
    'bag.estop': (_c, s, c) => { const z = zone(s, c); if (!z) return no('not_found'); z.es = true; z.stop = true; return { ok: true }; },
    'bag.reset': (_c, s, c) => { const z = zone(s, c); if (!z) return no('not_found'); z.es = false; return { ok: true }; },
    'bag.isolate': (_c, s, c) => { const z = zone(s, c); if (!z) return no('not_found'); if (!z.stop) return no('stop_first'); z.iso = true; return { ok: true }; },
    'bag.clear': (ctx, s, c) => { const z = zone(s, c); if (!z) return no('not_found'); if (!z.jam) return no('no_jam'); if (!z.stop) return no('stop_first'); if (!z.iso) return no('isolate_first'); z.clr ??= ctx.t + 60; return { ok: true }; },
    'bag.release': (_c, s, c) => { const z = zone(s, c); if (!z) return no('not_found'); if (z.clr) return no('person_inside'); z.iso = false; return { ok: true }; },
    'bag.divert': (_c, s, c) => { const v = Number(c.args?.line ?? 0); if (![0, 1, 2].includes(v)) return no('not_found'); s.div = v as 0; return { ok: true }; },
    'bag.makeup': (_c, s, c) => { const v = Number(c.args?.n) - 1; if (!(v >= 0 && v < MAKEUPS) || !c.target) return no('not_found'); s.mu[c.target] = v; return { ok: true }; },
  },
  view: (_c, s) => ({ z: Object.fromEntries(Object.entries(s.z).map(([k, z]) => [k, { ...z, n: z.n.length }])), mu: s.mu, car: s.car, div: s.div, c: s.c, left24: s.left24.length, time: s.time, bad: s.bad, tow: s.tow.length, inside: s.c.made - s.c.flown - s.c.left - s.c.off - s.c.claimed, fl: Object.fromEntries(Object.entries(s.fl).map(([k, a]) => [k, { ...a, cart: a.cart.length }])) }),
  query(ctx, s, name, arg) {
    if (name === 'bag') { const i = Number(String(arg).replace(/\D/g, '')) - 100000; return s.b[i] ?? null; }
    if (name === 'flight') return Object.values(s.b).filter((b) => b.f === arg).slice(0, 500);
    if (name === 'zone') return (s.z[String(arg)]?.n ?? []).slice(0, 150).map((i) => s.b[i]);
    if (name === 'belts') { // place of every bag on the belts, for the 3D scene
      const rows: number[] = [], rate = ZONES.map((d) => { const z = s.z[d.id]!; return z.on && !z.held ? speed(ctx, d) / d.time : 0; });
      ZONES.forEach((d, k) => { const z = s.z[d.id]!; for (const i of z.n) { const b = s.b[i]; if (b) rows.push(i, k, 1 - (b.e - z.c) / d.time, b.sc ?? 0); } });
      return { t: ctx.t, rate, rows };
    }
    return null;
  },
};
export interface Belts { t: number; rate: number[]; rows: number[] }
export interface BagView { z: Record<string, Omit<Zone, 'n'> & { n: number }>; mu: Record<string, number>; car: Record<string, number>; div: 0 | 1 | 2; c: BagState['c']; left24: number; time: number; bad: number; tow: number; inside: number; fl: Record<string, { sys: number; cart: number; hold: number; loaded: number; left: number }> }

/** Carts bring arriving bags to the carousels and transfer bags to the transfer belt. */
function unload(ctx: Ctx, s: BagState, tr: TrafficState) {
  let used: Record<string, boolean> = {};
  const keep: BagState['tow'] = [];
  for (const w of s.tow) {
    const b = s.b[w.i]; if (!b) continue;
    const f = tr.flights[w.f], x = f?.tasks?.find((q) => q.k === 'unload');
    if (b.h[1] !== -1) { // still in the aircraft
      if (x && (x.st === 2 || x.p / x.d > (w.k + 1) / (w.n + 1)) || !f) { b.e = ctx.t + 260; b.h[1] = -1; }
      keep.push(w); continue;
    }
    if (ctx.t < b.e) { keep.push(w); continue; }
    const to = b.tx ? 'TX-1' : `CAR-${(s.car[w.f] ?? 0) + 1}`;
    if (used[to] || !room(ctx, s, to)) { keep.push(w); continue; }
    if (b.tx && b.off) { flightOf(s, b.f).sys--; s.c.off++; delete s.b[w.i]; continue; }
    used = { ...used, [to]: true }; b.h[1] = ctx.t; b.t0 = b.tx ? ctx.t : b.t0; enter(ctx, s, b, to);
  }
  s.tow = keep;
}

function report(ctx: Ctx, s: BagState, tr: TrafficState) {
  const t = ctx.t; let late = 0;
  for (const d of ZONES) {
    const z = s.z[d.id]!;
    ctx.setPoint(`${d.id}.bags`, z.n.length); ctx.setPoint(`${d.id}.running`, z.on ? 1 : 0);
    if (d.kind === 'sorter') ctx.setPoint(`${d.id}.speed`, z.on ? speed(ctx, d) * 100 : 0);
    ctx.alarm(d.id, 'BG_JAM', !!z.jam, z.ev); ctx.alarm(d.id, 'BG_FULL', d.kind !== 'store' && d.kind !== 'xray' && z.n.length >= d.cap * 0.93, z.on ? z.hev ?? z.ev : z.ev);
    if (d.kind === 'xray') ctx.alarm(d.id, 'BG_XRAY', !z.on && !!ctx.fault(d.id, 'xray_down'), z.ev);
    ctx.alarm(d.id, 'BG_STOP', !z.on && !z.jam && !(d.kind === 'xray' && ctx.fault(d.id, 'xray_down') > 0), z.ev);
  }
  while (s.rate.length && s.rate[0]! < t - 3600) s.rate.shift(); while (s.left24.length && s.left24[0]! < t - 86400) s.left24.shift();
  for (const [k, A] of Object.entries(s.fl)) {
    const f = tr.flights[k];
    if (f && etd(f) - t < 1500 && !OUT.includes(f.st) && !GONE.includes(f.st)) late += A.sys;
    if ((!f || f.st === 'departed') && !A.gone) { // the aircraft is away: close the account
      A.gone = true;
      for (const i of A.cart) if (s.b[i]) leftBehind(ctx, s, s.b[i]!);
      A.cart = []; for (const j in s.b) { const b = s.b[j]!; if (b.f === k && b.z === 'HOLD') { s.c.flown++; if (!b.ok) s.bad++; delete s.b[j]; } }
      if (A.left && f) flEvent(ctx, f, 'bg_left', f.depNo, { n: A.left }, collect(ctx, s));
    } else if (f && (f.st === 'cancelled' || f.st === 'diverted') && !A.gone) { A.gone = true; for (const j in s.b) { const b = s.b[j]!; if (b.f === k && (b.z === 'HOLD' || b.z === 'CART')) leftBehind(ctx, s, b); } A.cart = []; }
    if (!f && A.sys <= 0) { delete s.fl[k]; delete s.mu[k]; }
  }
  for (const k of Object.keys(s.car)) if (!tr.flights[k]) { s.carB[s.car[k]!] = 0; delete s.car[k]; }
  for (const f of Object.values(tr.flights)) if (s.car[f.id] !== undefined && f.aibt && t - f.aibt > 2700 && s.carB[s.car[f.id]!]! > 0) s.carB[s.car[f.id]!] = Object.keys(s.car).reduce((a, k) => { const x = tr.flights[k]; return a + (x?.aibt && s.car[k] === s.car[f.id] && t - x.aibt < 2700 ? x.paxIn : 0); }, 0);
  const inside = s.c.made - s.c.flown - s.c.left - s.c.off - s.c.claimed;
  ctx.setPoint('BHS-1.inside', inside); ctx.setPoint('BHS-1.rate', s.rate.length); ctx.setPoint('BHS-1.time', s.time / 60); ctx.setPoint('BHS-1.leftbags', s.left24.length); ctx.setPoint('BHS-1.noread', (100 * s.c.noread) / Math.max(1, s.c.read)); ctx.setPoint('BHS-1.mismatch', s.bad);
  ctx.alarm('BHS-1', 'BG_NOREAD', ctx.fault('BHS-1', 'reader_dirty') > 0 && s.z['MES-1']!.n.length > 8, ctx.faultEvent('BHS-1')); ctx.alarm('BHS-1', 'BG_LATE', late > 25, collect(ctx, s));
}
/** The jam or stop that explains late bags. */
function collect(ctx: Ctx, s: BagState): number | undefined { for (const d of ZONES) { const z = s.z[d.id]!; if (z.jam || !z.on) return z.ev; } const a = Object.values(ctx.state.alarms).find((x) => x.code.startsWith('BG_') && x.asset !== 'BHS-1'); return a?.ev; }
export type { PaxState };
