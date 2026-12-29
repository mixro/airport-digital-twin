import type { Debrief } from './run';
import { fig, result } from './run';
import type { Figure } from './scenarios';
import { SHIFT } from './shifts';

export const PARTS = ['safety', 'delay', 'care', 'energy', 'talk'] as const;
export const WEIGHT: Record<(typeof PARTS)[number], number> = { safety: 35, delay: 25, care: 20, energy: 5, talk: 15 };
export interface Score { total: number; parts: Record<(typeof PARTS)[number], number> } // each part 0 to 1
const cut = (v: number) => Math.min(1, Math.max(0, v));
/** Points of a shift. Safety counts most: important commands in time, and no more safety events than in the good plan. */
export function score(id: string, you: number[][], alone: number[][], best: number[][], d: Debrief, replies: Record<number, boolean>, t0: number): Score {
  const S = SHIFT.get(id)!, Y = result(you), A = result(alone), B = result(best), rel = (v: (r: number[]) => number, tol: number) => { const y = v(Y), a = v(A), b = v(B); return cut(1 - (y - b - tol * 0.2) / Math.max(tol, a - b)); }, f = (k: Figure) => (r: number[]) => fig(r, k);
  const must = d.advice.filter((a) => S.safe.includes(a.cmd)), ok = must.filter((a) => a.done !== undefined && a.done - t0 <= a.min * 60 + 360).length, extra = Math.max(0, fig(Y, 'safety') - fig(B, 'safety'));
  const jobs = d.advice.length ? d.advice.filter((a) => a.done !== undefined).length / d.advice.length : 1; // a role without safety commands counts all its jobs
  const parts = { safety: cut((must.length ? ok / must.length : jobs) - 0.1 * extra), delay: rel(f('delay'), 15), care: rel((r) => fig(r, 'missed') + fig(r, 'left') * 0.3 + fig(r, 'wait') * 1.5, 20), energy: cut(1 - Math.max(0, fig(Y, 'kwh') / Math.max(1, fig(B, 'kwh')) - 1.02) * 10), talk: S.msgs.filter((_, i) => replies[i]).length / S.msgs.length };
  // Points for delay, care and energy need work: a run without any command gets only half of them.
  const idle = d.mine.length === 0 ? 0.5 : 1; parts.delay *= idle; parts.care *= idle; parts.energy *= idle;
  return { total: Math.round(PARTS.reduce((a, k) => a + parts[k] * WEIGHT[k], 0)), parts };
}
