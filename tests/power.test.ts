import { describe, expect, it } from 'vitest';
import type { Engine } from '@/engine/engine';
import { path, type SupplyState } from '@/engine/systems/supply';
import type { NavState } from '@/engine/systems/navaids';
import type { AglState } from '@/engine/systems/agl';
import { BOARDS, GENS } from '@/seed/power';
import { fault, make, P, T } from './people';

const S = (e: Engine) => e.state.mods.supply as SupplyState, N = (e: Engine) => e.state.mods.navaids as NavState, on = (e: Engine, id: string) => e.state.supply[id]!.on;
const cmd = (e: Engine, type: string, target: string, args = {}) => { const r = e.commandNow({ type, role: 'student', target, args }); e.run(2); return r; };
const reaches = (e: Engine, ev: number | undefined, asset: string) => ev !== undefined && e.ctx.chain(ev).some((x) => x.kind === 'fault' && x.asset === asset);
const blackout = (e: Engine) => { fault(e, 'GF-1', 'grid_loss'); fault(e, 'GF-2', 'grid_loss'); };
const balance = (e: Engine) => { // what the sources give is what the boards take, plus small transformer losses
  const s = S(e), given = Math.max(0, s.kw['GF-1'] ?? 0) + Math.max(0, s.kw['GF-2'] ?? 0) + s.solar + GENS.reduce((a, g) => a + s.gen[g.id]!.kw, 0), taken = BOARDS.reduce((a, b) => a + (s.kw[b.id] ?? 0), 0);
  expect(given).toBeGreaterThan(taken * 0.999); expect(given).toBeLessThan(taken * 1.03 + 5);
};

