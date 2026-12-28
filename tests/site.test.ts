import { describe, expect, it } from 'vitest';
import { BUILDINGS, ENTRIES, RUNWAY, STANDS, TAXI_EDGES, TAXI_NODES, TAXI_NODE, ROAD_EDGES, ROAD_NODES, STAND_ROAD, type XZ } from '@/seed/site';
import { CIRCUITS, LAMPS } from '@/seed/airfield';
import { createEngine } from '@/twin/host';
import { wantedStep } from '@/engine/systems/agl';

const reach = (start: string, edges: [string, string][]) => { const seen = new Set([start]), q = [start]; while (q.length) { const n = q.pop()!; for (const [a, b] of edges) { const o = a === n ? b : b === n ? a : null; if (o && !seen.has(o)) { seen.add(o); q.push(o); } } } return seen; };

describe('site', () => {
  it('has 24 passenger stands, 14 of them contact stands, and 3 cargo stands', () => {
    expect(STANDS.length).toBe(27);
    expect(STANDS.filter((s) => s.contact).length).toBe(14);
    expect(STANDS.filter((s) => s.cargo).length).toBe(3);
  });
  it('connects every stand to the runway by taxiway and by road', () => {
    const t = reach(`R${ENTRIES[0]!.x}`, TAXI_EDGES.map((e) => [e.a, e.b]));
    expect(TAXI_NODES.filter((n) => !t.has(n.id)).map((n) => n.id)).toEqual([]);
    const r = reach('GSE', ROAD_EDGES);
    expect(STANDS.filter((s) => !r.has(STAND_ROAD[s.id]!)).map((s) => s.id)).toEqual([]);
  });
  it('keeps buildings away from taxiways and the runway strip', () => {
    const bad: string[] = [];
    for (const e of TAXI_EDGES) {
      if (e.name.startsWith('Stand')) continue;
      const a = TAXI_NODE.get(e.a)!, b = TAXI_NODE.get(e.b)!, p: XZ[] = [[a.x, a.z], ...(e.curve ?? []), [b.x, b.z]];
      for (let i = 1; i < p.length; i++) for (let k = 0; k <= 20; k++) { const x = p[i - 1]![0] + ((p[i]![0] - p[i - 1]![0]) * k) / 20, z = p[i - 1]![1] + ((p[i]![1] - p[i - 1]![1]) * k) / 20; for (const g of BUILDINGS) if (x > g.x0 - 40 && x < g.x1 + 40 && z > g.z0 - 40 && z < g.z1 + 40) bad.push(`${e.id} ${g.id}`); }
    }
    expect(bad).toEqual([]);
    for (const g of BUILDINGS) expect(Math.min(Math.abs(g.z0), Math.abs(g.z1))).toBeGreaterThan(RUNWAY.strip);
  });
  it('gives every lamp a circuit and every road a place', () => {
    for (const c of CIRCUITS) expect(c.lamps, c.id).toBeGreaterThan(3);
    expect(LAMPS.length).toBeGreaterThan(1500);
    for (const [a, b] of ROAD_EDGES) expect(ROAD_NODES[a] && ROAD_NODES[b]).toBeTruthy();
  });
});
describe('airfield lights', () => {
  it('get brighter when the visibility falls', () => {
    expect(wantedStep(12000, 1)).toBe(0); expect(wantedStep(12000, 0)).toBe(3); expect(wantedStep(500, 1)).toBe(5);
    const e = createEngine({ seed: 1, startLocalHour: 10, traffic: 1, weather: 'fog' });
    e.run(20);
    expect(e.ctx.val('CCR-CL-1.amps')).toBeGreaterThan(6.4);
  });
  it('go dark when the board trips, but the lights behind the UPS stay on', () => {
    const e = createEngine({ seed: 1, startLocalHour: 22, traffic: 1, weather: 'clear' });
    e.run(20);
    e.command({ type: 'fault.add', role: 'student', target: 'LV-AF', args: { type: 'board_trip' } });
    e.run(6);
    expect(e.ctx.val('CCR-TC-1.amps')).toBe(0); expect(e.ctx.val('CCR-CL-1.amps')).toBeGreaterThan(2);
  });
});
