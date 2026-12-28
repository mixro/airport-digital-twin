import type { Ctx, Module } from '../context';
import type { CommandResult } from '../types';
import { AIR, GONE, OUT, PRE, type Flight } from '../flights';
import { atRest, getPath, poseAt, startMover, stepMover, type Mover } from '../motion';
import { FZONE } from '@/seed/fire';
import { RESPONSE, UNITS } from '@/seed/rescue';
import { STAND } from '@/seed/site';
import type { FireState } from './fire';
import type { FuelState } from './fuel';
import { toThreshold, type TrafficState } from './traffic';

export type IncidentKind = 'drill' | 'spill' | 'building' | 'standby' | 'aircraft';
export interface Incident {
  id: string; kind: IncidentKind;
  place: string; // stand, fire zone, FUEL or a runway point “R:x”
  t0: number; ev: number; n: number; // foam tenders to send
  t1?: number; // first tender in place
  t2?: number; // under control
  late?: boolean;
  f?: string; heat?: number; // MW of an aircraft fire
  moved?: boolean; sent?: boolean;
}
export interface Unit { at: string; m?: Mover; inc?: string; go?: number; water: number; foam: number; wait?: number; q?: number }
export interface RescueState { u: Record<string, Unit>; inc: Record<string, Incident>; n: number; cat: number; ev: number; rwy?: string | undefined; last?: { s: number; place: string }; log: { t: number; kind: IncidentKind; place: string; s: number }[] }

/** Where the vehicles stop for this place. */
const spot = (place: string) => { const z = FZONE.get(place); return z ? (z.pier ? `P${z.pier}` : 'HALL') : place; };
const onRunway = (place: string) => place.startsWith('R:');
const CATEGORY = [0, 5, 7, 9];
const lost = (ctx: Ctx, id: string) => !!ctx.fault(id, 'rff_out');
/** Tenders that can work at once: healthy, full, with a crew and not busy with a real call. */
function ready(ctx: Ctx, s: RescueState): number {
  let n = 0; for (const d of UNITS) if (d.kind === 'tender') { const u = s.u[d.id]!, i = u.inc ? s.inc[u.inc] : undefined; if (!lost(ctx, d.id) && u.water > d.water * 0.9 && (!i || i.kind === 'standby' || i.kind === 'drill')) n++; }
  return Math.max(0, n - (ctx.fault('CREW-1', 'crew_short') ? 1 : 0));
}
function open(ctx: Ctx, s: RescueState, kind: IncidentKind, place: string, n: number, cause?: number, x: Partial<Incident> = {}): Incident {
  const id = `I${++s.n}`, i: Incident = (s.inc[id] = { id, kind, place, n, t0: ctx.t, ev: 0, ...x });
  i.ev = ctx.emit(kind === 'drill' ? 're_drill' : 're_call', 'CREW-1', { kind, place: name(place) }, { ...(cause !== undefined ? { cause } : {}), kind: 'safety' }); return i;
}
const name = (p: string) => (onRunway(p) ? 'RWY-1' : STAND.has(p) ? `STAND-${p}` : p === 'FUEL' ? 'FUEL-1' : p === 'STBY' ? 'RWY-1' : p);

function send(ctx: Ctx, s: RescueState, i: Incident) {
  const free = (id: string) => !s.u[id]!.inc && !lost(ctx, id) && s.u[id]!.water > 1000, short = ctx.fault('CREW-1', 'crew_short') ? 1 : 0;
  const t = UNITS.filter((d) => d.kind === 'tender'), have = t.filter((d) => s.u[d.id]!.inc === i.id).length, list = t.filter((d) => free(d.id));
  for (const d of list.slice(0, Math.max(0, Math.min(i.n - have, list.length - short)))) { const u = s.u[d.id]!; u.inc = i.id; u.go = ctx.t + 26 + Math.round(ctx.range('rescue', 0, 12)); }
  const c = s.u['RIV-1']!; if (free('RIV-1') && ctx.t - i.t0 < 20) { c.inc = i.id; c.go = ctx.t + 22; }
}
/** May a vehicle go over the runway now? */
function gap(ctx: Ctx, tr: TrafficState, own: boolean): boolean {
  if (tr.rwy.landing || (tr.rwy.dep && tr.flights[tr.rwy.dep]?.st === 'takeoff')) return false;
  if (own) return true; // the runway is already closed for this call
  void ctx; return !Object.values(tr.flights).some((f) => f.st === 'final' && f.m && toThreshold(f) < 45);
}

