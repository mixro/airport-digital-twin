import type { Ctx, Module } from '../context';
import type { FireState } from './fire';
import { LIFT, LIFT_DEFS, LIFT_GROUPS, MOVER, MOVERS, type LiftDef } from '@/seed/lifts';
import { LEVELS, type Level } from '@/seed/site';

/** Riders who go between the same two floors. The lift model has its own riders: staff and people with luggage, in proportion to the people in the building. */
export interface Call { a: Level; b: Level; n: number; t: number }
export interface LiftState { y: number; v: number; door: number; st: 'idle' | 'move' | 'doors' | 'recall' | 'stuck' | 'lower' | 'off'; to?: Level; hold: number; in: Call[]; trips: number; ev?: number; tech?: number; out?: boolean }
export interface MoverState { v: number; dir: string; on: boolean; why?: 'person' | 'fault' | 'fire' | 'power' | undefined; load: number; pos: number; ev?: number; at?: number; ppl: number }
export interface LiftsState { l: Record<string, LiftState>; q: Record<string, Call[]>; wait: Record<string, number>; m: Record<string, MoverState>; out: string; c: { served: number; stairs: number } }

const at = (y: number, fl: Level[]) => fl.find((f) => Math.abs(LEVELS[f] - y) < 0.03);
const fireIn = (ctx: Ctx, zones: string[]) => { const f = ctx.state.mods.fire as FireState | undefined; for (const z of zones) { const s = f?.z[z]; if (s && (s.st === 'alarm' || s.st === 'safe')) return { zone: z, ev: s.ev }; } return undefined; };
const say = (ev: number | undefined) => (ev === undefined ? {} : { cause: ev });
/** Proof for the fire panel: lifts wait at the exit floor with open doors, escalators stand still. */
export function liftsSafe(ctx: Ctx, zone: string) { const s = ctx.state.mods.lifts as LiftsState | undefined; for (const d of LIFT_DEFS) if (s && d.fire.includes(zone)) { const l = s.l[d.id]!; if (l.st !== 'off' && l.st !== 'stuck' && !(l.st === 'recall' && l.door > 0.9)) return { ok: false, asset: d.id }; } return { ok: true, asset: LIFT_DEFS.find((d) => d.fire.includes(zone))?.id ?? zone }; }
export function stairsSafe(ctx: Ctx, zone: string) { const s = ctx.state.mods.lifts as LiftsState | undefined; for (const d of MOVERS) if (s && d.fire.includes(zone) && s.m[d.id]!.v > 0.02) return { ok: false, asset: d.id }; return { ok: true, asset: MOVERS.find((d) => d.fire.includes(zone))?.id ?? zone }; }
/** Extra seconds for a person who needs the lift of a pier because the escalator stands still. */
export const liftDelay = (ctx: Ctx, pier: 'PA' | 'PB') => Math.min(600, 25 + ((ctx.state.mods.lifts as LiftsState | undefined)?.wait[pier] ?? 30));

