import { describe, expect, it } from 'vitest';
import { createEngine, Host } from '@/twin/host';
import { REGISTRY } from '@/seed/registry';
import { has } from '@/i18n';
import { hms, utcHms } from '@/engine/time';
import type { StartConfig } from '@/engine/types';

const cfg: StartConfig = { seed: 7, startLocalHour: 6, traffic: 1, weather: 'clear' };

function scripted(chunk: number) {
  const e = createEngine(cfg);
  const plan: [number, () => void][] = [
    [600, () => e.command({ type: 'fault.add', role: 'student', target: 'LV-BH', args: { type: 'board_trip', delay: 30 } })],
    [900, () => e.command({ type: 'weather.set', role: 'duty', args: { preset: 'fog' } })],
    [1500, () => e.command({ type: 'fault.clear', role: 'engineer', target: 'LV-BH' })],
  ];
  let n = 0;
  while (n < 3600) {
    const next = plan.find(([at]) => at > n)?.[0] ?? 3600;
    for (const [at, f] of plan) if (at === n) f();
    const k = Math.min(chunk, next - n, 3600 - n);
    e.run(k); n += k;
  }
  return e;
}

describe('engine foundation', () => {
  it('gives the same log for the same seed and commands, at every playback speed', () => {
    const a = scripted(1), b = scripted(97);
    expect(a.state.events).toEqual(b.state.events);
    expect(a.state).toEqual(b.state);
    expect(a.state.events.length).toBeGreaterThan(5);
  });
  it('gives a different day for another seed', () => {
    const a = createEngine(cfg), b = createEngine({ ...cfg, seed: 8 });
    a.run(600); b.run(600);
    expect(a.ctx.val('WX-1.wind')).not.toBe(b.ctx.val('WX-1.wind'));
  });
  it('rewinds to an earlier second and repeats the same result', () => {
    const e = scripted(50);
    const end = JSON.stringify(e.state), t = e.t;
    expect(e.rewind(t - 1000)).toBe(true);
    expect(e.t).toBe(t - 1000);
    const again = scripted(50);
    again.rewind(t); // no change at the end
    expect(JSON.stringify(again.state)).toBe(end);
    e.run(1000);
    expect(e.state.points).toEqual(again.state.points);
  });
  it('restores a saved session', () => {
    const h = new Host(cfg);
    h.control({ op: 'step', seconds: 500 });
    const j = h.save('x');
    const k = new Host({ ...cfg, seed: 1 });
    expect(k.restore(j, 'x')).toBe(true);
    h.engine.run(300); k.engine.run(300);
    expect(k.engine.state).toEqual(h.engine.state);
    expect(k.restore('{"v":0}', 'x')).toBe(false);
  });
  it('links an alarm back to its first cause', () => {
    const e = createEngine(cfg);
    e.command({ type: 'fault.add', role: 'student', target: 'LV-PA-E', args: { type: 'board_trip' } });
    e.run(10);
    const a = e.state.alarms['LV-PA-E|EL_BOARD_DEAD']!;
    expect(a.active).toBe(true);
    expect(e.ctx.chain(a.ev).map((x) => x.type)).toEqual(['alarm_on', 'board_off', 'fault']);
  });
  it('checks the role in the command layer', () => {
    const e = createEngine(cfg);
    expect(e.commandNow({ type: 'weather.set', role: 'viewer', args: { preset: 'fog' } })).toMatchObject({ ok: false, reason: 'role' });
    expect(e.commandNow({ type: 'weather.set', role: 'duty', args: { preset: 'fog' } }).ok).toBe(true);
  });
  it('marks a stuck sensor as stale', () => {
    const e = createEngine(cfg);
    e.command({ type: 'fault.add', role: 'duty', target: 'WX-1', args: { type: 'sensor_stuck' } });
    e.run(200);
    expect(e.state.points['WX-1.temp']!.q).toBe('stale');
  });
  it('keeps the asked speed of ×100 with time to spare', () => {
    const h = new Host(cfg);
    h.control({ op: 'speed', speed: 100 });
    const t0 = h.engine.t;
    for (let i = 0; i < 20; i++) h.tick(50);
    expect(h.engine.t - t0).toBe(100);
  });
  it('shows local time and UTC three hours apart', () => { expect(hms(6 * 3600)).toBe('06:00:00'); expect(utcHms(6 * 3600)).toBe('03:00:00'); });
});

describe('texts and references', () => {
  const need = (keys: string[]) => expect(keys.filter((k) => !has(k))).toEqual([]);
  it('has a text for every kind, point, alarm, fault and command', () => {
    need([...REGISTRY.assets.values()].flatMap((a) => [`kind.${a.kind}`, `about.${a.kind}`, `system.${a.system}`]));
    need([...REGISTRY.points.values()].map((p) => `point.${p.name}`));
    need([...REGISTRY.alarms.keys()].flatMap((c) => [`alarm.${c}`, `alarm.${c}.means`, `alarm.${c}.check`]));
    need([...REGISTRY.faults.keys()].map((f) => `fault.${f}`));
    need(Object.keys(REGISTRY.permissions).map((c) => `cmd.${c}`));
  });
  it('has only references that exist', () => {
    const bad: string[] = [];
    for (const a of REGISTRY.assets.values()) for (const r of [a.feed, ...(a.up ?? [])]) if (r && !REGISTRY.assets.has(r)) bad.push(`${a.id} -> ${r}`);
    for (const p of REGISTRY.points.values()) if (!REGISTRY.assets.has(p.asset)) bad.push(p.id);
    for (const f of REGISTRY.faults.values()) {
      if (![...REGISTRY.assets.values()].some((a) => f.kinds.includes(a.kind))) bad.push(f.type);
      if (f.alarm && !REGISTRY.alarms.has(f.alarm)) bad.push(f.type);
    }
    expect(bad).toEqual([]);
  });
});