function drive(ctx: Ctx, s: RescueState, id: string, u: Unit, tr: TrafficState, slowed: { x: number; z: number }[]) {
  const m = u.m!, P = getPath(m.p), hold = P.mark.hold, over = P.mark.over, to = m.p.split('|')[3]!; let stop = P.len;
  if (hold !== undefined && m.s <= hold + 1 && !u.wait) { if (gap(ctx, tr, !!s.rwy) && hold - m.s < 90) u.wait = ctx.t; else stop = hold; }
  if (u.wait && over !== undefined && m.s > over) u.wait = undefined;
  // Aircraft that taxi have priority.
  const a = poseAt(m, ctx.t, 0); u.q ??= 0; let near = false;
  for (const o of slowed) { const dx = o.x - a.x, dz = o.z - a.z, d = Math.hypot(dx, dz), ahead = dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw); if (d < 75 && ahead > 0 && d > 1) near = true; }
  if (near && u.q < 25) { u.q++; stop = Math.min(stop, m.s + (m.v * m.v) / 4 + 2); } else if (!near) u.q = 0;
  stepMover(m, ctx.t - 1, stop);
  if (atRest(m, P.len)) { u.at = to; u.m = undefined; u.wait = undefined; }
  void id;
}
const start = (ctx: Ctx, i: number, u: Unit, to: string) => { if (u.at !== to) u.m = startMover(ctx.t, `F|${i}|${u.at}|${to}|${i === 3 ? 1 : 0}`, 0, 0, u.m); };

function watch(ctx: Ctx, s: RescueState, tr: TrafficState) {
  const has = (k: IncidentKind, p: string) => Object.values(s.inc).some((i) => i.kind === k && i.place === p);
  for (const [stand, x] of Object.entries(ctx.mod<FuelState>('fuel').spill)) if (!has('spill', stand)) open(ctx, s, 'spill', stand, 1, x.ev);
  for (const [id, z] of Object.entries(ctx.mod<FireState>('fire').z)) if (z.fx.call?.ok && z.st === 'alarm' && !has('building', id)) open(ctx, s, 'building', id, 2, z.ev);
  if (ctx.fault('RWY-1', 'aircraft_fire') && !Object.values(s.inc).some((i) => i.kind === 'aircraft')) open(ctx, s, 'aircraft', 'R:350', 3, ctx.faultEvent('RWY-1', 'aircraft_fire'), { heat: 6 + 14 * ctx.fault('RWY-1', 'aircraft_fire') });
  for (const f of Object.values(tr.flights)) if (f.emergency && (f.st === 'inbound' || f.st === 'holding' || f.st === 'final') && f.eta < ctx.t + 600 && !Object.values(s.inc).some((i) => i.f === f.id)) open(ctx, s, 'standby', 'STBY', 3, f.ev, { f: f.id });
}

