import { describe, expect, it } from 'vitest';
import type { Engine } from '@/engine/engine';
import { fuelBalance, type FuelState } from '@/engine/systems/fuel';
import type { FireState } from '@/engine/systems/fire';
import type { RescueState } from '@/engine/systems/rescue';
import type { WaterState } from '@/engine/systems/water';
import type { StandsState } from '@/engine/systems/stands';
import { PARKED } from '@/engine/flights';
import { STAND } from '@/seed/site';
import { FX } from '@/seed/fire';
import { B, balances, fault, make, P, T } from './people';

const U = (e: Engine) => e.state.mods.fuel as FuelState, W = (e: Engine) => e.state.mods.water as WaterState, I = (e: Engine) => e.state.mods.fire as FireState, R = (e: Engine) => e.state.mods.rescue as RescueState;
const cmd = (e: Engine, type: string, target?: string, args = {}) => { const r = e.commandNow({ type, role: 'student', ...(target ? { target } : {}), args }); e.run(2); return r; };
const alarm = (e: Engine, a: string, c: string) => !!e.state.alarms[`${a}|${c}`]?.active;
const reaches = (e: Engine, ev: number | undefined, asset: string) => ev !== undefined && e.ctx.chain(ev).some((x) => x.kind === 'fault' && x.asset === asset);
/** Runs until something is true. Returns the seconds that it took, or -1. */
const until = (e: Engine, max: number, ok: () => boolean) => { for (let i = 0; i < max; i += 5) { if (ok()) return i; e.run(5); } return ok() ? max : -1; };
const settled = (e: Engine) => expect(Math.abs(fuelBalance(U(e)))).toBeLessThan(1);
const fuelling = (e: Engine) => Object.values(T(e).flights).filter((f) => PARKED.includes(f.st) && f.tasks?.find((x) => x.k === 'fuel')!.st === 1);

