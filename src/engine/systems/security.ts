import type { Ctx, Module } from '../context';
import { CAMERAS, DOORS, FENCES, PATROLS, SEC_ZONES, VGATES } from '@/seed/security';
import { laneId } from '@/seed/passengers';
import { REGISTRY } from '@/seed/registry';
import { localHour } from '../time';
import { rescreen, type PaxState } from './pax';

export type CallKind = 'door' | 'fence' | 'item' | 'breach';
/** new → an operator looks → a team is on the way → the team is there → closed */
export interface SecCall { id: string; kind: CallKind; place: string; t0: number; ev: number; seen?: number; team?: string; there?: number; end?: number; shut?: boolean; n?: number; cause?: string; search?: number }
export interface Patrol { x: number; z: number; call?: string; tx: number; tz: number }
export interface SecurityState { calls: Record<string, SecCall>; done: SecCall[]; n: number; p: Record<string, Patrol>; gate: Record<string, { q: number[]; busy: number; lanes: number; wait: number; n: number }>; staff: { q: number; wait: number }; doors: Record<string, { open: number; n: number; rate: number }>; trays: number[]; auto: boolean }
const st = (ctx: Ctx) => ctx.state.mods.security as SecurityState | undefined;
/** Event of the call that closes this place, if any. */
export function closedArea(ctx: Ctx, group: string): number | undefined {
  const s = st(ctx); if (!s) return undefined;
  for (const k in s.calls) { const c = s.calls[k]!; if (!c.shut) continue; if (c.kind === 'item' && c.place === group) return c.ev; if (c.kind === 'breach' && (group.startsWith('SEC') || group === 'PPD-1' || group === 'TRF-1')) return c.ev; }
  return undefined;
}
/** A lane with few trays is slower. */
export const slowLane = (ctx: Ctx, lane: string) => { const s = st(ctx); if (!s) return 1; const n = s.trays[Number(lane.slice(-2)) - 1] ?? 60; return n > 25 ? 1 : 1 + (25 - n) / 28; };
const FAULT: Record<string, CallKind> = { door_forced: 'door', fence_touch: 'fence', lost_item: 'item', zone_breach: 'breach' };
const CODE: Record<CallKind, string> = { door: 'SE_DOOR', fence: 'SE_FENCE', item: 'SE_ITEM', breach: 'SE_ZONE' };
/** What the team finds. Most alarms have a harmless reason. */
const FOUND: Record<CallKind, string[]> = { door: ['cleaner', 'boxes', 'latch'], fence: ['wind', 'animal', 'branch'], item: ['forgotten'], breach: ['wrongway'] };
const mid = (id: string): [number, number] => { const p = REGISTRY.assets.get(id)!.pos; return [p[0], p[2]]; };