function work(ctx: Ctx, s: RescueState, i: Incident, tr: TrafficState) {
  const t = ctx.t, here = UNITS.filter((d) => { const u = s.u[d.id]!; return u.inc === i.id && !u.m && !u.go && u.at === spot(i.place); }), tenders = here.filter((d) => d.kind === 'tender');
  if (!i.t1 && tenders.length) {
    i.t1 = t; if (i.kind !== 'standby') { const sec = t - i.t0; s.last = { s: sec, place: i.place }; ctx.setPoint('CREW-1.response', sec); s.log.push({ t, kind: i.kind, place: name(i.place), s: sec }); if (s.log.length > 20) s.log.shift(); }
    ctx.emit('re_arrive', tenders[0]!.id, { s: t - i.t0, place: name(i.place) }, { cause: i.ev });
  }
  const limit = onRunway(i.place) ? RESPONSE.max : RESPONSE.max + 90; if (!i.t1 && !i.late && i.kind !== 'standby' && t - i.t0 > limit) i.late = true;
  if (!i.t1 && t - i.t0 > 30 && t % 10 === 0) send(ctx, s, i); // a vehicle that comes back can still help
  const spray = (l: number) => { let n = 0; for (const d of tenders) { const u = s.u[d.id]!, q = Math.min(l / 60, u.water); u.water -= q; u.foam = Math.max(0, u.foam - q * 0.06); n += q * 60; } return n; };
  const done = (dt: number) => { i.t2 ??= t; return t - i.t2 > dt; };
  let end = false;
  if (i.kind === 'drill') end = !!i.t1 && t - i.t1 > 90;
  else if (i.kind === 'spill') { const x = ctx.mod<FuelState>('fuel').spill[i.place]; if (x && i.t1 && t - i.t1 < 60) spray(900); end = !x && (!i.t1 || done(60)); }
  else if (i.kind === 'building') { const z = ctx.mod<FireState>('fire').z[i.place]!; if (i.t1 && t - i.t1 > 45 && z.crew === undefined) z.crew = t; if (z.crew !== undefined && z.q > 0) spray(700); if (z.q === 0 && i.t1) i.t2 ??= t; end = z.st !== 'alarm'; }
  else if (i.kind === 'aircraft') {
    // Foam puts out the fire only when it comes fast enough: fewer than two tenders hold it, but do not end it.
    i.heat = Math.max(0, (i.heat ?? 0) + (i.heat ? 0.045 : 0)); if (i.heat > 0 && tenders.length) i.heat = Math.max(0, i.heat - (spray(3600) / 3600) * 0.125); i.heat = Math.min(80, i.heat);
    if (i.t1 && i.heat === 0) { if (!i.t2) ctx.emit('re_control', 'CREW-1', { place: 'RWY-1' }, { cause: i.ev }); if (done(900)) { ctx.endFault('RWY-1', 'aircraft_fire'); end = true; } }
    else if (i.t2 === undefined && !ctx.fault('RWY-1', 'aircraft_fire')) end = true;
  } else {
    const f = i.f ? tr.flights[i.f] : undefined;
    if (!f || GONE.includes(f.st)) end = true;
    else if (!i.moved && !PRE.includes(f.st) && !AIR.includes(f.st)) { if (f.st === 'onstand') { i.moved = true; i.place = f.stand; for (const [k, d] of UNITS.entries()) { const u = s.u[d.id]!; if (u.inc === i.id && !u.m && k !== 0 && k !== 1) start(ctx, k, u, spot(i.place)); else if (u.inc === i.id && !u.m) u.inc = undefined; } } }
    else if (i.moved && (f.aibt ?? t) < t - 600) { f.emergency = false; end = true; }
  }
  if (end) { ctx.emit('re_end', 'CREW-1', { kind: i.kind, place: name(i.place), min: Math.max(1, Math.round((t - i.t0) / 60)) }, { cause: i.ev }); for (const d of UNITS) if (s.u[d.id]!.inc === i.id) { s.u[d.id]!.inc = undefined; s.u[d.id]!.go = undefined; } delete s.inc[i.id]; }
}