describe('fuel', () => {
  it('gives every aircraft its fuel and keeps the account closed', () => {
    const e = make({ startLocalHour: 8 }); e.run(3 * 3600); settled(e);
    const s = U(e); expect(s.c.given).toBeGreaterThan(80_000); expect(s.c.received).toBeGreaterThan(50_000); expect(s.bar).toBeGreaterThan(7);
    for (const f of Object.values(T(e).flights)) if (f.aobt && f.aobt > e.t - 1800) expect(f.tasks!.find((x) => x.k === 'fuel')!.st).toBe(2);
  }, 60_000);
  it('sends fuel trucks after an emergency stop, and flights leave late', () => {
    const e = make({ startLocalHour: 8 }); e.run(1800); const n = fuelling(e).filter((f) => STAND.get(f.stand)!.contact); expect(n.length).toBeGreaterThan(0);
    expect(cmd(e, 'fuel.estop', 'PIT-A1').ok).toBe(true); e.run(20); expect(U(e).bar).toBeLessThan(6); expect(Object.values(U(e).pump).some((p) => p.on)).toBe(false);
    e.run(70); expect(alarm(e, 'FUEL-1', 'FU_PRESS')).toBe(true); expect(until(e, 1500, () => Object.values(T(e).flights).some((f) => f.truck))).toBeGreaterThan(-1);
    const took = until(e, 1200, () => Object.values((e.state.mods.stands as StandsState).v).some((v) => v.k === 'refueller' && v.at.endsWith(':fuel') && STAND.get(v.at.split(':')[0]!)!.contact)); expect(took).toBeGreaterThan(0);
    e.commandNow({ type: 'fleet.out', role: 'student', args: { kind: 'refueller', n: 6 } }); // with one truck left the flights must wait
    let late = false; for (let i = 0; i < 150 && !late; i++) { e.run(60); late = Object.values(T(e).flights).some((f) => (f.reasons.fuel ?? 0) > 0); } expect(late).toBe(true); settled(e);
    expect(cmd(e, 'fuel.reset').ok).toBe(true); e.run(120); expect(U(e).bar).toBeGreaterThan(7); e.run(1800); settled(e); balances(e);
  }, 60_000);
  it('finds a leak in the ring with a tightness test and cuts it out', () => {
    const e = make({ startLocalHour: 10 }); e.run(300); fault(e, 'HS-3', 'hydrant_leak', { severity: 0.6 }); expect(until(e, 1200, () => alarm(e, 'FUEL-1', 'FU_LEAK'))).toBeGreaterThan(0);
    cmd(e, 'fuel.test'); e.run(130); const d = U(e).res!.drop; expect(d['HS-3']!).toBeGreaterThan(0.5); for (const q of ['HS-1', 'HS-2', 'HS-4']) expect(d[q]!).toBeLessThan(0.5);
    cmd(e, 'fuel.valve', 'V-3', { on: false }); cmd(e, 'fuel.valve', 'V-4', { on: false }); e.run(120); const l = U(e).c.leaked; e.run(600);
    expect(U(e).c.leaked - l).toBeLessThan(1); expect(U(e).sec['HS-2']!.bar).toBeGreaterThan(6); expect(U(e).sec['HS-4']!.bar).toBeGreaterThan(6); expect(U(e).sec['HS-3']!.bar).toBeLessThan(3); settled(e);
  }, 60_000);
  it('takes a tank with water out of service', () => {
    const e = make({ startLocalHour: 10 }); e.run(60); fault(e, 'TK-1', 'tank_water'); e.run(20); expect(U(e).tk['TK-1']!.st).toBe('blocked'); expect(U(e).tk['TK-2']!.st).toBe('service');
    expect(cmd(e, 'fuel.drain', 'TK-1').ok).toBe(true); e.run(10); expect(U(e).tk['TK-1']!.st).toBe('ready'); settled(e);
  }, 30_000);
  it('handles a spill from the first litre to the end', () => {
    const e = make({ startLocalHour: 9 }); e.run(900); fault(e, 'PIT-A2', 'fuel_spill', { severity: 0.6 }); e.run(80);
    expect(U(e).esd).toBeDefined(); expect(U(e).spill['A2']!.stop ?? e.t).toBeLessThan(e.t + 1); e.run(20); expect(U(e).spill['A2']!.stop).toBeDefined();
    const i = Object.values(R(e).inc)[0]!; expect(i.kind).toBe('spill'); e.run(15); expect(R(e).cat).toBe(7);
    expect(until(e, 400, () => i.t1 !== undefined)).toBeGreaterThan(-1); expect(i.t1! - i.t0).toBeLessThan(270);
    expect(until(e, 2400, () => !U(e).spill['A2'])).toBeGreaterThan(0); expect(until(e, 1200, () => R(e).cat === 9 && Object.values(R(e).u).every((u) => u.at === 'ST'))).toBeGreaterThan(0);
    expect(W(e).sep).toBeGreaterThan(1); expect(W(e).offsite).toBeLessThan(1); settled(e); expect(cmd(e, 'fuel.reset').ok).toBe(true); expect(cmd(e, 'fuel.pit', 'PIT-A2', { on: true }).ok).toBe(true);
  }, 60_000);
});

describe('drainage', () => {
  it('floods a taxiway in a storm when a pump is out, and aircraft use another way', () => {
    const run = (bad: boolean) => { const e = make({ startLocalHour: 9 }); if (bad) fault(e, 'P-D2', 'drain_pump'); e.commandNow({ type: 'weather.set', role: 'student', args: { preset: 'storm', now: true } }); e.run(3600); return e; };
    const ok = run(false), bad = run(true); expect(W(ok).flooded).toEqual([]); expect(W(bad).flooded).toEqual(['B-960~B-700']); expect(reaches(bad, W(bad).ev, 'P-D2')).toBe(true); expect(alarm(bad, 'TWY-B-960~B-700', 'WA_FLOOD')).toBe(true);
    bad.commandNow({ type: 'weather.set', role: 'student', args: { preset: 'clear' } }); expect(until(bad, 3600, () => W(bad).flooded.length === 0)).toBeGreaterThan(0);
  }, 90_000);
  it('keeps fuel on the site only while the outlet gate works', () => {
    const run = (stuck: boolean) => { const e = make({ startLocalHour: 9, weather: 'rain' }); if (stuck) fault(e, 'GV-1', 'gate_stuck'); e.run(300); fault(e, 'PIT-B1', 'fuel_spill'); e.run(5400); return W(e); };
    expect(run(false).offsite).toBeLessThan(1); expect(run(true).offsite).toBeGreaterThan(1);
  }, 90_000);
});

