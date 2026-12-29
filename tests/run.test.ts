import { describe, expect, it } from 'vitest';
import { REGISTRY } from '@/seed/registry';
import { debrief } from '@/learn/run';
import { SCENARIO } from '@/learn/plans';
import { GROUPS_SC, SCENARIOS } from '@/learn/scenarios';
import { has } from '@/i18n';
import { Host } from '@/twin/host';
import { play } from './scenarios';

const S = SCENARIO.get('disabled')!;
const to = (h: Host, min: number) => { while (h.engine.t < h.run!.t0 + min * 60 && !h.run!.over) h.one(); };
const student = (h: Host, type: string, target: string) => expect(h.command({ type, target, role: 'student' }).ok).toBe(true);

describe('simulation center', () => {
  it('has at least 40 scenarios, texts for all of them, and covers every system and every group', () => {
    expect(SCENARIOS.length).toBeGreaterThanOrEqual(40); expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length);
    for (const s of SCENARIOS) { for (const k of ['', '.about', '.1', '.2', '.3', '.tip']) expect(has(`sc.${s.id}${k}`), s.id + k).toBe(true); expect(s.stages[0] < s.stages[1] && s.stages[1] < s.stages[2] && s.stages[2] < s.min, s.id).toBe(true); for (const b of s.best) expect(b[0]).toBeGreaterThanOrEqual(0); }
    const used = new Set(SCENARIOS.flatMap((s) => s.systems)); expect([...new Set([...REGISTRY.assets.values()].map((a) => a.system))].filter((x) => !['core', 'maintenance', 'operations'].includes(x) && !used.has(x))).toEqual([]);
    expect(GROUPS_SC.filter((g) => !SCENARIOS.some((s) => s.group === g))).toEqual([]);
  });
  it('guided mode stops at each stage, and next stage goes there fast', () => {
    const h = play(S, 'student'); h.control({ op: 'mode', mode: 'guided' }); const seen: number[] = [];
    for (let k = 0; k < 4; k++) { h.control({ op: 'next' }); for (let i = 0; i < 20_000 && (h.speed > 0 || h.snapshot().run!.jump); i++) h.tick(50, 1000); seen.push(h.run!.stage); expect(h.speed).toBe(0); }
    expect(seen).toEqual([1, 2, 3, 3]); expect(h.run!.over).toBe(h.run!.t0 + S.min * 60);
  });
  it('replay gives the same result, and a different decision gives a different one', () => {
    const h = play(S, 'student'); to(h, 12); student(h, 'rwy.recover', 'RWY-1'); to(h, 999); const first = JSON.stringify(h.run!.samples), T = h.run!.t0 + 600; expect(h.run!.samples).toHaveLength(S.min);
    expect(h.control({ op: 'rewind', t: T, again: true })).toBe(true); expect(h.engine.t).toBe(T); expect(h.run!.over).toBeUndefined(); to(h, 999); expect(JSON.stringify(h.run!.samples)).toBe(first);
    h.control({ op: 'rewind', t: T, again: false }); to(h, 999); expect(h.run!.samples.at(-1)![0]).toBeGreaterThan(JSON.parse(first).at(-1)[0]);
    h.control({ op: 'rewind', t: T, again: true }); to(h, 11); student(h, 'rwy.recover', 'RWY-1'); expect(h.run!.replay).toBeUndefined(); // the student takes over
  });
  it('the debrief knows what the student did and how fast', () => {
    const h = play(S, 'student'); to(h, 13); student(h, 'alarm.ack', 'RWY-1|TR_DISABLED'); to(h, 15); student(h, 'rwy.recover', 'RWY-1'); h.command({ type: 'rwy.recover', target: 'RWY-1', role: 'student' }); to(h, 60); h.control({ op: 'finish' });
    const d = debrief(h.engine, h.run!), r = d.react[0]!; expect(d.mine.map((m) => [m.cmd, m.ok])).toEqual([['alarm.ack', true], ['rwy.recover', true], ['rwy.recover', false]]);
    expect(Math.round((r.act! - r.t) / 60)).toBe(5); expect(Math.round((r.ack! - r.t) / 60)).toBe(3); expect(r.alarm! - r.t).toBeLessThan(5); expect(Math.round((r.clear! - r.act!) / 60)).toBe(40); expect(d.advice[0]!.done).toBe(r.act); expect(h.speed).toBe(0);
  });
  it('extra faults come at their minute, and a saved run goes on after a reload', () => {
    const cfg = { seed: 3, startLocalHour: 9, traffic: 1, weather: 'clear' }, h = new Host(cfg); h.control({ op: 'run', cfg, spec: { id: 'debris', mode: 'auto', kind: 'student', extras: [{ type: 'motor_trip', target: 'CAR-1', min: 20, severity: 0.5 }] }, speed: 1 });
    to(h, 19); expect(h.engine.ctx.fault('CAR-1', 'motor_trip')).toBe(0); to(h, 21); expect(h.engine.ctx.fault('CAR-1', 'motor_trip')).toBe(0.5);
    const g = new Host(cfg); expect(g.restore(h.save('x'), 'x')).toBe(true); expect(g.run!.id).toBe('debris'); to(h, 40); to(g, 40); expect(g.run!.samples).toEqual(h.run!.samples);
  });
});
