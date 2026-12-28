import { describe, expect, it } from 'vitest';
import type { Engine } from '@/engine/engine';
import type { HvacState } from '@/engine/systems/hvac';
import type { MaintState } from '@/engine/systems/maint';
import type { PaxState } from '@/engine/systems/pax';
import { addRec, blankRec, historyDay, records, type RecordState } from '@/engine/systems/records';
import type { TrafficState } from '@/engine/systems/traffic';
import { Host } from '@/twin/host';

const make = (hour: number, weather = 'clear', seed = 5): Engine => new Host({ seed, startLocalHour: hour, traffic: 1, weather }).engine;
const M = <T>(e: Engine, id: string) => e.state.mods[id] as T;
const W = (e: Engine) => M<MaintState>(e, 'maint');
const cmd = (e: Engine, type: string, target?: string, args?: Record<string, string | number | boolean>) => e.commandNow({ type, role: 'student', ...(target ? { target } : {}), ...(args ? { args } : {}) });
const fault = (e: Engine, target: string, type: string, severity = 1) => { expect(cmd(e, 'fault.add', target, { type, severity }).ok, `${type} ${target}`).toBe(true); };
const alarm = (e: Engine, asset: string, code: string) => e.state.alarms[`${asset}|${code}`]?.active ?? false;
const until = (e: Engine, max: number, ok: () => boolean) => { for (let i = 0; i < max; i += 5) { if (ok()) return i; e.run(5); } return -1; };

describe('maintenance', () => {
  it('a repair follows the safe order and uses a part', () => {
    const e = make(9), p0 = W(e).parts.motor!; fault(e, 'P-W1', 'water_pump'); e.run(5); expect(cmd(e, 'wo.new', 'P-W1').ok).toBe(true); expect(cmd(e, 'wo.new', 'P-W1').ok).toBe(false); const seen: string[] = [];
    for (let i = 0; i < 700 && e.state.faults.length; i++) { e.run(5); const st = W(e).wo[0]!.st; if (seen.at(-1) !== st) seen.push(st); }
    expect(seen).toEqual(['way', 'isolate', 'work', 'test', 'done']); expect(e.state.faults).toHaveLength(0); expect(W(e).parts.motor).toBe(p0 - 1); expect(e.ctx.val('WSH-1.openjobs')).toBe(0);
  });
  it('automatic orders repair a fault without a person, and wait for a missing part', () => {
    const e = make(9); W(e).parts.card = 0; cmd(e, 'wo.auto', undefined, { on: true }); fault(e, 'SW-C1', 'switch_fail'); e.run(120); expect(W(e).wo[0]!.st).toBe('part'); expect(alarm(e, 'PRT-1', 'MT_PART')).toBe(true); W(e).parts.card = 1; expect(until(e, 3600, () => !e.state.faults.length)).toBeGreaterThan(600);
  });
  it('planned work switches the machine off without an alarm and resets its hours', () => {
    const e = make(13, 'hot'); e.run(300); const id = Object.keys(M<HvacState>(e, 'hvac').ch).find((k) => M<HvacState>(e, 'hvac').ch[k]!.st === 'run')!, h = W(e).h[id]!; expect(h).toBeGreaterThan(100); expect(cmd(e, 'wo.new', id, { plan: true }).ok).toBe(true); expect(until(e, 1200, () => M<HvacState>(e, 'hvac').ch[id]!.st !== 'run')).toBeGreaterThan(100); expect(alarm(e, id, 'HV_CHILLER')).toBe(false);
    expect(until(e, 6000, () => W(e).wo[0]!.st === 'done')).toBeGreaterThan(1800); expect(W(e).h[id]).toBeLessThan(1); expect(e.state.faults).toHaveLength(0);
  });
  it('a fire is no job for a technician', () => { const e = make(9); fault(e, 'FZ-A1', 'fire'); e.run(2); expect(cmd(e, 'wo.new', 'FZ-A1')).toMatchObject({ ok: false, reason: 'no_tech' }); });
});
describe('records', () => {
  it('the hours add up to the counters of the systems', () => {
    const e = make(6), t0 = structuredClone(M<TrafficState>(e, 'traffic').counts), p0 = structuredClone(M<PaxState>(e, 'pax').c), r0 = (records.query!(e.ctx, M<RecordState>(e, 'records'), '') as ReturnType<typeof blankRec>[]).reduce(addRec, blankRec(0));
    e.run(3 * 3600); const r = (records.query!(e.ctx, M<RecordState>(e, 'records'), '') as ReturnType<typeof blankRec>[]).reduce(addRec, blankRec(0)), t = M<TrafficState>(e, 'traffic').counts, p = M<PaxState>(e, 'pax').c;
    expect(r.arr - r0.arr).toBe(t.landings - t0.landings); expect(r.dep - r0.dep).toBe(t.takeoffs - t0.takeoffs); expect(r.pax - r0.pax).toBe(p.flown + p.exit - p0.flown - p0.exit); expect(r.kwh).toBeGreaterThan(8000); expect(r.nN).toBeGreaterThan(3); expect(r.turnN / r.nN).toBeGreaterThan(40); expect(r.turnN / r.nN).toBeLessThan(90);
  });
  it('history is always the same for one seed', () => { expect(historyDay(4, -3, 0)).toEqual(historyDay(4, -3, 0)); expect(historyDay(4, -3, 0).pax).not.toBe(historyDay(5, -3, 0).pax); const r = historyDay(4, -3, 0); expect(r.late).toBeLessThan(r.dep); expect(r.west + r.east).toBe(2 * r.arr); });
});