describe('fire in the terminal', () => {
  it('empties a pier, stops the fire and opens again', () => {
    const e = make({ startLocalHour: 9 }); e.run(1800); const inPier = () => Object.values(P(e).p).filter((p) => p.s === 'gate' && p.gs?.startsWith('A')).length; expect(inPier()).toBeGreaterThan(20);
    fault(e, 'FZ-A1', 'fire', { severity: 0.7 }); expect(until(e, 400, () => I(e).z['FZ-A1']!.st === 'alarm')).toBeGreaterThan(0);
    e.run(60); for (const x of FX) expect(I(e).z['FZ-A1']!.fx[x.k]!.ok, x.k).toBeDefined(); expect(T(e).standsClosed).toContain('A1'); e.run(120); expect(inPier()).toBe(0);
    expect(Object.values(T(e).flights).some((f) => ['final', 'inbound'].includes(f.st) && /^A[1-7]$/.test(f.stand) && f.eta < e.t + 1800)).toBe(false);
    expect(until(e, 600, () => I(e).z['FZ-A1']!.q === 0)).toBeGreaterThan(0); expect(until(e, 1500, () => I(e).z['FZ-A1']!.st === 'safe')).toBeGreaterThan(-1);
    expect(cmd(e, 'fire.reset', 'FZ-A1').ok).toBe(true); expect(T(e).standsClosed).not.toContain('A1'); e.run(1800); balances(e); expect(inPier()).toBeGreaterThan(5);
  }, 90_000);
  it('empties the departures hall and lets people come back', () => {
    const e = make({ startLocalHour: 7 }); e.run(1200); cmd(e, 'fire.alarm', 'FZ-T1'); e.run(240); expect(P(e).g['SEC-W'].q.length + P(e).g['CK-1'].q.length + P(e).g['PPD-1'].q.length).toBe(0); balances(e);
    e.run(900); expect(I(e).z['FZ-T1']!.st === 'safe' || I(e).z['FZ-T1']!.st === 'normal').toBe(true); cmd(e, 'fire.reset', 'FZ-T1'); e.run(600); expect(P(e).g['SEC-W'].srv.length).toBeGreaterThan(5); e.run(1800); balances(e);
  }, 90_000);
  it('waits for a second detector when one detector is dirty', () => {
    const e = make({ startLocalHour: 11 }); e.run(30); fault(e, 'FZ-B1', 'detector_dirty'); e.run(20); expect(I(e).z['FZ-B1']!.st).toBe('check'); expect(T(e).standsClosed).toEqual([]); e.run(170); expect(I(e).z['FZ-B1']!.st).toBe('normal'); expect(Object.values(R(e).inc)).toEqual([]);
  }, 30_000);
  it('reports a machine that does not answer', () => {
    const e = make({ startLocalHour: 11 }); fault(e, 'SF-B', 'smokefan_fail'); fault(e, 'FP-1', 'firepump_fail'); e.run(30); cmd(e, 'fire.alarm', 'FZ-B1'); e.run(100); expect(alarm(e, 'SF-B', 'FI_PROOF')).toBe(true); expect(I(e).z['FZ-B1']!.fx.fan!.ok).toBeUndefined(); expect(I(e).pump).toBe('FP-2');
    cmd(e, 'fault.clear', 'SF-B'); e.run(40); expect(alarm(e, 'SF-B', 'FI_PROOF')).toBe(false); expect(I(e).z['FZ-B1']!.fx.fan!.ok).toBeDefined();
  }, 30_000);
  it('stops the baggage belts for a fire in the basement', () => {
    const e = make({ startLocalHour: 8 }); e.run(300); cmd(e, 'fire.alarm', 'FZ-BH'); e.run(10); expect(Object.values(B(e).z).some((z) => z.on)).toBe(false); e.run(1500); cmd(e, 'fire.reset', 'FZ-BH'); e.run(60); expect(Object.values(B(e).z).some((z) => z.on)).toBe(true); e.run(600); balances(e);
  }, 60_000);
});

