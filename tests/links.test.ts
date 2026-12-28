import { describe, expect, it } from 'vitest';
import type { TrafficState } from '@/engine/systems/traffic';
import { noiseRadius } from '@/scene/noise';
import { Host } from '@/twin/host';

const T = (h: Host) => h.engine.state.mods.traffic as TrafficState;
const start = (startLocalHour: number, weather = 'clear', traffic = 1) => new Host({ seed: 2027, startLocalHour, traffic, weather });
/** Landings and the time on the runway for each of them. */
function landings(h: Host, seconds: number) {
  const at: Record<string, number> = {}, on: number[] = []; let n = 0;
  for (let i = 0; i < seconds; i++) { h.engine.step(); for (const f of Object.values(T(h).flights)) { if (f.st === 'landed' && !at[f.id]) { at[f.id] = h.engine.t; n++; } else if (f.st === 'taxiin' && (at[f.id] ?? 0) > 0) { on.push(h.engine.t - at[f.id]!); at[f.id] = -1; } } }
  return { n, time: on.reduce((a, b) => a + b, 0) / on.length };
}
describe('links between systems', () => {
  it('heavy rain makes braking poorer: aircraft need the runway longer and fewer can land', () => {
    const dry = landings(start(9, 'clear', 1.4), 3 * 3600), wet = landings(start(9, 'storm', 1.4), 3 * 3600);
    expect(wet.time, JSON.stringify({ dry, wet })).toBeGreaterThan(dry.time); expect(wet.n).toBeLessThan(dry.n);
  });
  it('a runway that is closed in the morning makes the same aircraft late in the afternoon', () => {
    const h = start(7), close = (on: boolean) => expect(h.command({ type: 'rwy.close', role: 'admin', target: 'RWY-1', args: { on } }).ok).toBe(true), late: Record<string, number[]> = { linked: [], other: [] }, seen = new Set<string>();
    close(true); h.engine.run(7200); close(false);
    for (let i = 0; i < 6 * 60; i++) { h.engine.run(60); for (const f of Object.values(T(h).flights)) if (f.aobt && !seen.has(f.id)) { seen.add(f.id); if (f.std > 12.5 * 3600) late[f.prev ? 'linked' : 'other']!.push((f.aobt - f.std) / 60); if (f.prev && T(h).flights[f.prev]) expect(f.reg).toBe(T(h).flights[f.prev]!.reg); } }
    const mid = (l: number[]) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)]!; expect(late.linked!.filter((x) => x > 30).length, JSON.stringify(late)).toBeGreaterThanOrEqual(3); expect(mid(late.other!)).toBeLessThan(10);
  });
  it('noise falls with the distance, and a flying aircraft covers less ground', () => {
    expect(noiseRadius('takeoff', 85, 0)).toBeCloseTo(1000); expect(noiseRadius('takeoff', 79, 0) / noiseRadius('takeoff', 85, 0)).toBeCloseTo(2, 1); expect(noiseRadius('takeoff', 85, 600)).toBeCloseTo(800); expect(noiseRadius('onstand', 45, 0)).toBe(0);
  });
});
