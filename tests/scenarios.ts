import { expect, it } from 'vitest';
import type { PaxState } from '@/engine/systems/pax';
import type { TrafficState } from '@/engine/systems/traffic';
import { debrief, fig, FIGURES, result, type RunKind } from '@/learn/run';
import { SCENARIOS, type Figure, type Scenario } from '@/learn/scenarios';
import { Host } from '@/twin/host';

export const play = (s: Scenario, kind: RunKind, seed = 2027) => {
  const cfg = { seed, startLocalHour: s.hour, traffic: s.traffic ?? 1, weather: s.weather ?? 'clear' }, h = new Host(cfg); h.control({ op: 'run', cfg, spec: { id: s.id, mode: 'auto', kind, extras: [] }, speed: 1 }); return h;
};
const peak = (h: Host, s: Scenario, f: string) => (FIGURES.includes(f as Figure) ? fig(result(h.run!.samples), f as Figure) : Math.max(...h.run!.see.map((x) => x[s.see.indexOf(f)]!)));
const slim = (h: Host) => ({ run: h.run!, ev: h.engine.state.events.filter((e) => e.t >= h.run!.t0) });
const cache = new Map<string, Host>();
/** One of four parts, so that the parts run at the same time. The order keeps equal days together. */
export function part(k: number) {
  const list = [...SCENARIOS].sort((a, b) => a.hour - b.hour || a.id.localeCompare(b.id)).filter((_, i, all) => Math.floor((i * 4) / all.length) === k);
  for (const s of list) it(s.id, () => {
    const key = `${s.hour}/${s.min}/${s.traffic}/${s.weather}/${s.see}`; if (!cache.has(key)) { cache.clear(); const n = play(s, 'normal'); while (!n.run!.over) n.one(); cache.set(key, n); }
    const normal = cache.get(key)!, a = play(s, 'alone'), miss0 = (a.engine.state.mods.pax as PaxState).c.missed, div0 = (a.engine.state.mods.traffic as TrafficState).counts.diversions; while (!a.run!.over) a.one();
    const A = slim(a), R = result(A.run.samples), code = (e: { type: string; data?: Record<string, unknown> }) => (e.type === 'alarm_on' ? e.data?.code : undefined);
    expect(A.run.end - A.run.t0).toBe(s.min * 60); expect(A.run.samples).toHaveLength(s.min); expect(s.see.every((p) => a.engine.state.points[p])).toBe(true);
    expect(A.ev.filter((e) => e.type === 'refused').map((e) => e.data)).toEqual([]);
    if (s.proof.alarm) expect(A.ev.map(code)).toContain(s.proof.alarm);
    const w = s.proof.worse; if (w) { expect(FIGURES.includes(w.f as Figure) || s.see.includes(w.f)).toBe(true); expect(peak(a, s, w.f) - peak(normal, s, w.f), w.f).toBeGreaterThanOrEqual(w.by); }
    expect(fig(R, 'missed')).toBe((a.engine.state.mods.pax as PaxState).c.missed - miss0); expect(fig(R, 'diverted')).toBe((a.engine.state.mods.traffic as TrafficState).counts.diversions - div0);
    const d = debrief(a.engine, a.run!); expect(d.mine).toEqual([]); expect(d.story.length).toBeGreaterThan(0);
    if (!s.best.length) return;
    const b = play(s, 'best'); while (!b.run!.over) b.one(); const B = result(b.run!.samples);
    expect(b.engine.state.events.filter((e) => e.type === 'refused').map((e) => e.data)).toEqual([]); expect(fig(B, 'cost')).toBeLessThanOrEqual(fig(R, 'cost') * 1.02 + 500); if (w && w.f !== 'alarms') expect(peak(b, s, w.f)).toBeLessThanOrEqual(peak(a, s, w.f) + 3);
  });
}
