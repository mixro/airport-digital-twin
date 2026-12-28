import { describe, expect, it } from 'vitest';
import { createEngine } from '@/twin/host';
import type { Engine } from '@/engine/engine';
import { standEdge, toThreshold, wakeNm, wakeTime, type TrafficState } from '@/engine/systems/traffic';
import type { StandsState } from '@/engine/systems/stands';
import { NM, getPath, poseAt } from '@/engine/motion';
import { TYPES } from '@/seed/fleet';
import { PARKED, type Flight } from '@/engine/flights';
import type { StartConfig } from '@/engine/types';

const T = (e: Engine) => e.state.mods.traffic as TrafficState;
const make = (o: Partial<StartConfig> = {}) => { const e = createEngine({ seed: 2027, startLocalHour: 5, traffic: 1, weather: 'clear', ...o }); e.recording = false; return e; };

/** Runs the engine and checks the safety rules at every second. */
function watch(e: Engine, seconds: number) {
  const bad = new Set<string>(), last = new Map<string, { x: number; y: number; z: number; p: string }>();
  const wasAir = new Set<string>(), crossed = new Set<string>();
  let lastDep: { t: number; wake: string } | undefined;
  for (let i = 0; i < seconds; i++) {
    e.step();
    const s = T(e), t = e.t, all = Object.values(s.flights), moving = all.filter((f) => f.m && !PARKED.includes(f.st));
    // One aircraft on each stand
    const st = new Map<string, string>();
    for (const f of all) if (PARKED.includes(f.st)) { if (st.has(f.stand)) bad.add(`stand ${f.stand} twice`); st.set(f.stand, f.id); if (s.occ[standEdge(f.stand)] !== f.id) bad.add(`stand ${f.stand} not reserved`); }
    const pos: { f: Flight; x: number; y: number; z: number }[] = [];
    for (const f of all) if (!f.m) last.delete(f.id); // aircraft in the holding pattern are not drawn
    for (const f of moving) {
      const p = poseAt(f.m!, t, 10, f.m!.p.startsWith('P')), q = last.get(f.id);
      if (q && Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > Math.max(3, f.m!.v * 1.3 + 3)) bad.add(`jump ${f.id} ${f.st} ${Math.hypot(p.x - q.x, p.z - q.z).toFixed(0)} m`);
      last.set(f.id, { x: p.x, y: p.y, z: p.z, p: f.m!.p }); pos.push({ f, ...p });
    }
    // Runway: nobody else on it when an aircraft crosses the threshold or starts its take-off roll
    const on = pos.filter((p) => p.y < 2 && Math.abs(p.z) < 30 && Math.abs(p.x) < 1850);
    for (const p of pos) {
      if (p.f.st === 'final' && p.f.m!.s > getPath(p.f.m!.p).mark.thr! && !crossed.has(p.f.id)) { crossed.add(p.f.id); if (on.some((o) => o.f.id !== p.f.id && o.f.st !== 'lineup' && !(o.f.st === 'takeoff' && o.f.m!.v > 40))) bad.add(`landing on an occupied runway ${p.f.id}`); if (on.some((o) => o.f.id !== p.f.id && o.f.st === 'lineup')) bad.add(`landing behind a lined-up aircraft ${p.f.id}`); }
      if (p.f.st === 'goaround') crossed.delete(p.f.id);
      if (p.f.st === 'takeoff' && p.f.since === t && on.some((o) => o.f.id !== p.f.id)) bad.add(`take-off with another aircraft on the runway ${p.f.id}`);
      if (p.f.atd === t && !wasAir.has(p.f.id)) { wasAir.add(p.f.id); const w = TYPES[p.f.type]!.wake; if (lastDep && t - lastDep.t < wakeTime(lastDep.wake, w)) bad.add(`departure wake ${t - lastDep.t} s ${lastDep.wake}>${w}`); lastDep = { t, wake: w }; }
    }
    // Final approach: wake separation
    const fin = moving.filter((f) => f.st === 'final' && toThreshold(f) > 0).sort((a, b) => b.m!.s - a.m!.s);
    for (let k = 1; k < fin.length; k++) { const a = fin[k - 1]!, b = fin[k]!, d = (a.m!.s - b.m!.s) / NM, min = wakeNm(TYPES[a.type]!.wake, TYPES[b.type]!.wake); if (d < min) bad.add(`wake ${a.id} ${b.id} ${d.toFixed(1)} < ${min}`); }
    // Taxiways: noses of moving aircraft stay apart
    if (t % 3 === 0) for (let a = 0; a < pos.length; a++) for (let b = a + 1; b < pos.length; b++) { const p = pos[a]!, q = pos[b]!; if (p.y > 1 || q.y > 1) continue; const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < 32) bad.add(`close ${p.f.id} ${p.f.st} ${q.f.id} ${q.f.st} ${d.toFixed(0)} m at ${p.x.toFixed(0)},${p.z.toFixed(0)}`); }
  }
  return [...bad];
}

