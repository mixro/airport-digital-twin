import type { Module } from '../context';
import { CIRCUITS } from '@/seed/airfield';
import { ENTRIES } from '@/seed/site';
import { daylight, type WeatherState } from './weather';

/** Current in amperes for each brightness step, and the light output that it gives. */
export const STEP_AMPS = [0, 2.8, 3.4, 4.1, 5.2, 6.6];
export const STEP_LIGHT = [0, 0.002, 0.008, 0.04, 0.25, 1];

export interface CircuitState { amps: number; step: number; insulation: number; failed: number }
export interface AglState { c: Record<string, CircuitState>; bars: Record<string, boolean>; autoStep: number }

export function wantedStep(vis: number, day: number): number {
  if (vis < 800) return 5;
  if (vis < 1500) return day > 0.4 ? 5 : 4;
  if (vis < 5000) return day > 0.4 ? 4 : 3;
  return day > 0.5 ? 0 : 3;
}

export const agl: Module<AglState> = {
  id: 'agl',
  init: () => ({
    c: Object.fromEntries(CIRCUITS.map((c) => [c.id, { amps: 0, step: 0, insulation: 60, failed: 0 }])),
    bars: Object.fromEntries(ENTRIES.map((e) => [e.n, true])),
    autoStep: 0,
  }),
  step(ctx, s) {
    const w = ctx.mod<WeatherState>('weather');
    s.autoStep = wantedStep(w.vis, daylight(ctx.t));
    for (const c of CIRCUITS) {
      const st = s.c[c.id]!, id = `CCR-${c.id}`;
      const auto = c.group === 'papi' ? Math.max(3, s.autoStep) : c.group === 'stopbar' ? Math.max(3, s.autoStep) : c.group.startsWith('taxi') ? Math.min(3, s.autoStep) : s.autoStep;
      st.step = Math.round(ctx.output(`${id}.step`, auto));
      const on = ctx.powered(id) && !ctx.fault(id, 'ccr_fail');
      const target = on ? STEP_AMPS[st.step]! : 0;
      st.amps = target === 0 ? 0 : st.amps + (target - st.amps) * 0.7;
      ctx.setPoint(`${id}.amps`, st.amps);
    }
  },
  view: (_c, s) => s,
};