describe('electrical network', () => {
  it('carries the lights within 15 seconds and the no-break loads without a gap', () => {
    const e = make({ startLocalHour: 12 }); e.run(1800); balance(e);
    const t0 = e.t; blackout(e); let ups = true, light = 0;
    for (let i = 0; i < 40; i++) { e.run(1); ups &&= on(e, 'UPS-T') && on(e, 'UPS-TW') && on(e, 'UPS-AF'); if (!light && i > 3 && on(e, 'LV-AF')) light = e.t - t0; }
    expect(ups).toBe(true); expect(light).toBeGreaterThan(5); expect(light).toBeLessThanOrEqual(15);
    e.run(120); balance(e);
    expect(on(e, 'LV-T-E')).toBe(true); expect(on(e, 'LV-EC-N')).toBe(false); expect(on(e, 'LV-PA-N')).toBe(false);
    expect(reaches(e, e.state.supply['LV-EC-N']!.ev, 'GF-2')).toBe(true);
    for (const g of ['GF-1', 'GF-2']) cmd(e, 'fault.clear', g); let gap = false; for (let i = 0; i < 400; i++) { e.run(1); gap ||= !on(e, 'LV-T-E'); }
    expect(gap).toBe(false); expect(BOARDS.every((b) => on(e, b.id))).toBe(true); expect(GENS.every((g) => S(e).gen[g.id]!.kw === 0)).toBe(true); balance(e);
  }, 30_000);
  it('carries the essential load with two of three generators', () => {
    const e = make({ startLocalHour: 14, weather: 'hot' }); e.run(600); fault(e, 'GEN-2', 'gen_start_fail'); blackout(e); e.run(200);
    expect(e.state.alarms['GEN-2|EL_GEN_FAIL']?.active).toBe(true); expect(BOARDS.filter((b) => b.cls !== 'normal').every((b) => on(e, b.id))).toBe(true);
    for (const g of ['GEN-1', 'GEN-3']) { expect(S(e).gen[g]!.kw).toBeGreaterThan(700); expect(S(e).gen[g]!.kw).toBeLessThan(2000); }
  }, 30_000);
  it('closes the coupler when one grid feeder is lost', () => {
    const e = make(); e.run(60); fault(e, 'GF-1', 'grid_loss'); e.run(8); expect(on(e, 'LV-T-E')).toBe(true); expect(S(e).sw['Q-BC']!.c).toBe(true); e.run(30); balance(e);
    cmd(e, 'fault.clear', 'GF-1'); e.run(130); expect(S(e).sw['Q-BC']!.c).toBe(false); expect(S(e).sw['Q-M1']!.c).toBe(true);
  });
  it('lets a student find and isolate a faulty ring cable', () => {
    const e = make(); e.run(60); fault(e, 'RC-3', 'cable_fault'); e.run(20);
    expect(S(e).sw['Q-R5']!.trip).toBe('fault'); expect(on(e, 'LV-FU')).toBe(false); expect(on(e, 'LV-AF')).toBe(false); expect(on(e, 'LV-T-E')).toBe(true); expect(on(e, 'UPS-AF')).toBe(true);
    expect(['S-5A', 'S-4B', 'S-4A', 'S-3B'].every((q) => S(e).sw[q]!.fpi)).toBe(true); expect(S(e).sw['S-3A']!.fpi).toBeFalsy(); // the last indicator stands before the fault
    expect(cmd(e, 'el.switch', 'Q-R5', { on: true }).reason).toBe('reset_prot'); cmd(e, 'el.reset', 'Q-R5'); cmd(e, 'el.switch', 'Q-R5', { on: true }); expect(S(e).sw['Q-R5']!.trip).toBe('fault'); // closed onto the fault
    expect(cmd(e, 'el.ground', 'RC-3', { on: true }).reason).toBe('open_first');
    for (const q of ['S-3A', 'S-3B']) expect(cmd(e, 'el.switch', q, { on: false }).ok).toBe(true);
    expect(cmd(e, 'el.ground', 'RC-3', { on: true }).ok).toBe(true); expect(cmd(e, 'el.switch', 'S-3A', { on: true }).reason).toBe('grounded');
    cmd(e, 'el.reset', 'Q-R5'); cmd(e, 'el.switch', 'Q-R5', { on: true }); cmd(e, 'el.switch', 'S-2A', { on: true }); e.run(5);
    expect(BOARDS.every((b) => on(e, b.id))).toBe(true); expect(path(S(e), 'LV-AF')).toContain('RC-2'); expect(path(S(e), 'LV-FU')).toContain('RC-4'); balance(e);
  });
  it('blocks unsafe switching', () => {
    const e = make(); e.run(60);
    expect(cmd(e, 'el.switch', 'Q-BC', { on: true }).reason).toBe('interlock'); expect(cmd(e, 'el.switch', 'S-2A', { on: true }).reason).toBe('interlock'); expect(cmd(e, 'el.ground', 'RC-1', { on: true }).reason).toBe('still_live');
    expect(cmd(e, 'gen.start', 'GEN-1').ok).toBe(true); e.run(20); expect(cmd(e, 'el.switch', 'Q-G1', { on: true }).ok).toBe(true); expect(cmd(e, 'el.switch', 'Q-GA', { on: true }).reason).toBe('not_synced');
  });
  it('helps itself when a terminal transformer fails', () => {
    const e = make(); e.run(60); fault(e, 'TX-T1', 'trafo_fault'); e.run(12); expect(S(e).sw['Q-T1']!.trip).toBe('fault'); expect(on(e, 'LV-T-E')).toBe(true); expect(S(e).sw['K-LC']!.c).toBe(true);
  });
  it('empties a UPS battery when its board stays dead', () => {
    const e = make(); e.run(60); fault(e, 'UPS-AF', 'battery_weak'); fault(e, 'LV-AF', 'board_trip'); e.run(60); expect(on(e, 'UPS-AF')).toBe(true); e.run(3600); expect(on(e, 'UPS-AF')).toBe(false); expect(e.state.alarms['UPS-AF|EL_BATTERY_LOW'] ?? e.state.events.some((x) => x.data?.code === 'EL_BATTERY_LOW')).toBeTruthy();
  });
});
describe('chain: lighting regulator fails in fog', () => {
  it('lowers the landing category, holds or diverts arrivals and names the regulator', () => {
    const e = make({ startLocalHour: 9, weather: 'fog' }); e.run(1500); expect(N(e).cat['09']).toBe(2); expect(T(e).rwy.use).toBe('09');
    const n0 = T(e).counts.landings; fault(e, 'CCR-CL-1', 'ccr_fail'); e.run(10); expect(N(e).cat['09']).toBe(1); expect(N(e).need['09'].filter((x) => !x.ok).map((x) => x.k)).toEqual(['centre']);
    e.run(5400); const held = Object.values(T(e).flights).filter((f) => f.st === 'holding' && f.why === 'equipment'), div = T(e).done.filter((f) => f.end === 'diverted').length;
    expect(T(e).counts.landings - n0).toBeLessThanOrEqual(1); expect(held.length + div).toBeGreaterThan(3); if (held[0]) expect(reaches(e, held[0].whyEv, 'CCR-CL-1')).toBe(true);
    cmd(e, 'fault.clear', 'CCR-CL-1'); e.run(2400); expect(T(e).counts.landings).toBeGreaterThan(n0 + 3);
  }, 60_000);
});
describe('chain: grid failure in fog', () => {
  it('keeps the no-break loads, stops belts, takes stand power away and grows the queues', () => {
    const run = (cut: boolean) => {
      const e = make({ startLocalHour: 10.5, weather: 'fog' }); e.run(1200); let belts = false, apu = 0, dark = false; const f0 = Object.fromEntries(Object.values(T(e).flights).map((f) => [f.id, f.apu]));
      if (cut) for (const g of ['GF-1', 'GF-2']) e.command({ type: 'fault.add', role: 'student', target: g, args: { type: 'grid_loss' } });
      for (let i = 0; i < 60; i++) { e.run(i < 30 ? 1 : 60); belts ||= !(e.state.mods.baggage as { z: Record<string, { on: boolean }> }).z['SRT-1']!.on; dark ||= (e.state.mods.agl as AglState).c['RE-1']!.amps === 0; }
      for (const f of Object.values(T(e).flights)) apu += f.apu - (f0[f.id] ?? 0);
      return { e, belts, apu, dark, wait: P(e).hist.wait };
    };
    const a = run(false), b = run(true);
    expect(b.belts).toBe(true); expect(a.belts).toBe(false); expect(b.dark).toBe(true); expect(b.apu).toBeGreaterThan(a.apu * 1.3); expect(on(b.e, 'UPS-T')).toBe(true); expect(N(b.e).cat['09']).toBe(2);
    expect(b.e.state.events.some((x) => x.type === 'cat_change' && x.data?.cat === 'none' && reaches(b.e, x.id, 'GF-2'))).toBe(true);
  }, 60_000);
});
describe('navigation', () => {
  it('changes to the standby transmitter and switches a wrong signal off', () => {
    const e = make(); e.run(60); fault(e, 'LOC-09', 'tx_fail'); e.run(4); expect(N(e).u['LOC-09']!.tx).toBe(2); expect(N(e).u['LOC-09']!.ok).toBe(true); expect(N(e).cat['09']).toBe(1);
    fault(e, 'GP-09', 'signal_drift'); e.run(12); expect(N(e).u['GP-09']!.tx).toBe(0); expect(N(e).cat['09']).toBe(0); cmd(e, 'fault.clear', '*'); e.run(10); expect(N(e).cat['09']).toBe(2);
  });
});
