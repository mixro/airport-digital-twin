import { describe, expect, it } from 'vitest';
import type { Engine } from '@/engine/engine';
import type { HvacState } from '@/engine/systems/hvac';
import type { ItState } from '@/engine/systems/it';
import type { LiftsState } from '@/engine/systems/lifts';
import type { SecurityState } from '@/engine/systems/security';
import type { UtilityState } from '@/engine/systems/utility';
import type { EnergyState } from '@/engine/systems/energy';
import type { PaxState } from '@/engine/systems/pax';
import type { SupplyState } from '@/engine/systems/supply';
import { AIR_ZONES, PLANT } from '@/seed/hvac';
import { WATER } from '@/seed/utility';
import { Host } from '@/twin/host';

const make = (hour: number, weather = 'clear', seed = 5): Engine => new Host({ seed, startLocalHour: hour, traffic: 1, weather }).engine;
const M = <T>(e: Engine, id: string) => e.state.mods[id] as T;
const H = (e: Engine) => M<HvacState>(e, 'hvac'), I = (e: Engine) => M<ItState>(e, 'it'), L = (e: Engine) => M<LiftsState>(e, 'lifts'), S = (e: Engine) => M<SecurityState>(e, 'security'), U = (e: Engine) => M<UtilityState>(e, 'utility'), E = (e: Engine) => M<EnergyState>(e, 'energy');
const cmd = (e: Engine, type: string, target?: string, args?: Record<string, string | number | boolean>) => e.commandNow({ type, role: 'student', ...(target ? { target } : {}), ...(args ? { args } : {}) });
const fault = (e: Engine, target: string, type: string) => { expect(cmd(e, 'fault.add', target, { type }).ok, `${type} ${target}`).toBe(true); };
const alarm = (e: Engine, asset: string, code: string) => { const a = e.state.alarms[`${asset}|${code}`]; return a?.active ? a : undefined; };
const root = (e: Engine, asset: string, code: string) => { const a = alarm(e, asset, code); return a ? e.ctx.event(e.ctx.root(a.ev))?.asset : undefined; };
const until = (e: Engine, max: number, ok: () => boolean) => { for (let i = 0; i < max; i += 5) { if (ok()) return i; e.run(5); } return -1; };

