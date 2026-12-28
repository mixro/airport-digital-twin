import { expect } from 'vitest';
import { createEngine } from '@/twin/host';
import type { Engine } from '@/engine/engine';
import { F, type PaxState } from '@/engine/systems/pax';
import type { BagState } from '@/engine/systems/baggage';
import type { TrafficState } from '@/engine/systems/traffic';
import type { StartConfig } from '@/engine/types';

export const P = (e: Engine) => e.state.mods.pax as PaxState;
export const B = (e: Engine) => e.state.mods.baggage as BagState;
export const T = (e: Engine) => e.state.mods.traffic as TrafficState;
export const make = (o: Partial<StartConfig> = {}) => { const e = createEngine({ seed: 2027, startLocalHour: 5, traffic: 1, weather: 'clear', ...o }); e.recording = false; return e; };
export const fault = (e: Engine, target: string, type: string, args: Record<string, number | boolean> = {}) => e.command({ type: 'fault.add', role: 'student', target, args: { type, ...args } });

/** Nobody and nothing may appear or disappear. */
export function balances(e: Engine) {
  const p = P(e), b = B(e); let here = 0;
  for (const k in p.p) here += p.p[k]!.n;
  const aboard = Object.values(p.acc).reduce((a, x) => a + (x.gone ? 0 : x.ab), 0);
  expect(p.c.made, `passengers at ${e.t}`).toBe(p.c.flown + p.c.exit + p.c.missed + here + aboard);
  expect(b.c.made, `bags at ${e.t}`).toBe(b.c.flown + b.c.left + b.c.off + b.c.claimed + Object.keys(b.b).length);
  // Every bag on a belt is in the list of one zone only
  let onBelts = 0; for (const z of Object.values(b.z)) onBelts += z.n.length;
  expect(Object.values(b.b).filter((x) => x.z.includes('-')).length).toBe(onBelts);
  for (const [id, A] of Object.entries(p.acc)) {
    const f = T(e).flights[id];
    if (A.closed && f) expect(A.ab + A.ms, `account of ${id}`).toBe(A.bk);
    if (!A.closed) { let open = 0; for (const k in p.p) { const x = p.p[k]!; if (x.f === id && !(x.m & F.arrival)) open += x.n; } expect(A.ab + A.ms + open, `open account of ${id}`).toBe(A.bk); }
  }
  expect(b.bad).toBe(0);
}