export const rescue: Module<RescueState> = {
  id: 'rescue',
  init: () => ({ u: Object.fromEntries(UNITS.map((d) => [d.id, { at: 'ST', water: d.water, foam: d.foam }])), inc: {}, n: 0, cat: 9, ev: 0, log: [] }),
  step(ctx, s) {
    const t = ctx.t, tr = ctx.mod<TrafficState>('traffic'); watch(ctx, s, tr);
    for (const i of Object.values(s.inc)) { if (!i.sent) { i.sent = true; send(ctx, s, i); } work(ctx, s, i, tr); }
    let taxi: { x: number; z: number }[] | undefined;
    UNITS.forEach((d, k) => {
      const u = s.u[d.id]!, i = u.inc ? s.inc[u.inc] : undefined;
      if (u.m) { taxi ??= Object.values(tr.flights).filter((f): f is Flight & { m: Mover } => !!f.m && f.m.v > 0.3 && (f.st === 'taxiin' || f.st === 'pushback' || (OUT.includes(f.st) && f.st !== 'takeoff'))).map((f) => poseAt(f.m, t, 0)); drive(ctx, s, d.id, u, tr, taxi); return; }
      if (i) { if (u.go && t >= u.go) { u.go = undefined; start(ctx, k, u, spot(i.place)); } return; }
      if (u.at !== 'ST') { start(ctx, k, u, 'ST'); return; }
      if (u.water < d.water) u.water = Math.min(d.water, u.water + 2500 / 60); if (u.foam < d.foam) u.foam = Math.min(d.foam, u.foam + 5);
    });
    // The runway closes for a call on the runway, and for the short time when a vehicle crosses it.
    const on = Object.values(s.inc).some((i) => onRunway(i.place)) || UNITS.some((d) => { const u = s.u[d.id]!; return (u.at.startsWith('R:') && !u.m) || (u.m && /^F\|\d\|R:/.test(u.m.p) && u.m.s < getPath(u.m.p).mark.over!); });
    s.rwy = Object.values(s.inc).some((i) => i.kind === 'aircraft') ? 'rwy_fire' : on || UNITS.some((d) => s.u[d.id]!.wait) ? 'rwy_rescue' : undefined;
    const c = CATEGORY[ready(ctx, s)]!;
    if (c !== s.cat) { const down = c < s.cat; s.cat = c; const busy = Object.values(s.inc).find((i) => i.kind !== 'drill' && i.kind !== 'standby'); s.ev = ctx.emit(down ? 're_cat_down' : 're_cat_up', 'CREW-1', { n: c }, (() => { const why = UNITS.map((d) => ctx.faultEvent(d.id, 'rff_out')).find((x) => x !== undefined) ?? ctx.faultEvent('CREW-1') ?? busy?.ev ?? (s.ev || undefined); return why === undefined ? {} : { cause: why }; })()); }
    if (t % 5 === 0) {
      ctx.setPoint('CREW-1.category', s.cat); for (const d of UNITS) { ctx.setPoint(`${d.id}.water`, s.u[d.id]!.water); ctx.alarm(d.id, 'RE_VEHICLE', lost(ctx, d.id), ctx.faultEvent(d.id)); }
      const real = Object.values(s.inc).filter((i) => i.kind !== 'drill'); ctx.alarm('CREW-1', 'RE_CATEGORY', s.cat < 9, s.ev); ctx.alarm('CREW-1', 'RE_CALL', real.length > 0, real[0]?.ev); const l = Object.values(s.inc).find((i) => i.late); ctx.alarm('CREW-1', 'RE_LATE', !!l, l?.ev);
    }
  },
  commands: {
    'rescue.drill': (ctx, s, c): CommandResult => { const p = String(c.args?.place ?? 'R:1500'); if (!/^R:-?\d{1,4}$/.test(p) && !STAND.has(p) && p !== 'FUEL') return { ok: false, reason: 'not_found' }; if (Object.values(s.inc).length) return { ok: false, reason: 'busy' }; open(ctx, s, 'drill', p, 3, ctx.cause); return { ok: true }; },
    'rescue.recall': (ctx, s): CommandResult => { const l = Object.values(s.inc).filter((i) => i.kind === 'drill'); if (!l.length) return { ok: false, reason: 'not_now' }; for (const i of l) { ctx.emit('re_end', 'CREW-1', { kind: i.kind, place: name(i.place), min: Math.max(1, Math.round((ctx.t - i.t0) / 60)) }, { cause: i.ev }); for (const d of UNITS) if (s.u[d.id]!.inc === i.id) { s.u[d.id]!.inc = undefined; s.u[d.id]!.go = undefined; } delete s.inc[i.id]; } return { ok: true }; },
  },
  view: (_c, s) => s,
};
