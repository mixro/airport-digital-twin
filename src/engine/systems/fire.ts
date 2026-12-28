import type { Ctx, Module } from '../context';
import type { Flight } from '../flights';
import { PRE } from '../flights';
import { FANS, FIRE_ZONES, FX, FZONE, PROOF_LIMIT, type Effect, type FireZone, type FxKey } from '@/seed/fire';
import { STAND, STANDS } from '@/seed/site';
import { findStand, moveStand, type TrafficState } from './traffic';
import { GATES } from './stands';
import { airStopped } from './hvac';
import { liftsSafe, stairsSafe } from './lifts';

/** normal → one detector: staff check → two detectors, sprinkler or person: alarm → crew has checked: safe → reset */
export type FireStage = 'normal' | 'check' | 'alarm' | 'safe';
export interface FxState { t: number; ok?: number }
export interface ZoneState { st: FireStage; since: number; q: number; sm: number; temp: number; det: number; spr: boolean; hot: number; ev?: number; fx: Partial<Record<FxKey, FxState>>; seen?: boolean; crew?: number; manual?: boolean }
export interface FireState { z: Record<string, ZoneState>; tank: number; bar: number; fans: Record<string, boolean>; shut: string[]; pump?: 'FP-1' | 'FP-2' }

const st = (ctx: Ctx) => ctx.state.mods.fire as FireState | undefined;
const active = (z: ZoneState) => z.st === 'alarm' || z.st === 'safe';
/** Must people stay out of the places with this effect? */
export function evacuated(ctx: Ctx, effect: Effect, pier?: string): number | undefined {
  const s = st(ctx); if (!s) return undefined;
  for (const d of FIRE_ZONES) if (d.effect === effect && (!pier || d.pier === pier) && active(s.z[d.id]!)) return s.z[d.id]!.ev ?? 0;
  return undefined;
}
const ZERO: ZoneState = { st: 'normal', since: 0, q: 0, sm: 0, temp: 23, det: 0, spr: false, hot: 0, fx: {} };

function alarm(ctx: Ctx, s: FireState, d: FireZone, how: 'detectors' | 'sprinkler' | 'person' | 'check') {
  const z = s.z[d.id]!; if (z.st === 'alarm') return;
  z.st = 'alarm'; z.since = ctx.t; z.crew = undefined;
  z.ev = ctx.emit('fi_alarm', d.id, { how }, { ...(z.ev !== undefined ? { cause: z.ev } : {}), kind: 'safety' });
  for (const e of FX) z.fx[e.k] = { t: ctx.t };
  if (d.pier) closeStands(ctx, s, d.pier, z.ev);
}
/** Aircraft do not come to a pier with an alarm. Flights that are still in the air get another stand. */
function closeStands(ctx: Ctx, s: FireState, pier: string, ev: number) {
  const tr = ctx.mod<TrafficState>('traffic'), ids = STANDS.filter((q) => q.pier === pier && q.contact && !tr.standsClosed.includes(q.id)).map((q) => q.id);
  tr.standsClosed.push(...ids); s.shut.push(...ids);
  for (const f of Object.values(tr.flights)) if ((PRE.includes(f.st) && f.eta < ctx.t + 2700 || f.st === 'final') && ids.includes(f.stand)) { const n = findStand(ctx, tr, f); if (n) moveStand(ctx, tr, f, n, ev); }
}
function openStands(ctx: Ctx, s: FireState) {
  const tr = ctx.mod<TrafficState>('traffic'), keep = new Set(FIRE_ZONES.filter((d) => d.pier && active(s.z[d.id]!)).map((d) => d.pier));
  const back = s.shut.filter((id) => !keep.has(STAND.get(id)!.pier)); s.shut = s.shut.filter((id) => !back.includes(id)); tr.standsClosed = tr.standsClosed.filter((id) => !back.includes(id));
}
/** The machine that must answer to each command, and the reason if it does not. */
function works(ctx: Ctx, d: FireZone, k: FxKey, s: FireState): { ok: boolean; asset: string; ev?: number | undefined } {
  const need = (asset: string, fault: string) => { const bad = !!ctx.fault(asset, fault), dead = !ctx.powered(asset); return { ok: !bad && !dead, asset, ev: bad ? ctx.faultEvent(asset, fault) : dead ? ctx.supplyEvent(asset) : undefined }; };
  if (k === 'voice') return need('PA-1', 'voice_fail');
  if (k === 'fan') return need(d.fan, 'smokefan_fail');
  if (k === 'doors') { const x = need(d.id.replace('FZ', 'FD'), 'door_fail'); return { ...x, ok: !ctx.faultEvent(x.asset, 'door_fail') }; } // a door without power closes by itself
  if (k === 'pump') return { ok: !!s.pump, asset: 'FP-1', ev: ctx.faultEvent('FP-1', 'firepump_fail') ?? ctx.supplyEvent('FP-1') };
  if (k === 'hvac') return airStopped(ctx, d.id); if (k === 'lifts') return liftsSafe(ctx, d.id); if (k === 'escalators') return stairsSafe(ctx, d.id);
  return { ok: true, asset: d.id };
}

