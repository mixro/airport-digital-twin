import type { Module } from '../context';
import { CIRCUITS } from '@/seed/airfield';
import { ENTRIES } from '@/seed/site';
import { poseAt } from '../motion';
import type { TrafficState } from './traffic';
import { daylight, type WeatherState } from './weather';

/** Current in amperes for each brightness step, and the light output that it gives. */
export const STEP_AMPS = [0, 2.8, 3.4, 4.1, 5.2, 6.6];
export const STEP_LIGHT = [0, 0.002, 0.008, 0.04, 0.25, 1];

export interface CircuitState { amps: number; step: number; insulation: number; failed: number; able: boolean; ev: number }
export interface AglState { c: Record<string, CircuitState>; bars: Record<string, boolean>; man: Record<string, boolean>; autoStep: number }

export function wantedStep(vis: number, day: number): number {
  if (vis < 800) return 5;
  if (vis < 1500) return day > 0.4 ? 5 : 4;
  if (vis < 5000) return day > 0.4 ? 4 : 3;
  return day > 0.5 ? 0 : 3;
}

export const agl: Module<AglState> = {
  id: 'agl',
  init: () => ({
    c: Object.fromEntries(CIRCUITS.map((c) => [c.id, { amps: 0, step: 0, insulation: 60, failed: 0.004, able: true, ev: 0 }])),
    bars: Object.fromEntries(ENTRIES.map((e) => [e.n, true])),
    man: {}, autoStep: 0,
  }),
  step(ctx, s) {
    const w = ctx.mod<WeatherState>('weather');
    s.autoStep = wantedStep(w.vis, daylight(ctx.t));
    for (const c of CIRCUITS) {
      const st = s.c[c.id]!, id = `CCR-${c.id}`;
      const auto = c.group === 'papi' ? Math.max(3, s.autoStep) : c.group === 'stopbar' ? Math.max(3, s.autoStep) : c.group.startsWith('taxi') ? Math.min(3, s.autoStep) : s.autoStep;
      st.step = Math.round(ctx.output(`${id}.step`, auto));
      const on = ctx.powered(id) && !ctx.fault(id, 'ccr_fail');
      if (on !== st.able) { st.able = on; st.ev = ctx.emit(on ? 'agl_on' : 'agl_off', id, undefined, { cause: ctx.powered(id) ? ctx.faultEvent(id, 'ccr_fail') ?? st.ev : ctx.supplyEvent(id) }); }
      st.insulation += ((ctx.fault(id, 'earth_fault') ? 0.4 : 60 - Math.min(35, w.rain * 1.5)) - st.insulation) * 0.05;
      st.failed += ((ctx.fault(id, 'lamps_out') ? 0.12 + 0.3 * ctx.fault(id, 'lamps_out') : 0.004) - st.failed) * 0.1;
      const target = on ? STEP_AMPS[st.step]! : 0;
      st.amps = target === 0 ? 0 : st.amps + (target - st.amps) * 0.7;
      if (ctx.t % 5 === 0) { ctx.setPoint(`${id}.amps`, st.amps); ctx.setPoint(`${id}.insulation`, st.insulation); ctx.setPoint(`${id}.lampsout`, st.failed * 100); ctx.use(id, 0.3 + 7 * (st.amps / 6.6) ** 2); }
      ctx.alarm(id, 'AG_CCR', !on, st.ev); ctx.alarm(id, 'AG_EARTH', st.insulation < 2, ctx.faultEvent(id, 'earth_fault')); ctx.alarm(id, 'AG_LAMPS', st.failed > 0.05, ctx.faultEvent(id, 'lamps_out'));
    }
    // A stop bar goes off only for the aircraft that has the clearance to enter the runway.
    const fl = (ctx.state.mods.traffic as TrafficState | undefined)?.flights ?? {}, open = new Set<string>();
    for (const f of Object.values(fl)) if (f.st === 'lineup' && f.m) { const p = poseAt(f.m, ctx.t, 0); let best = '', d = 120; for (const e of ENTRIES) { const q = Math.abs(p.x - e.x); if (q < d && p.z > 5) { d = q; best = e.n; } } if (best) open.add(best); }
    for (const e of ENTRIES) s.bars[e.n] = s.man[e.n] ?? !open.has(e.n);
  },
  commands: {
    'agl.bar': (_c, s, c) => { const e = String(c.args?.entry ?? ''); if (!(e in s.bars)) return { ok: false, reason: 'not_found' }; if (c.args?.auto) delete s.man[e]; else s.man[e] = Boolean(c.args?.on); return { ok: true }; },
    'agl.all': (ctx, _s, c) => { const v = Number(c.args?.step ?? -1); for (const x of CIRCUITS) { const k = (ctx.state.ctl[`CCR-${x.id}.step`] ??= { mode: 'auto', out: 0 }); if (v < 0) k.mode = 'auto'; else { k.mode = 'manual'; k.out = Math.min(5, v); } if (ctx.cause !== undefined) k.by = ctx.cause; } return { ok: true }; },
  },
  view: (_c, s) => s,
};