describe('rescue vehicles', () => {
  it('reach both runway ends in time', () => {
    for (const place of ['R:-1700', 'R:1700']) {
      const e = make({ startLocalHour: 12 }); e.run(60); expect(cmd(e, 'rescue.drill', undefined, { place }).ok).toBe(true); const i = Object.values(R(e).inc)[0]!; expect(until(e, 400, () => i.t1 !== undefined)).toBeGreaterThan(0); expect(i.t1! - i.t0).toBeLessThan(180);
      expect(until(e, 900, () => Object.values(R(e).u).every((u) => u.at === 'ST' && !u.m) && !R(e).rwy)).toBeGreaterThan(0); e.run(30); expect(T(e).rwy.closedBy).toBeUndefined();
    }
  }, 60_000);
  it('hold the wide-body flights when a tender is out', () => {
    const e = make({ startLocalHour: 6, traffic: 1.2 }); fault(e, 'RFF-2', 'rff_out'); e.run(10); expect(R(e).cat).toBe(7); expect(alarm(e, 'CREW-1', 'RE_CATEGORY')).toBe(true); let wide = false, c = false;
    for (let i = 0; i < 90; i++) { e.run(60); for (const f of Object.values(T(e).flights)) if (f.why === 'rescue') { wide ||= reaches(e, f.whyEv, 'RFF-2'); } for (const f of Object.values(T(e).flights)) if (f.ata && f.ata > e.t - 60 && f.ata < e.t) c ||= true; }
    expect(wide).toBe(true); expect(c).toBe(true);
  }, 90_000);
  it('fight an aircraft fire on the runway from the call to the open runway', () => {
    const e = make({ startLocalHour: 10 }); e.run(600); fault(e, 'RWY-1', 'aircraft_fire', { severity: 0.8 }); e.run(10); expect(T(e).rwy.closedBy).toBe('rwy_fire'); const i = Object.values(R(e).inc)[0]!;
    expect(until(e, 400, () => i.t2 !== undefined)).toBeGreaterThan(0); expect(i.t1! - i.t0).toBeLessThan(150); expect(T(e).rwy.closedBy).toBe('rwy_fire'); expect(until(e, 2400, () => !T(e).rwy.closedBy)).toBeGreaterThan(0);
    expect(until(e, 1200, () => R(e).cat === 9)).toBeGreaterThan(-1); e.run(1800); balances(e); settled(e);
  }, 90_000);
  it('wait at the runway for a flight with an emergency', () => {
    const e = make({ startLocalHour: 10 }); e.run(600); expect(cmd(e, 'flight.emergency').ok).toBe(true); e.run(10); const i = Object.values(R(e).inc)[0]!; expect(i.kind).toBe('standby'); expect(until(e, 300, () => i.t1 !== undefined)).toBeGreaterThan(0); expect(R(e).cat).toBe(9);
    expect(until(e, 3600, () => !Object.keys(R(e).inc).length)).toBeGreaterThan(0); expect(until(e, 900, () => Object.values(R(e).u).every((u) => u.at === 'ST'))).toBeGreaterThan(-1);
  }, 60_000);
});