/** Which floor next? A lift finishes its direction before it turns. It also shares the calls with the other lifts of the group. */
function pick(s: LiftsState, d: LiftDef, l: LiftState): Level | undefined {
  const want = new Set<Level>(l.in.map((c) => c.b)), room = l.in.reduce((a, c) => a + c.n, 0) < LIFT.cap - 2;
  if (room) for (const c of s.q[d.group]!) {
    const other = LIFT_DEFS.some((o) => o.id !== d.id && o.group === d.group && s.l[o.id]!.to === c.a && s.l[o.id]!.st === 'move' && Math.abs(s.l[o.id]!.y - LEVELS[c.a]) < Math.abs(l.y - LEVELS[c.a])); if (!other) want.add(c.a);
  }
  const dir = l.v < 0 || (l.to && LEVELS[l.to] < l.y - 0.1) ? -1 : 1, list = [...want].filter((f) => d.floors.includes(f) && Math.abs(LEVELS[f] - l.y) > 0.1), ahead = list.filter((f) => Math.sign(LEVELS[f] - l.y) === dir), use = ahead.length ? ahead : list;
  return use.sort((a, b) => Math.abs(LEVELS[a] - l.y) - Math.abs(LEVELS[b] - l.y))[0];
}
function drive(l: LiftState, y: number, top: number) {
  const gap = y - l.y, dir = Math.sign(gap), brake = Math.sqrt(2 * LIFT.acc * Math.abs(gap)), want = dir * Math.min(top, brake); l.v += Math.max(-LIFT.acc, Math.min(LIFT.acc, want - l.v));
  if (Math.abs(gap) <= Math.max(0.05, Math.abs(l.v))) { l.y = y; l.v = 0; return true; } l.y += l.v; return false;
}
function lift(ctx: Ctx, s: LiftsState, d: LiftDef) {
  const l = s.l[d.id]!, t = ctx.t, power = ctx.powered(d.id), bad = ctx.fault(d.id, 'lift_drive'), obst = ctx.fault(d.id, 'lift_door'), fire = fireIn(ctx, d.fire), n = l.in.reduce((a, c) => a + c.n, 0), floor = at(l.y, d.floors);
  if (bad || l.st === 'stuck') {
    if (l.st !== 'stuck') { l.st = 'stuck'; l.v = 0; l.tech = t + 900; if (!floor) l.door = 0; l.ev = ctx.emit('li_stuck', d.id, { n }, { cause: ctx.faultEvent(d.id, 'lift_drive') }); }
    if (l.tech && t >= l.tech && n) { ctx.emit('li_free', d.id, { n }, say(l.ev)); l.in = []; } if (!bad) { l.st = 'lower'; } ctx.alarm(d.id, 'LI_STUCK', l.st === 'stuck', l.ev); return;
  }
  ctx.alarm(d.id, 'LI_STUCK', false);
  if (!power && l.st !== 'off') { // the battery of the lift lowers it to the next floor and opens the doors
    if (l.st !== 'lower') { l.st = 'lower'; l.v = 0; l.ev = ctx.emit('li_lower', d.id, { n }, say(ctx.supplyEvent(d.id))); }
  }
  if (l.st === 'lower') { const y = LEVELS[[...d.floors].reverse().find((f) => LEVELS[f] <= l.y + 0.05) ?? d.floors[0]!]; if (drive(l, y, 0.25)) { l.door = Math.min(1, l.door + 0.34); if (l.door >= 1) { unload(s, l, true); l.st = power ? 'doors' : 'off'; l.hold = t + 4; } } return; }
  if (l.st === 'off') { if (power) { l.st = 'doors'; l.hold = t + 6; } return; }
  if (l.out && l.st === 'idle' && !fire) return;
  if (fire) { // everybody goes to the exit floor; if the fire is there, to the floor above
    const goal: Level = fire.zone.endsWith('0') ? 'L1' : 'L0'; if (l.st !== 'recall') { l.st = 'recall'; l.to = goal; l.ev = ctx.emit('li_recall', d.id, undefined, say(fire.ev)); }
    if (Math.abs(l.y - LEVELS[goal]) > 0.03) { if (l.door > 0) l.door = Math.max(0, l.door - 0.34); else drive(l, LEVELS[goal], LIFT.speed); } else { l.y = LEVELS[goal]; l.v = 0; l.door = Math.min(1, l.door + 0.34); if (l.door >= 1) unload(s, l, true); } return;
  }
  if (l.st === 'recall') { l.st = 'doors'; l.hold = t + 5; }
  if (l.st === 'doors') {
    if (t < l.hold || obst) { l.door = Math.min(1, l.door + 0.34); if (l.door >= 1 && floor) exchange(ctx, s, d, l, floor); if (obst) l.hold = t + 3; }
    else { l.door = Math.max(0, l.door - 0.34); if (l.door === 0) l.st = 'idle'; } return;
  }
  if (l.st === 'idle') {
    if (floor && (l.in.some((c) => c.b === floor) || (s.q[d.group]!.some((c) => c.a === floor) && !l.out))) { l.st = 'doors'; l.hold = t + LIFT.door + 5; return; }
    const f = pick(s, d, l); if (f) { l.to = f; l.st = 'move'; l.trips++; } else l.to = undefined; return;
  }
  const f = pick(s, d, l); if (f && l.to && Math.abs(LEVELS[f] - l.y) > 1.6 && Math.sign(LEVELS[f] - l.y) === Math.sign(LEVELS[l.to] - l.y)) l.to = f; // a new call on the way
  if (!l.to || drive(l, LEVELS[l.to], LIFT.speed)) { l.st = 'doors'; l.hold = t + LIFT.door + 4; }
}
function unload(s: LiftsState, l: LiftState, all: boolean, floor?: Level) { const keep: Call[] = []; for (const c of l.in) if (all || c.b === floor) s.c.served += c.n; else keep.push(c); l.in = keep; }
function exchange(ctx: Ctx, s: LiftsState, d: LiftDef, l: LiftState, floor: Level) {
  const before = l.in.length; unload(s, l, false, floor); if (l.in.length !== before) l.hold = Math.max(l.hold, ctx.t + 3); if (l.out) return;
  let room = LIFT.cap - l.in.reduce((a, c) => a + c.n, 0); const q = s.q[d.group]!, rest: Call[] = [];
  for (const c of q) { if (c.a === floor && c.n <= room && d.floors.includes(c.b)) { room -= c.n; l.in.push(c); s.wait[d.group]! += (ctx.t - c.t - s.wait[d.group]!) * 0.12; l.hold = Math.max(l.hold, ctx.t + 3); } else rest.push(c); }
  s.q[d.group] = rest;
}
const PAIRS: Record<string, [Level, Level, number][]> = { W: [['L0', 'L1', 5], ['L1', 'L2', 3], ['L2', 'L1', 3], ['L1', 'L0', 3], ['B1', 'L1', 1], ['L1', 'B1', 1]], PA: [['L1', 'L0', 3], ['L0', 'L1', 2]] };
/** New riders arrive at random. More people in the building make more riders. */
function riders(ctx: Ctx, s: LiftsState) {
  for (const g of LIFT_GROUPS) {
    const lifts = LIFT_DEFS.filter((d) => d.group === g), extra = g === 'PA' && s.out.includes('1') ? 9 : g === 'PB' && s.out.includes('2') ? 9 : 1, people = ctx.val('BLD-T.people'), rate = (g.length > 1 ? people / 260_000 + 0.004 : people / 95_000 + 0.012) * extra;
    if (ctx.rng('lifts') < rate) { const P = PAIRS[g] ?? PAIRS[g === 'E' ? 'W' : 'PA']!, sum = P.reduce((a, p) => a + p[2], 0); let r = ctx.rng('lifts') * sum; const p = P.find((x) => (r -= x[2]) < 0) ?? P[0]!; s.q[g]!.push({ a: p[0], b: p[1], n: 1 + Math.floor(ctx.rng('lifts') * 3.4), t: ctx.t }); }
    // After four minutes people take the stairs.
    const q = s.q[g]!, stay = q.filter((c) => ctx.t - c.t < 240); if (stay.length !== q.length) { for (const c of q) if (!stay.includes(c)) s.c.stairs += c.n; s.wait[g]! += (240 - s.wait[g]!) * 0.2; s.q[g] = stay; }
    if (!q.length && ctx.t % 20 === 0) s.wait[g]! += (12 - s.wait[g]!) * 0.02;
    if (ctx.t % 5 === 0) { ctx.setPoint(`LMS-1.wait${g}`, s.wait[g]!); ctx.alarm(lifts[0]!.id, 'LI_WAIT', s.wait[g]! > 120, lifts.map((d) => ctx.faultEvent(d.id)).find((x) => x !== undefined) ?? ctx.supplyEvent(lifts[0]!.id)); }
  }
}
function mover(ctx: Ctx, s: LiftsState, id: string) {
  const d = MOVER.get(id)!, m = s.m[id]!, t = ctx.t, fire = fireIn(ctx, d.fire), bad = !!ctx.fault(id, 'chain_fault'), power = ctx.powered(id), stop = !power ? 'power' : fire ? 'fire' : bad ? 'fault' : undefined;
  if (stop && m.on) { m.on = false; m.why = stop; m.ev = ctx.emit('li_belt_stop', id, { why: stop === 'fault' ? 'chain' : stop === 'power' ? 'nopower' : 'evacuation' }, say(stop === 'power' ? ctx.supplyEvent(id) : stop === 'fire' ? fire!.ev : ctx.faultEvent(id, 'chain_fault'))); m.at = undefined; }
  // Staff look at the steps before they start the machine again. That needs about two minutes.
  if (!stop && !m.on && m.why && m.why !== 'person') { m.at ??= t + 90 + Math.round(ctx.range('lifts', 0, 60)); if (t >= m.at) { m.on = true; m.at = undefined; m.why = undefined; m.ev = ctx.emit('li_belt_run', id, undefined, say(m.ev)); } }
  m.load += (Math.min(100, m.ppl) - m.load) * 0.02; const full = d.kind === 'escalator' ? 0.5 : 0.65, goal = m.on ? (m.load > 3 ? full : 0.2) : 0; m.v += Math.max(-(power ? 0.08 : 0.25), Math.min(0.05, goal - m.v)); if (goal === 0 && m.v < 0.01) m.v = 0; m.pos = (m.pos + m.v) % 1000;
  if (t % 5 === 0) { ctx.setPoint(`${id}.speed`, m.v); ctx.setPoint(`${id}.load`, m.v > 0.02 ? m.load : 0); ctx.use(id, m.v > 0.02 ? (d.kind === 'escalator' ? 2.2 + m.load * 0.07 : 5 + m.load * 0.13) * (m.v / full) : 0); }
  ctx.alarm(id, 'LI_STOP', !m.on && m.why !== 'person', m.ev);
}
export const lifts: Module<LiftsState> = {
  id: 'lifts',
  init: () => ({ l: Object.fromEntries(LIFT_DEFS.map((d, i) => [d.id, { y: LEVELS[i % 2 ? 'L1' : 'L0'], v: 0, door: 0, st: 'idle', hold: 0, in: [], trips: 0 }])), q: Object.fromEntries(LIFT_GROUPS.map((g) => [g, []])), wait: Object.fromEntries(LIFT_GROUPS.map((g) => [g, 20])), m: Object.fromEntries(MOVERS.map((d) => [d.id, { v: 0.5, dir: d.dir, on: true, load: 10, pos: 0, ppl: 10 }])), out: '', c: { served: 0, stairs: 0 } }),
  step(ctx, s) {
    riders(ctx, s); for (const d of LIFT_DEFS) lift(ctx, s, d);
    if (ctx.t % 10 === 0) { const arr = ctx.val('BLD-T.arrivals'), land = ctx.val('BLD-T.landside'), air = ctx.val('BLD-T.airside'); for (const d of MOVERS) s.m[d.id]!.ppl = d.kind === 'movingwalk' ? air / 28 : d.dir === 'up' ? land / 26 : arr / 14; }
    for (const d of MOVERS) mover(ctx, s, d.id);
    s.out = MOVERS.filter((d) => d.way && (s.m[d.id]!.v < 0.05 || s.m[d.id]!.dir !== d.dir)).map((d) => d.way).join('');
    if (ctx.t % 5 === 0) for (const d of LIFT_DEFS) { const l = s.l[d.id]!; ctx.setPoint(`${d.id}.height`, l.y); ctx.setPoint(`${d.id}.riders`, l.in.reduce((a, c) => a + c.n, 0)); ctx.setPoint(`${d.id}.trips`, l.trips); ctx.use(d.id, l.v > 0.1 ? 13 : l.v < -0.1 ? 3 : 0.6); ctx.alarm(d.id, 'LI_DOOR', !!ctx.fault(d.id, 'lift_door') && l.st === 'doors', ctx.faultEvent(d.id, 'lift_door')); ctx.alarm(d.id, 'LI_RECALL', l.st === 'recall', l.ev); }
    ctx.use('LMS-1', 1);
  },
  commands: {
    'lift.call': (ctx, s, c) => { const d = LIFT_DEFS.find((x) => x.id === c.target), a = String(c.args?.from ?? 'L0') as Level, b = String(c.args?.to ?? 'L1') as Level; if (!d) return { ok: false, reason: 'not_found' }; if (a === b || !d.floors.includes(a) || !d.floors.includes(b)) return { ok: false, reason: 'not_found' }; s.q[d.group]!.push({ a, b, n: 1, t: ctx.t }); return { ok: true }; },
    'lift.service': (_ctx, s, c) => { const l = s.l[c.target ?? '']; if (!l) return { ok: false, reason: 'not_found' }; l.out = !c.args?.on; return { ok: true }; },
    'lift.free': (ctx, s, c) => { const l = s.l[c.target ?? '']; if (!l || l.st !== 'stuck' || !l.in.length) return { ok: false, reason: 'not_now' }; l.tech = Math.min(l.tech ?? Infinity, ctx.t + 240); return { ok: true }; },
    'belt.run': (ctx, s, c) => {
      const id = c.target ?? '', m = s.m[id]; if (!m) return { ok: false, reason: 'not_found' }; const on = Boolean(c.args?.on); if (on === m.on) return { ok: false, reason: 'no_change' };
      if (on) { if (!ctx.powered(id)) return { ok: false, reason: 'no_power' }; if (ctx.fault(id, 'chain_fault') || fireIn(ctx, MOVER.get(id)!.fire)) return { ok: false, reason: 'fault_active' }; m.on = true; m.why = undefined; m.at = undefined; } else { m.on = false; m.why = 'person'; }
      m.ev = ctx.emit(on ? 'li_belt_run' : 'li_belt_stop', id, on ? undefined : { why: 'person' }); return { ok: true };
    },
    'belt.turn': (_ctx, s, c) => { const m = s.m[c.target ?? '']; if (!m) return { ok: false, reason: 'not_found' }; if (m.v > 0) return { ok: false, reason: 'must_stop' }; m.dir = { up: 'down', down: 'up', north: 'south', south: 'north' }[m.dir]!; return { ok: true }; },
  },
  view: (_c, s) => s,
};