function send(ctx: Ctx, s: SecurityState, c: SecCall, team?: string): boolean {
  const [x, z] = mid(c.place), inside = Math.abs(x) < 170 && z > 598, free = PATROLS.filter((p) => !s.p[p.id]!.call && (!team || p.id === team)), t = free.sort((a, b) => cost(s, a, x, z, inside) - cost(s, b, x, z, inside))[0]; if (!t) return false;
  const p = s.p[t.id]!; p.call = c.id; p.tx = x; p.tz = z; c.team = t.id; ctx.emit('se_send', c.place, { team: t.id }, { cause: c.ev }); return true;
}
const cost = (s: SecurityState, d: (typeof PATROLS)[number], x: number, z: number, inside: boolean) => { const p = s.p[d.id]!; return Math.hypot(p.x - x, p.z - z) / d.v + (inside === d.v < 5 ? 0 : 400); };
function finish(ctx: Ctx, s: SecurityState, c: SecCall) {
  const type = Object.keys(FAULT).find((k) => FAULT[k] === c.kind)!; ctx.endFault(c.place, type); c.end = ctx.t; c.shut = false; ctx.alarm(c.place, CODE[c.kind], false);
  ctx.emit('se_end', c.place, { found: c.cause ?? 'nothing', min: Math.max(1, Math.round((ctx.t - c.t0) / 60)) }, { cause: c.ev }); s.done.unshift(c); if (s.done.length > 12) s.done.pop(); delete s.calls[c.id]; if (c.team) s.p[c.team]!.call = undefined;
}
export const security: Module<SecurityState> = {
  id: 'security',
  init: () => ({ calls: {}, done: [], n: 1, p: Object.fromEntries(PATROLS.map((p) => [p.id, { x: p.x, z: p.z, tx: p.x, tz: p.z }])), gate: Object.fromEntries(VGATES.map((g) => [g.id, { q: [], busy: 0, lanes: 1, wait: 0, n: 0 }])), staff: { q: 0, wait: 0 }, doors: Object.fromEntries(DOORS.map((d) => [d.id, { open: 0, n: 0, rate: 0 }])), trays: Array.from({ length: 10 }, () => 60), auto: true }),
  step(ctx, s) {
    const t = ctx.t, h = localHour(t);
    for (const f of ctx.state.faults) { const kind = FAULT[f.type]; if (!f.active || !kind || Object.values(s.calls).some((c) => c.place === f.target && c.kind === kind)) continue; const id = `C${s.n++}`, list = FOUND[kind], ev = ctx.emit(`se_${kind}`, f.target, undefined, { cause: f.ev!, kind: 'safety' }); s.calls[id] = { id, kind, place: f.target, t0: t, ev, cause: list[Math.floor(ctx.rng('sec') * list.length)]! }; }
    for (const c of Object.values(s.calls)) {
      ctx.alarm(c.place, CODE[c.kind], true, c.ev); if (!ctx.state.faults.some((f) => f.active && f.target === c.place && FAULT[f.type] === c.kind)) { finish(ctx, s, c); continue; }
      const age = t - c.t0; if (!c.seen && s.auto && age >= 25 && ctx.powered('SCR-1')) { c.seen = t; ctx.emit('se_look', c.place, undefined, { cause: c.ev }); }
      // The control room can close an area at once. Without a decision it does so after one minute.
      if ((c.kind === 'item' || c.kind === 'breach') && !c.shut && s.auto && age >= 60) shut(ctx, c);
      if (!c.team && s.auto && c.seen && t - c.seen >= 15) send(ctx, s, c);
      if (!c.there) continue; const work = t - c.there;
      if (c.kind === 'door' && work >= 90) finish(ctx, s, c); else if (c.kind === 'fence' && work >= 120) finish(ctx, s, c); else if (c.kind === 'item' && work >= 420) finish(ctx, s, c); else if (c.kind === 'breach' && c.shut && work >= 540) finish(ctx, s, c);
    }
    for (const d of PATROLS) {
      const p = s.p[d.id]!, c = p.call ? s.calls[p.call] : undefined; if (!c) { p.call = undefined; p.tx = d.x; p.tz = d.z; }
      const dx = p.tx - p.x, dz = p.tz - p.z, l = Math.hypot(dx, dz), v = c ? d.v : d.v * 0.7; if (l <= v) { p.x = p.tx; p.z = p.tz; if (c && !c.there) { c.there = t; ctx.emit('se_there', c.place, { s: t - c.t0, team: d.id }, { cause: c.ev }); } } else { p.x += (dx / l) * v; p.z += (dz / l) * v; }
    }
    // Vehicle gates: a check of about 70 seconds for each vehicle
    for (const g of VGATES) {
      const G = s.gate[g.id]!, rate = ((h > 4 && h < 21 ? 26 : 7) * (g.id === 'VG-1' ? 1.15 : 0.8)) / 3600, on = ctx.powered(g.id); G.lanes = Math.round(ctx.output(`${g.id}.lanes`, G.q.length > 4 ? 2 : 1)); if (ctx.rng('sec') < rate) G.q.push(t);
      if (t >= G.busy && G.q.length && G.lanes > 0) { const w = t - G.q.shift()!; G.wait += (w - G.wait) * 0.15; G.busy = t + (ctx.range('sec', 45, 95) * (on ? 1 : 1.8)) / G.lanes; G.n++; }
      if (t % 5 === 0) { ctx.setPoint(`${g.id}.vehicles`, G.q.length + (t < G.busy ? 1 : 0)); ctx.setPoint(`${g.id}.wait`, (G.q.length ? Math.max(G.wait, t - G.q[0]!) : G.wait * 0.6) / 60); ctx.alarm(g.id, 'SE_GATE', G.q.length > 8, ctx.supplyEvent(g.id)); }
    }
    if (t % 5) return;
    // Staff doors and the check at the staff entrance. Shifts begin at 5, 13 and 21 o'clock.
    const down = !!ctx.fault('ACS-1', 'access_down') || !ctx.powered('ACS-1'), shift = [5, 13, 21].some((x) => h > x - 0.7 && h < x) ? 1 : 0, come = (shift ? 640 : 110) / 720; s.staff.q = Math.max(0, s.staff.q + come * ctx.range('sec', 0.6, 1.4) - (down ? 1.2 : shift ? 4.6 : 1.8)); s.staff.wait = s.staff.q / (down ? 14 : shift ? 55 : 22); ctx.setPoint('STF-1.queue', s.staff.q); ctx.setPoint('STF-1.wait', s.staff.wait);
    DOORS.forEach((d, i) => { const D = s.doors[d.id]!, rate = [150, 60, 45, 40, 6, 90, 85, 12, 10, 35][i]! * (h > 4 && h < 23 ? 1 : 0.3) * (shift ? 2 : 1), forced = Object.values(s.calls).some((c) => c.place === d.id && !(c.there && t - c.there > 60)); if (D.open > 0) D.open -= 5; if (!down && ctx.rng('sec') < rate / 720) { D.open = 5; D.n++; } if (forced) D.open = 5; D.rate += (rate * (down ? 0.35 : 1) - D.rate) * 0.02; ctx.setPoint(`${d.id}.passes`, D.rate); });
    ctx.alarm('ACS-1', 'SE_SERVER', down, ctx.faultEvent('ACS-1') ?? ctx.supplyEvent('ACS-1')); let cams = 0; for (const c of CAMERAS) { const bad = !!ctx.fault(c.id, 'camera_loss') || !ctx.powered(c.id); if (!bad) cams++; ctx.alarm(c.id, 'SE_CAMERA', bad, ctx.faultEvent(c.id) ?? ctx.supplyEvent(c.id)); }
    ctx.setPoint('SCR-1.cameras', cams); ctx.setPoint('SCR-1.calls', Object.keys(s.calls).length);
    // Trays: the return belt brings them back. When it fails, a person carries them.
    const px = ctx.mod<PaxState>('pax'); for (let i = 0; i < 10; i++) { const id = laneId(i), g = px.g[i < 5 ? 'SEC-W' : 'SEC-E'], v = g.sv[i < 5 ? 4 - i : i - 5]!, broken = ctx.fault(id, 'tray_return'); s.trays[i] = Math.min(60, Math.max(4, s.trays[i]! + (broken ? (v.p ? -0.5 : 0) + 0.16 : 1.5))); ctx.setPoint(`${id}.trays`, s.trays[i]!); ctx.setPoint(`${id}.health`, ctx.fault(id, 'lane_down') ? 0 : broken ? 60 : 97 - i * 0.6); ctx.alarm(id, 'SE_TRAYS', !!broken, ctx.faultEvent(id, 'tray_return')); }
  },
  commands: {
    'sec.look': (ctx, s, c) => { const x = s.calls[String(c.args?.call ?? '')]; if (!x) return { ok: false, reason: 'not_found' }; if (x.seen) return { ok: false, reason: 'already' }; x.seen = ctx.t; ctx.emit('se_look', x.place, undefined, { cause: x.ev }); return { ok: true }; },
    'sec.send': (ctx, s, c) => { const x = s.calls[String(c.args?.call ?? '')]; if (!x) return { ok: false, reason: 'not_found' }; if (x.team) return { ok: false, reason: 'already' }; return send(ctx, s, x) ? { ok: true } : { ok: false, reason: 'none_free' }; },
    'sec.close': (ctx, s, c) => { const x = s.calls[String(c.args?.call ?? '')]; if (!x || (x.kind !== 'item' && x.kind !== 'breach')) return { ok: false, reason: 'not_found' }; if (x.shut) return { ok: false, reason: 'already' }; shut(ctx, x); return { ok: true }; },
    'sec.auto': (_c, s, c) => { s.auto = Boolean(c.args?.on); return { ok: true }; },
  },
  view: (_c, s) => s,
};
function shut(ctx: Ctx, c: SecCall) {
  c.shut = true; ctx.emit('se_shut', c.place, undefined, { cause: c.ev, kind: 'safety' });
  if (c.kind === 'breach' && c.place === 'SZ-S') { c.n = rescreen(ctx); if (c.n) ctx.emit('se_rescreen', c.place, { n: c.n }, { cause: c.ev, kind: 'safety' }); }
}
export { FENCES, SEC_ZONES };