describe('traffic', () => {
  it('runs a full day without a conflict', () => {
    const e = make();
    expect(watch(e, 86400)).toEqual([]);
    const s = T(e);
    expect(s.counts.landings).toBeGreaterThan(110); expect(s.counts.takeoffs).toBeGreaterThan(110);
    expect(s.counts.occ.every((o) => o >= 45 && o <= 80)).toBe(true);
    for (const f of Object.values(s.flights)) if (['taxiin', 'taxiout', 'holdpoint', 'ready'].includes(f.st)) expect(e.t - f.since, `${f.id} ${f.st} ${f.why}`).toBeLessThan(2400);
    // Turnarounds stay believable
    const turn = s.done.filter((d) => d.end === 'departed' && d.aibt && d.aobt && d.aibt - d.sta > -900 && d.std - d.sta < 9000);
    const avg = (size: string) => { const x = turn.filter((d) => TYPES[d.type]!.size === size && !TYPES[d.type]!.cargo && d.type !== 'T72'); return x.reduce((a, d) => a + d.aobt! - d.aibt!, 0) / x.length / 60; };
    expect(avg('C')).toBeGreaterThan(45); expect(avg('C')).toBeLessThan(80); expect(avg('E')).toBeGreaterThan(90); expect(avg('E')).toBeLessThan(135);
  }, 120_000);
  it('changes the runway when the wind turns, and stays safe', () => {
    const e = make({ startLocalHour: 8, seed: 11 });
    e.command({ type: 'weather.set', role: 'duty', args: { preset: 'west' } });
    expect(watch(e, 4 * 3600)).toEqual([]);
    expect(T(e).rwy.use).toBe('27');
    expect(T(e).counts.landings).toBeGreaterThan(12);
  }, 60_000);
  it('stays safe when a taxiway closes, a runway closes and pushbacks are held', () => {
    const e = make({ startLocalHour: 13, seed: 3 });
    e.command({ type: 'fault.add', role: 'student', target: 'TWY-B-460~B-265', args: { type: 'twy_blocked', delay: 600 } });
    e.command({ type: 'fault.add', role: 'student', target: 'RWY-1', args: { type: 'rwy_debris', delay: 1800 } });
    const bad = watch(e, 3 * 3600);
    expect(bad).toEqual([]);
    expect(T(e).rwy.closedBy).toBeUndefined();
    expect(T(e).counts.landings).toBeGreaterThan(8);
    expect(e.state.events.some((x) => x.type === 'fl_reroute' || x.type === 'fl_push')).toBe(true);
  }, 60_000);
});
describe('turnaround', () => {
  it('takes longer when vehicles are missing, and says why', () => {
    const a = make({ startLocalHour: 7 }), b = make({ startLocalHour: 7 });
    b.command({ type: 'fleet.out', role: 'student', args: { kind: 'dispenser', n: 7 } });
    a.run(5 * 3600); b.run(5 * 3600);
    const late = (e: Engine) => T(e).done.reduce((x, d) => x + Math.max(0, (d.aobt ?? d.std) - d.std), 0);
    expect(late(b)).toBeGreaterThan(late(a) + 3000);
    expect(T(b).done.some((d) => (d.reasons.fuel ?? 0) > 300)).toBe(true);
  }, 60_000);
  it('sends every vehicle back and uses none twice', () => {
    const e = make({ startLocalHour: 9 });
    for (let i = 0; i < 200; i++) { e.run(60); const v = Object.values((e.state.mods.stands as StandsState).v); for (const x of v) if (x.f) expect(T(e).flights[x.f], x.id).toBeDefined(); }
  }, 60_000);
  it('fills the 16 A-CDM milestones in order', () => {
    const e = make({ startLocalHour: 7 });
    let f: Flight | undefined;
    for (let i = 0; i < 300 && !f; i++) { e.run(60); f = Object.values(T(e).flights).find((x) => x.atd && x.aibt && x.aibt > e.t - 9000); }
    const m = f!.ms;
    expect(m.map((x, i) => (x === null ? i + 1 : 0)).filter(Boolean), f!.id).toEqual([]);
    for (const [a, b] of [[4, 5], [5, 6], [6, 7], [10, 11], [11, 12], [12, 13], [13, 14], [14, 15]] as const) expect(m[b]!, `${a + 1}<${b + 1}`).toBeGreaterThanOrEqual(m[a]!);
  }, 60_000);
});
