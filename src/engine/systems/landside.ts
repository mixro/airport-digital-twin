import type { Ctx, Module } from '../context';
import { localHour } from '../time';
import { LAND, MODES, SHARE, type Mode } from '@/seed/landside';

export interface LandsideState {
  want: number; rate: number; jam: number; delay: number; speed: number; // vehicles since the last count, vehicles an hour, waiting vehicles, seconds, km/h
  kerb: number[]; kq: number; park: number; pq: number; taxi: { n: number; q: number; wait: number }; bus: { q: number; next: number; n: number; extra: boolean; wait: number };
  tow?: number; c: Record<Mode, number>; o: Record<Mode, number>; ev?: number;
}
const st = (ctx: Ctx) => ctx.state.mods.landside as LandsideState | undefined;
/** The same party always uses the same way. */
const mode = (i: number, dir: 'in' | 'out'): Mode => { let u = ((i * 7919) % 1000) / 1000; for (const m of MODES) { u -= SHARE[dir][m]; if (u < 0) return m; } return 'bus'; };
const cars = (n: number) => Math.ceil(n / 3);

/** A party leaves home. Returns the seconds that it loses on the road. */
export function leaveHome(ctx: Ctx, i: number, n: number): number { const s = st(ctx); if (!s) return 0; if (mode(i, 'in') !== 'bus') s.want += cars(n); return s.delay; }
/** A party reaches the terminal door. */
export function atKerb(ctx: Ctx, i: number, n: number) {
  const s = st(ctx); if (!s) return; const m = mode(i, 'in'); s.c[m] += n;
  if (m === 'park') s.pq += 1; else if (m !== 'bus') { s.kq += cars(n); if (m === 'taxi' && !ctx.fault('TAXI-1', 'taxi_short')) s.taxi.n = Math.min(LAND.rank, s.taxi.n + cars(n) * 0.5); }
}
/** A party leaves the terminal. */
export function leaveAirport(ctx: Ctx, i: number, n: number) {
  const s = st(ctx); if (!s) return; const m = mode(i, 'out'); s.o[m] += n;
  if (m === 'park') { s.park = Math.max(0, s.park - 1); s.want += 1; } else if (m === 'taxi') s.taxi.q += cars(n); else if (m === 'bus') s.bus.q += n; else { s.kq += cars(n); s.want += cars(n); }
}
export const landside: Module<LandsideState> = {
  id: 'landside',
  init: (ctx) => ({ want: 0, rate: 500, jam: 0, delay: 0, speed: 60, kerb: [], kq: 0, park: localHour(ctx.t) > 5 && localHour(ctx.t) < 21 ? 620 : 300, pq: 0, taxi: { n: LAND.rank, q: 0, wait: 0 }, bus: { q: 0, next: ctx.t + 300, n: 0, extra: false, wait: 4 }, c: { drop: 0, park: 0, taxi: 0, bus: 0 }, o: { drop: 0, park: 0, taxi: 0, bus: 0 } }),
  slow(ctx, s, dt) {
    const t = ctx.t, h = localHour(t), acc = ctx.fault('ROAD-1', 'road_accident'), ev = ctx.faultEvent('ROAD-1');
    // Road: a queue of vehicles that grows when more want to pass than the lanes can carry. Staff and trucks use it too.
    const other = h > 5 && h < 9 ? 620 : h > 15 && h < 19 ? 560 : h > 9 && h < 23 ? 380 : 140, now = (s.want * 3600) / dt + other; s.want = 0; s.rate += (now - s.rate) * 0.01;
    const cap = LAND.cap * (acc ? Math.max(0.14, 0.45 - 0.33 * acc) : 1); s.jam = Math.max(0, s.jam + ((s.rate - cap) * dt) / 3600); if (s.jam < 0.5 && s.rate < cap) s.jam = 0;
    const load = Math.min(1, s.rate / cap); s.delay = (s.jam / cap) * 3600 + 150 * load ** 4; s.speed = s.jam > 5 ? 9 : 62 - 30 * load ** 3;
    if (s.tow !== undefined && t >= s.tow) { delete s.tow; ctx.endFault('ROAD-1', 'road_accident'); ctx.emit('ls_clear', 'ROAD-1', undefined, ev === undefined ? {} : { cause: ev }); }
    if (!acc) delete s.tow;
    // Kerb
    s.kerb = s.kerb.filter((x) => x > t); while (s.kq >= 1 && s.kerb.length < LAND.bays) { s.kq -= 1; s.kerb.push(t + Math.round(ctx.range('land', 0.6, 1.4) * LAND.stop)); }
    // Car park: the barrier lets about 14 cars in each minute
    const barrier = ctx.powered('PBG-1') && !ctx.fault('PBG-1', 'barrier_fail'), pass = Math.min(s.pq, ((barrier ? 14 : 2) * dt) / 60, Math.max(0, LAND.park - s.park)); s.pq -= pass; s.park += pass;
    if (s.park > LAND.park * 0.8) s.park -= dt / 90; // people who parked for some days go home
    // Taxis and buses
    const come = (LAND.taxi * (ctx.fault('TAXI-1', 'taxi_short') ? 0.15 : 1) * (s.jam > 20 ? 0.5 : 1) * (s.taxi.q > 6 ? 1.6 : 1) * dt) / 3600; s.taxi.n = Math.min(LAND.rank, s.taxi.n + come); const go = Math.min(s.taxi.q, s.taxi.n, dt / 12); s.taxi.q -= go; s.taxi.n -= go; s.want += go; s.taxi.wait = s.taxi.q / Math.max(0.2, (come * 60) / dt);
    // With more buses, a part of the long taxi queue changes to the bus.
    if (s.bus.extra && s.taxi.wait > 15 && s.bus.q < LAND.busSeats * 1.5) { const x = Math.min(s.taxi.q, (dt * 3) / 60); s.taxi.q -= x; s.bus.q += x * 1.6; }
    const every = LAND.busEvery / (s.bus.extra ? 2 : 1); if (t >= s.bus.next) { s.bus.n++; s.bus.q = Math.max(0, s.bus.q - LAND.busSeats); s.bus.next = t + every + Math.min(900, s.delay * 0.5); } s.bus.wait = ((s.bus.next - t) / 60) + (Math.floor(s.bus.q / LAND.busSeats) * every) / 60;
    ctx.setPoint('ROAD-1.flowveh', Math.min(s.rate, cap)); ctx.setPoint('ROAD-1.speed', s.speed); ctx.setPoint('ROAD-1.roaddelay', s.delay / 60); ctx.setPoint('KERB-1.used', Math.min(100, (100 * (s.kerb.length + s.kq)) / LAND.bays)); ctx.setPoint('CARPARK-1.used', (100 * s.park) / LAND.park); ctx.setPoint('PBG-1.queue', Math.floor(s.pq));
    ctx.setPoint('TAXI-1.wait', s.taxi.wait); ctx.setPoint('TAXI-1.queue', Math.floor(s.taxi.q)); ctx.setPoint('BUS-1.wait', Math.max(0, s.bus.wait)); ctx.setPoint('BUS-1.queue', s.bus.q);
    ctx.alarm('ROAD-1', 'LS_ROAD', !!acc || s.delay > 600, ev); ctx.alarm('KERB-1', 'LS_KERB', s.kq > 25, ev); ctx.alarm('PBG-1', 'LS_PARK', !barrier || s.park >= LAND.park - 5, ctx.faultEvent('PBG-1') ?? ctx.supplyEvent('PBG-1')); ctx.alarm('TAXI-1', 'LS_TAXI', s.taxi.wait > 15, ctx.faultEvent('TAXI-1') ?? ev);
  },
  commands: {
    'road.clear': (ctx, s) => { if (!ctx.fault('ROAD-1', 'road_accident')) return { ok: false, reason: 'no_change' }; if (s.tow !== undefined) return { ok: false, reason: 'already' }; s.tow = ctx.t + 1500; return { ok: true }; },
    'bus.extra': (ctx, s, c) => { s.bus.extra = Boolean(c.args?.on); if (s.bus.extra) s.bus.next = Math.min(s.bus.next, ctx.t + 240); return { ok: true }; },
  },
  view: (_c, s) => s,
};