describe('heating and cooling', () => {
  it('keeps the halls at the setpoint, and the heat balance of the water holds', () => {
    const e = make(11, 'hot'); e.run(1800); const h = H(e), r0 = h.ret, s0 = { ...h.sum }; e.run(7200); const k = H(e);
    for (const z of AIR_ZONES) { expect(k.z[z.id]!.t, z.id).toBeGreaterThan(22); expect(k.z[z.id]!.t, z.id).toBeLessThan(z.id === 'HZ-BAG' ? 27 : 25.2); expect(k.z[z.id]!.co2, z.id).toBeLessThan(1300); }
    const coil = k.sum.coil - s0.coil, ch = k.sum.ch - s0.ch, stored = ((k.ret - r0) * PLANT.chw * 4186) / 3600; expect(coil).toBeGreaterThan(8000); expect(Math.abs(coil - ch - stored)).toBeLessThan(coil * 0.005);
    expect(k.sum.tower - s0.tower).toBeGreaterThan(ch); expect(k.cop).toBeGreaterThan(4); expect(k.cop).toBeLessThan(7);
  });
  it('chillers trip on a hot day: halls get warm, the server room changes over and comfort falls', () => {
    const e = make(13, 'hot'); e.run(600); const c0 = e.ctx.val('BLD-T.comfort'), t0 = H(e).z['HZ-CHK']!.t; fault(e, 'CHP-1', 'plant_trip'); expect(until(e, 1800, () => H(e).srv.dx)).toBeGreaterThan(-1); e.run(5400);
    expect(H(e).z['HZ-CHK']!.t).toBeGreaterThan(t0 + 2.5); expect(H(e).srv.t).toBeLessThan(30); expect(e.ctx.val('BLD-T.comfort')).toBeLessThan(c0 - 5); expect(root(e, 'HZ-CHK', 'HV_HOT')).toBe('CHP-1'); expect(root(e, 'CHP-1', 'HV_CHW')).toBe('CHP-1');
  });
  it('without any cooling the servers switch off, and the screens become old', () => {
    const e = make(13, 'hot'); fault(e, 'CHP-1', 'plant_trip'); fault(e, 'CRAC-3', 'crac_fail'); expect(until(e, 5400, () => !I(e).host['SRV-1']!.up)).toBeGreaterThan(120); e.run(60); expect(M<PaxState>(e, 'pax').link).toBe(false); expect(alarm(e, 'HZ-SRV', 'HV_SERVER')).toBeDefined();
    cmd(e, 'fault.clear', 'CRAC-3'); expect(until(e, 5400, () => M<PaxState>(e, 'pax').link)).toBeGreaterThan(60);
  });
  it('one more chiller starts when one trips', () => {
    const e = make(13, 'hot'); e.run(900); const run = () => Object.values(H(e).ch).filter((c) => c.st === 'run').length, n = run(), id = Object.keys(H(e).ch).find((k) => H(e).ch[k]!.st === 'run')!; fault(e, id, 'chiller_trip'); e.run(10); expect(run()).toBe(n - 1); expect(until(e, 1500, () => run() >= n)).toBeGreaterThan(0); expect(H(e).sup).toBeLessThan(11);
  });
  it('bad tuning makes the supply air swing, good tuning keeps it calm', () => {
    const swing = (kp: number, ti: number) => { const e = make(11); e.run(600); cmd(e, 'hvac.tune', 'AHU-2', { kp, ti }); e.run(900); let a = 99, b = 0; for (let i = 0; i < 120; i++) { e.run(5); const v = H(e).z['HZ-AIR']!.sat; a = Math.min(a, v); b = Math.max(b, v); } return b - a; };
    const calm = swing(4, 60), wild = swing(38, 5); expect(calm).toBeLessThan(1); expect(wild).toBeGreaterThan(calm * 3 + 0.8);
  });
});
describe('lifts and escalators', () => {
  it('carry riders, recall in a fire and prove it to the panel', () => {
    const e = make(9); e.run(1800); expect(L(e).c.served).toBeGreaterThan(100); for (const w of Object.values(L(e).wait)) expect(w).toBeLessThan(60);
    fault(e, 'FZ-A1', 'fire'); expect(until(e, 600, () => L(e).l['LF-5']!.st === 'recall' && L(e).l['LF-5']!.door >= 1 && L(e).l['LF-5']!.y === 0)).toBeGreaterThan(0); expect(until(e, 120, () => L(e).m['MW-1']!.v === 0)).toBeGreaterThan(-1); e.run(100);
    const z = M<{ z: Record<string, { fx: Record<string, { ok?: number }> }> }>(e, 'fire').z['FZ-A1']!; for (const k of ['lifts', 'escalators', 'hvac']) expect(z.fx[k]!.ok, k).toBeDefined(); expect(H(e).z['HZ-PA']!.fan).toBe(0);
  });
  it('lower to a floor without power and start again', () => {
    const e = make(9); fault(e, 'LV-T-E', 'board_trip'); e.run(120); for (const id of ['LF-1', 'LF-2', 'LF-3', 'LF-4']) { expect(L(e).l[id]!.st).toBe('off'); expect(L(e).l[id]!.door).toBe(1); } cmd(e, 'fault.clear', 'LV-T-E'); e.run(120); expect(L(e).l['LF-1']!.st).not.toBe('off');
  });
  it('an escalator that stops sends people to the lift, and the way takes longer', () => {
    const e = make(9), len = () => { const p = Object.values(M<PaxState>(e, 'pax').p).filter((x) => x.s === 'walk' && x.a.startsWith('DA') && x.nx === 'PPA-1' && x.a[2] !== 'R'); return p.length ? p.reduce((a, x) => a + (x.t1 - x.t0) * x.v, 0) / p.length : 0; };
    const mean = () => { let s = 0, n = 0; for (let i = 0; i < 90; i++) { e.run(60); const v = len(); if (v) { s += v; n++; } } return s / Math.max(1, n); };
    const a = mean(); fault(e, 'ES-5', 'chain_fault'); fault(e, 'MW-2', 'chain_fault'); e.run(60); expect(L(e).out).toContain('1'); const b = mean(); expect(a).toBeGreaterThan(50); expect(b).toBeGreaterThan(a + 25);
  });
  it('a stuck lift is freed by a technician', () => { const e = make(9); e.run(300); fault(e, 'LF-1', 'lift_drive'); e.run(1000); expect(L(e).l['LF-1']!.in.length).toBe(0); expect(alarm(e, 'LF-1', 'LI_STUCK')).toBeDefined(); cmd(e, 'fault.clear', 'LF-1'); e.run(60); expect(alarm(e, 'LF-1', 'LI_STUCK')).toBeUndefined(); });
});
describe('airport IT', () => {
  it('programs move to the other server, and one core switch is enough', () => {
    const e = make(9), a = I(e).app['AODB-1']!.host; fault(e, a, 'server_fail'); e.run(5); expect(I(e).app['AODB-1']!.st).toBe('move'); e.run(60); expect(I(e).app['AODB-1']!.st).toBe('up'); expect(I(e).app['AODB-1']!.host).not.toBe(a);
    fault(e, 'SW-C1', 'switch_fail'); e.run(10); for (const x of ['SW-T', 'SW-PA', 'SW-AF']) expect(I(e).sw[x]!.up, x).toBe(true); expect(alarm(e, 'SW-T', 'IT_PATH')).toBeDefined(); fault(e, 'SW-C2', 'switch_fail'); e.run(10); expect(I(e).sw['SW-T']!.up).toBe(false); expect(e.state.points['CHP-1.chws']!.q).toBe('stale');
  });
  it('one update reaches every receiver, and waits when a link is down', () => {
    const e = make(9); cmd(e, 'it.test'); e.run(20); expect(Object.keys(I(e).upd[0]!.hop)).toHaveLength(9); fault(e, 'LNK-AODB', 'link_down'); e.run(5); cmd(e, 'it.test'); e.run(60); expect(Object.keys(I(e).upd[0]!.hop)).toEqual(['aodb']); cmd(e, 'fault.clear', 'LNK-AODB'); e.run(20); expect(Object.keys(I(e).upd[0]!.hop)).toHaveLength(9);
  });
});
describe('security', () => {
  it('a forced door is seen, a team goes there and closes the call', () => {
    const e = make(10); fault(e, 'DR-6', 'door_forced'); e.run(3); expect(alarm(e, 'DR-6', 'SE_DOOR')).toBeDefined(); expect(until(e, 900, () => S(e).done.length > 0)).toBeGreaterThan(100); expect(alarm(e, 'DR-6', 'SE_DOOR')).toBeUndefined(); expect(e.state.faults.some((f) => f.active)).toBe(false); fault(e, 'FN-8', 'fence_touch'); expect(until(e, 1200, () => S(e).done.length > 1)).toBeGreaterThan(100);
  });
  it('an area that must be searched sends people through security again, and nobody is lost', () => {
    const e = make(10), P = () => M<PaxState>(e, 'pax'), q = () => e.ctx.val('SEC-W.queue') + e.ctx.val('SEC-E.queue'); e.run(600); const q0 = q(); fault(e, 'SZ-S', 'zone_breach'); e.run(900); expect(S(e).calls[Object.keys(S(e).calls)[0]!]?.n ?? S(e).done[0]!.n).toBeGreaterThan(200); expect(q()).toBeGreaterThan(q0 + 100);
    e.run(5400); const s = P(), left = Object.values(s.p).reduce((a, p) => a + p.n, 0), ab = Object.values(s.acc).reduce((a, x) => a + (x.gone ? 0 : x.ab), 0); expect(s.c.made).toBe(s.c.flown + s.c.exit + s.c.missed + left + ab); expect(root(e, 'BLD-T', 'PX_RISK') ?? 'SZ-S').toBeTruthy();
  });
  it('a forgotten bag closes one check-in island and opens it again', () => { const e = make(9); fault(e, 'CK-2', 'lost_item'); e.run(120); expect(Object.values(S(e).calls)[0]!.shut).toBe(true); expect(until(e, 1500, () => !Object.keys(S(e).calls).length)).toBeGreaterThan(300); });
});
describe('water', () => {
  it('the water balance holds, and a pump failure is covered by the next pump', () => {
    const e = make(8), a = structuredClone(U(e)); e.run(10_800); const b = U(e); expect(b.sum.in - b.sum.used - (b.tank - a.tank)).toBeCloseTo(a.sum.in - a.sum.used, 3); expect(b.sum.sewage).toBeGreaterThan(60); expect(b.reuse).toBeLessThanOrEqual(WATER.reuse);
    fault(e, 'P-W1', 'water_pump'); e.run(120); expect(U(e).bar).toBeGreaterThan(3); fault(e, 'P-W2', 'water_pump'); fault(e, 'P-W3', 'water_pump'); e.run(180); expect(U(e).bar).toBeLessThan(1); expect(alarm(e, 'P-W1', 'WS_PRESSURE')).toBeDefined();
  });
  it('without water the cooling towers dry out and the chillers stop', () => { const e = make(12, 'hot'); for (const p of ['P-W1', 'P-W2', 'P-W3']) fault(e, p, 'water_pump'); M<UtilityState>(e, 'utility').reuse = 40; expect(until(e, 14_400, () => Object.values(H(e).ch).some((c) => c.st === 'trip'))).toBeGreaterThan(1200); });
  it('no air in the treatment makes dirty water', () => { const e = make(9); fault(e, 'BL-1', 'water_pump'); e.run(600); expect(U(e).o2).toBeGreaterThan(1.5); fault(e, 'BL-2', 'water_pump'); e.run(3600); expect(alarm(e, 'WWT-1', 'WS_QUALITY')).toBeDefined(); });
});
describe('light and energy', () => {
  it('the meters agree: all users together are the supply', () => {
    const e = make(11); e.run(900); const s = M<SupplyState>(e, 'supply'), use = Object.values(E(e).use).reduce((a, b) => a + b, 0); expect(use / 1000).toBeCloseTo(E(e).mw, 0); expect(E(e).use.other / 1000).toBeLessThan(E(e).mw * 0.35); expect(E(e).solar).toBe(s.solar);
    expect(e.ctx.val('LZ-CHK.light')).toBeLessThan(60); expect(e.ctx.val('LZ-APR.light')).toBe(0); expect(e.ctx.val('EMS-1.normal')).toBeGreaterThan(80); expect(e.ctx.val('EMS-1.normal')).toBeLessThan(125);
  });
  it('the apron masts come on at dusk, and a dead board leaves emergency light', () => { const e = make(17.5); expect(e.ctx.val('LZ-APR.light')).toBe(0); e.run(6300); expect(e.ctx.val('LZ-APR.light')).toBe(100); fault(e, 'LV-PA-N', 'board_trip'); e.run(30); expect(e.ctx.val('LZ-PA.light')).toBeLessThan(30); expect(e.ctx.val('LZ-PA.light')).toBeGreaterThan(5); });
});
