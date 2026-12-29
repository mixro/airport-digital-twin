import { describe, expect, it } from 'vitest';
import type { Engine } from '@/engine/engine';
import type { CargoState } from '@/engine/systems/cargo';
import type { LandsideState } from '@/engine/systems/landside';
import type { PaxState } from '@/engine/systems/pax';
import type { TrafficState } from '@/engine/systems/traffic';
import { Host } from '@/twin/host';

const make = (hour: number, weather = 'clear', seed = 5): Engine => new Host({ seed, startLocalHour: hour, traffic: 1, weather }).engine;
const M = <T>(e: Engine, id: string) => e.state.mods[id] as T;
const C = (e: Engine) => M<CargoState>(e, 'cargo'), G = (e: Engine) => M<LandsideState>(e, 'landside');
const cmd = (e: Engine, type: string, target?: string, args?: Record<string, string | number | boolean>) => e.commandNow({ type, role: 'student', ...(target ? { target } : {}), ...(args ? { args } : {}) });
const fault = (e: Engine, target: string, type: string, severity = 1) => { expect(cmd(e, 'fault.add', target, { type, severity }).ok, `${type} ${target}`).toBe(true); };
const alarm = (e: Engine, asset: string, code: string) => e.state.alarms[`${asset}|${code}`]?.active ?? false;
const until = (e: Engine, max: number, ok: () => boolean) => { for (let i = 0; i < max; i += 5) { if (ok()) return i; e.run(5); } return -1; };
const units = (s: CargoState, out: boolean) => Object.values(s.l).filter((l) => l.out === out).reduce((a, l) => a + l.n, 0);

describe('cargo', () => {
  it('every unit is on the road, in the building or aboard', () => {
    const e = make(6); for (let h = 0; h < 5; h++) { e.run(3600); const s = C(e); expect(units(s, true)).toBe(s.c.in - s.c.flown); expect(units(s, false)).toBe(s.c.landed - s.c.out); }
    expect(C(e).c.flown).toBeGreaterThan(20); expect(C(e).c.out).toBeGreaterThan(10); expect(C(e).c.left).toBeLessThanOrEqual(8); expect(e.ctx.val('CST-1.temp')).toBeGreaterThan(3); expect(e.ctx.val('CST-1.temp')).toBeLessThan(6);
  });
  it('without scanners the units miss the freighter, and wait for the next one', () => {
    const e = make(8), fr = () => Object.values(M<TrafficState>(e, 'traffic').flights).filter((f) => f.cargo && f.std > e.t + 3 * 3600).sort((a, b) => a.std - b.std)[0]!; const f = fr(); fault(e, 'CGX-1', 'cargo_scan'); fault(e, 'CGX-2', 'cargo_scan'); expect(alarm(e, 'CGX-1', 'CG_SCAN')).toBe(false); e.run(5); expect(alarm(e, 'CGX-1', 'CG_SCAN')).toBe(true);
    expect(until(e, f.std - e.t + 3600, () => C(e).c.left > 0)).toBeGreaterThan(-1); const s = C(e); expect(units(s, true)).toBe(s.c.in - s.c.flown); expect(e.ctx.val('CGX-1.cgqueue')).toBeGreaterThan(4);
  });
  it('a cold store without cooling gets warm. Cooling boxes save the goods', () => {
    const run = (box: boolean) => { const e = make(9, 'hot'); fault(e, 'CST-1', 'cold_fail'); if (box) expect(cmd(e, 'cargo.cool').ok).toBe(true); expect(until(e, 9000, () => alarm(e, 'CST-1', 'CG_COLD'))).toBeGreaterThan(600); e.run(7200); return C(e).c.spoiled; };
    expect(run(false)).toBeGreaterThan(0); expect(run(true)).toBe(0);
  });
});
describe('landside', () => {
  it('an accident on the road makes people late, and some miss their flight', () => {
    const run = (sev: number, tow: boolean) => { const e = make(5); e.run(600); const m0 = M<PaxState>(e, 'pax').c.missed; if (sev) fault(e, 'ROAD-1', 'road_accident', sev); if (tow) { e.run(60); expect(cmd(e, 'road.clear').ok).toBe(true); } e.run(3 * 3600); return { miss: M<PaxState>(e, 'pax').c.missed - m0, delay: e.ctx.val('ROAD-1.roaddelay'), on: e.state.faults.some((f) => f.active) }; };
    const a = run(0, false), b = run(1, false), c = run(1, true); expect(a.delay).toBeLessThan(8); expect(b.delay).toBeGreaterThan(20); expect(b.miss).toBeGreaterThan(a.miss + 20); expect(c.miss).toBeLessThan(b.miss); expect(c.on).toBe(false);
  });
  it('people who leave use taxis, buses and cars. Extra buses shorten the wait', () => {
    const e = make(9); e.run(3600); const s = G(e), o = s.o; expect(o.taxi + o.bus + o.drop + o.park).toBeGreaterThan(400); expect(s.park).toBeGreaterThan(100); expect(s.park).toBeLessThanOrEqual(1000); fault(e, 'TAXI-1', 'taxi_short'); e.run(5400); expect(e.ctx.val('TAXI-1.wait')).toBeGreaterThan(5); expect(cmd(e, 'bus.extra', undefined, { on: true }).ok).toBe(true); e.run(300); expect(G(e).bus.next - e.t).toBeLessThan(360);
  });
});