export const fire: Module<FireState> = {
  id: 'fire',
  init: () => ({ z: Object.fromEntries(FIRE_ZONES.map((d) => [d.id, { ...ZERO, fx: {} }])), tank: 100, bar: 8, fans: {}, shut: [] }),
  step(ctx, s) {
    const t = ctx.t, panel = ctx.powered('FCP-1'); let flow = 0, pumpAsk = false; const fans: Record<string, boolean> = {};
    for (const d of FIRE_ZONES) {
      const z = s.z[d.id]!, sev = ctx.fault(d.id, 'fire'), dirty = ctx.fault(d.id, 'detector_dirty');
      if (z.st === 'normal' && !sev && !dirty && z.q === 0 && z.sm < 0.5) { z.temp += (23 - z.temp) * 0.01; if (z.det) z.det = 0; if (t % 30 === 0) points(ctx, d, z); continue; }
      // Fire: it grows with the square of time until water or foam stops it.
      if (sev && z.q === 0 && !z.spr && !z.crew) { z.hot = t; z.q = 5; z.ev = ctx.faultEvent(d.id, 'fire'); }
      if (z.q > 0) {
        const wet = z.spr && s.bar > 1.5 && s.tank > 0, crew = z.crew !== undefined;
        if (wet || crew) z.q *= 1 - (wet ? 0.008 * Math.min(1, s.bar / 5) : 0) - (crew ? 0.03 : 0); else z.q = Math.min(4000, z.q + 2 * Math.sqrt(0.006 * (0.4 + sev) * Math.max(5, z.q)));
        if (z.q < 3) { z.q = 0; ctx.endFault(d.id, 'fire'); ctx.emit('fi_out', d.id, undefined, z.ev === undefined ? {} : { cause: z.ev }); }
        if (wet) flow += 1900;
      }
      const target = 23 + (16.9 * z.q ** (2 / 3)) / d.h ** (5 / 3); z.temp += (target - z.temp) * 0.06; // gas under the ceiling
      const fan = !!s.fans[d.fan] && z.st === 'alarm'; z.sm = Math.min(100, Math.max(0, z.sm + z.q * 0.0004 - z.sm * (0.0009 + (fan ? 0.011 : 0) + (z.st === 'safe' ? 0.008 : 0))));
      if (!z.spr && z.temp > 68) { z.spr = true; ctx.emit('fi_sprinkler', d.id, undefined, { ...(z.ev !== undefined ? { cause: z.ev } : {}), kind: 'safety' }); }
      if (panel) z.det = z.sm > 6 ? 2 : z.sm > 2 || dirty ? Math.max(1, z.st === 'normal' || z.st === 'check' ? 1 : z.det) : z.sm < 1 ? 0 : z.det;
      if (z.st === 'normal' && z.det === 1 && !z.seen) { z.st = 'check'; z.since = t; z.ev = ctx.emit('fi_check', d.id, undefined, { ...(ctx.faultEvent(d.id) !== undefined ? { cause: ctx.faultEvent(d.id)! } : {}), kind: 'safety' }); }
      if (z.st === 'normal' || z.st === 'check') {
        if (z.det === 2) alarm(ctx, s, d, 'detectors'); else if (z.spr && panel) alarm(ctx, s, d, 'sprinkler');
        else if (z.st === 'check' && t - z.since > 150) { if (z.q > 0) alarm(ctx, s, d, 'check'); else { z.st = 'normal'; z.seen = true; ctx.emit('fi_false', d.id, undefined, z.ev === undefined ? {} : { cause: z.ev }); } }
      }
      if (!dirty && z.sm < 1) z.seen = undefined;
      if (z.st === 'alarm') {
        for (const e of FX) {
          const x = z.fx[e.k]!, w = works(ctx, d, e.k, s);
          if (x.ok === undefined && t - x.t >= e.s && w.ok) x.ok = t;
          if (x.ok !== undefined && !w.ok && e.k !== 'doors') { x.ok = undefined; x.t = t; }
          ctx.alarm(w.asset, 'FI_PROOF', x.ok === undefined && t - x.t > PROOF_LIMIT, w.ev ?? z.ev, { step: e.k });
        }
        if (z.fx.fan?.ok) fans[d.fan] = true; pumpAsk = true;
        // The fire crew looks at the zone. It is safe when the fire is out and the smoke is gone.
        if (z.crew !== undefined && z.q === 0 && z.sm < 4 && t - z.crew > 300) { z.st = 'safe'; z.since = t; ctx.emit('fi_safe', d.id, undefined, z.ev === undefined ? {} : { cause: z.ev }); }
      }
      if (z.st === 'safe' && t - z.since > 600) reset(ctx, s, d);
      ctx.alarm(d.id, 'FI_FIRE', z.st === 'alarm', z.ev); ctx.alarm(d.id, 'FI_CHECK', z.st === 'check', z.ev); ctx.alarm(d.id, 'FI_FLOW', z.spr && z.st !== 'normal', z.ev);
      if (t % 5 === 0) points(ctx, d, z);
    }
    if (!pumpAsk) for (const a of Object.values(ctx.state.alarms)) if (a.code === 'FI_PROOF' && a.active) ctx.alarm(a.asset, 'FI_PROOF', false);
    s.fans = fans; for (const q of FANS) { if (t % 5 === 0) { ctx.setPoint(`${q.id}.run`, fans[q.id] ? 1 : 0); ctx.use(q.id, fans[q.id] ? 42 : 0); } }
    // Water for sprinklers: an electric pump and a diesel pump that needs no supply.
    const e = !ctx.fault('FP-1', 'firepump_fail') && ctx.powered('FP-1'), di = !ctx.fault('FP-2', 'firepump_fail'), run = (pumpAsk || flow > 0) && s.tank > 0; s.pump = run ? (e ? 'FP-1' : di ? 'FP-2' : undefined) : undefined;
    s.tank = Math.min(100, Math.max(0, s.tank - flow / 60 / 6000 + (flow ? 0 : 0.0006))); s.bar += ((s.pump ? 9.5 - flow / 1900 : flow ? 1.2 : 8) - s.bar) * 0.15;
    if (t % 5 === 0) {
      ctx.setPoint('FWT-1.level', s.tank); ctx.setPoint('FP-1.bar', s.bar); ctx.use('FP-1', s.pump === 'FP-1' ? 85 : 0); ctx.alarm('FWT-1', 'FI_WATER', s.tank < 40 || (run && !s.pump), ctx.faultEvent('FP-1'));
      for (const f of ['FP-1', 'FP-2']) ctx.alarm(f, 'FI_FAULT', !!ctx.fault(f, 'firepump_fail'), ctx.faultEvent(f)); for (const f of FANS) ctx.alarm(f.id, 'FI_FAULT', !!ctx.fault(f.id, 'smokefan_fail'), ctx.faultEvent(f.id));
      ctx.alarm('PA-1', 'FI_FAULT', !!ctx.fault('PA-1', 'voice_fail'), ctx.faultEvent('PA-1')); for (const d of FIRE_ZONES) { const q = d.id.replace('FZ', 'FD'); ctx.alarm(q, 'FI_FAULT', !!ctx.fault(q, 'door_fail'), ctx.faultEvent(q)); }
    }
  },
  commands: {
    'fire.alarm': (ctx, s, c) => { const d = FZONE.get(c.target ?? ''); if (!d) return { ok: false, reason: 'not_found' }; if (active(s.z[d.id]!)) return { ok: false, reason: 'already' }; s.z[d.id]!.ev = ctx.cause; s.z[d.id]!.manual = true; alarm(ctx, s, d, 'person'); return { ok: true }; },
    'fire.verify': (ctx, s, c) => { const d = FZONE.get(c.target ?? ''), z = d && s.z[d.id]; if (!d || !z || z.st !== 'check') return { ok: false, reason: 'not_now' }; if (z.q > 0) { alarm(ctx, s, d, 'check'); return { ok: true }; } z.st = 'normal'; z.seen = true; ctx.emit('fi_false', d.id); return { ok: true }; },
    'fire.reset': (ctx, s, c) => { const d = FZONE.get(c.target ?? ''), z = d && s.z[d.id]; if (!d || !z || !active(z)) return { ok: false, reason: 'no_change' }; if (z.q > 0) return { ok: false, reason: 'still_fire' }; if (z.sm >= 4) return { ok: false, reason: 'smoke' }; if (z.st !== 'safe') return { ok: false, reason: 'not_checked' }; reset(ctx, s, d); return { ok: true }; },
    'fire.clean': (ctx, _s, c) => { if (!ctx.fault(c.target ?? '', 'detector_dirty')) return { ok: false, reason: 'no_change' }; ctx.endFault(c.target!, 'detector_dirty'); return { ok: true }; },
  },
  view: (_c, s) => s,
};
function reset(ctx: Ctx, s: FireState, d: FireZone) {
  const z = s.z[d.id]!, ev = z.ev; s.z[d.id] = { ...ZERO, since: ctx.t, sm: z.sm, temp: z.temp, fx: {}, seen: true }; ctx.emit('fi_reset', d.id, undefined, ev === undefined ? {} : { cause: ev });
  for (const a of ['FI_FIRE', 'FI_FLOW', 'FI_CHECK']) ctx.alarm(d.id, a, false); openStands(ctx, s);
}
function points(ctx: Ctx, d: FireZone, z: ZoneState) { ctx.setPoint(`${d.id}.temp`, z.temp); ctx.setPoint(`${d.id}.smoke`, z.sm); ctx.setPoint(`${d.id}.heat`, z.q); }

/** No boarding, no bags and no fuel next to a pier with an alarm. Passengers who are leaving an aircraft wait on board. */
GATES.push((ctx: Ctx, f: Flight, k) => { const S = STAND.get(f.stand)!; if (!S.contact || k === 'chocks') return undefined; const ev = evacuated(ctx, 'pier', S.pier); return ev === undefined ? undefined : { rate: 0, why: 'evacuation', ev, reason: 'security' }; });
