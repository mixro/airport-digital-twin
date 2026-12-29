import type { Ctx, Module } from '../context';
import type { FaultState } from '../types';
import { hashSeed } from '../rng';
import { localHour } from '../time';
import { NO_REPAIR, PARTS, PLAN, REPAIR, SKILL, TECHS, WORKSHOP } from '@/seed/maint';

/** wait → way → isolate → work → test → done. The order never changes: no work before the isolation is proved. */
export type WorkStep = 'wait' | 'part' | 'way' | 'isolate' | 'work' | 'test' | 'done';
export interface WorkOrder { id: number; asset: string; kind: 'repair' | 'plan'; t0: number; st: WorkStep; t1: number; tech?: string; part?: string; min: number; ev: number; found?: string[]; end?: number; prio: number; by: string }
export interface MaintState { wo: WorkOrder[]; n: number; auto: boolean; parts: Record<string, number>; order: { part: string; n: number; t: number }[]; h: Record<string, number>; c: { done: number; plan: number; used: number }; seen: Record<string, number> }

export const PLANNED = (ctx: Pick<Ctx, 'reg'>) => [...ctx.reg.assets.values()].filter((a) => PLAN[a.kind]);
const isOpen = (w: WorkOrder) => w.st !== 'done';
const live = (ctx: Ctx, id: string) => ctx.state.faults.filter((f) => f.active && f.target === id && !f.work);
const next: Record<WorkStep, WorkStep> = { wait: 'way', part: 'way', way: 'isolate', isolate: 'work', work: 'test', test: 'done', done: 'done' };

function add(ctx: Ctx, s: MaintState, id: string, kind: WorkOrder['kind'], by: string, cause?: number): boolean {
  if (s.wo.some((w) => isOpen(w) && w.asset === id)) return false;
  const a = ctx.asset(id), F = live(ctx, id).filter((f) => !NO_REPAIR.has(f.type)), D = kind === 'plan' ? PLAN[a.kind]! : F.map((f) => REPAIR[f.type] ?? { min: 25 }).sort((x, y) => y.min - x.min)[0] ?? { min: 15 };
  const prio = Math.min(4, ...Object.values(ctx.state.alarms).filter((x) => x.active && x.asset === id).map((x) => x.prio)), ev = ctx.emit('wo_new', id, { kind }, cause === undefined ? {} : { cause });
  s.wo.push({ id: s.n++, asset: id, kind, t0: ctx.t, st: 'wait', t1: 0, min: D.min, ev, prio: kind === 'plan' ? 5 : prio, by, ...(D.part ? { part: D.part } : {}) });
  return true;
}
function finish(ctx: Ctx, s: MaintState, w: WorkOrder) {
  const say = { cause: w.ev };
  if (w.kind === 'plan') { s.h[w.asset] = 0; ctx.state.faults = ctx.state.faults.filter((f) => !(f.work && f.target === w.asset)); s.c.plan++; ctx.emit('wo_plan', w.asset, undefined, say); }
  else {
    const F = live(ctx, w.asset).filter((f) => !NO_REPAIR.has(f.type)); w.found = F.map((f) => f.type);
    for (const f of F) { ctx.endFault(w.asset, f.type); ctx.emit('repaired', w.asset, { type: f.type, hidden: f.hidden }, say); }
    if (!F.length) ctx.emit('wo_none', w.asset, undefined, say);
  }
  w.st = 'done'; w.end = ctx.t; s.c.done++;
}
export const maint: Module<MaintState> = {
  id: 'maint',
  init: (ctx) => ({
    wo: [], n: 1, auto: false, parts: Object.fromEntries(Object.entries(PARTS).map(([k, p]) => [k, p.start])), order: [], c: { done: 0, plan: 0, used: 0 }, seen: {},
    h: Object.fromEntries(PLANNED(ctx).map((a) => [a.id, Math.round(PLAN[a.kind]!.every * (0.15 + (((hashSeed(ctx.state.cfg.seed, `hours-${a.id}`) >>> 0) % 1000) / 1000) * 0.8))])),
  }),
  slow(ctx, s, dt) {
    const t = ctx.t, h = localHour(t), team = TECHS.filter((x) => x.night || (h >= 6 && h < 22)), busy = new Set(s.wo.filter((w) => isOpen(w) && w.tech).map((w) => w.tech));
    for (const id in s.h) if ((ctx.state.draw[id] ?? 0) > 1) s.h[id]! += dt / 3600;
    // Parts that were ordered arrive. The store orders again when the shelf is low.
    for (const o of s.order.filter((x) => x.t <= t)) { s.parts[o.part] = (s.parts[o.part] ?? 0) + o.n; ctx.emit('wo_part', 'PRT-1', { part: o.part, n: o.n }); } s.order = s.order.filter((x) => x.t > t);
    for (const [k, p] of Object.entries(PARTS)) if (s.parts[k]! < p.min && !s.order.some((o) => o.part === k)) s.order.push({ part: k, n: p.start, t: t + p.lead * 3600 });
    // Automatic work orders: one minute after the alarm
    if (s.auto) for (const f of ctx.state.faults) if (f.active && !f.hidden && !f.work && !NO_REPAIR.has(f.type) && t - f.start > 60 && t - f.start < 7200 && s.seen[f.id] === undefined) { s.seen[f.id] = 1; add(ctx, s, f.target, 'repair', 'auto', f.ev); }
    for (const w of [...s.wo].sort((a, b) => a.prio - b.prio || a.id - b.id)) {
      if (!isOpen(w)) continue;
      if (w.st === 'wait' || w.st === 'part') {
        if (w.part && !s.parts[w.part]) { w.st = 'part'; continue; } w.st = 'wait';
        const skill = SKILL[ctx.asset(w.asset).system] ?? 'me', free = team.filter((x) => !busy.has(x.id)), T = free.find((x) => x.skill === skill) ?? (w.prio <= 2 && !team.some((x) => x.skill === skill) ? free[0] : undefined); if (!T) continue;
        const p = ctx.asset(w.asset).pos; w.tech = T.id; busy.add(T.id); if (w.part) { s.parts[w.part]!--; s.c.used++; }
        w.st = 'way'; w.t1 = t + 180 + Math.round(Math.hypot(p[0] - WORKSHOP[0], p[2] - WORKSHOP[1]) / 6); ctx.emit('wo_go', w.asset, { tech: T.id }, { cause: w.ev }); continue;
      }
      if (t < w.t1) continue;
      w.st = next[w.st];
      if (w.st === 'isolate') w.t1 = t + 150;
      else if (w.st === 'work') {
        w.t1 = t + w.min * 60; ctx.emit('wo_safe', w.asset, undefined, { cause: w.ev });
        if (w.kind === 'plan') { const f: FaultState = { id: ctx.state.nextFault++, type: PLAN[ctx.asset(w.asset).kind]!.fault, target: w.asset, start: t, severity: 1, active: true, hidden: false, quiet: true, work: true, ev: w.ev }; ctx.state.faults.push(f); }
      } else if (w.st === 'test') w.t1 = t + 180;
      else finish(ctx, s, w);
    }
    const old = s.wo.filter((w) => !isOpen(w)); if (old.length > 60) s.wo = s.wo.filter((w) => isOpen(w) || old.indexOf(w) >= old.length - 60);
    ctx.setPoint('WSH-1.openjobs', s.wo.filter(isOpen).length); ctx.setPoint('WSH-1.techfree', team.length - busy.size); ctx.setPoint('PRT-1.partlow', Object.entries(PARTS).filter(([k, p]) => s.parts[k]! < p.min).length);
    ctx.alarm('PRT-1', 'MT_PART', s.wo.some((w) => w.st === 'part'));
  },
  commands: {
    'wo.new': (ctx, s, c) => {
      const a = ctx.reg.assets.get(c.target ?? ''), plan = c.args?.plan === true; if (!a) return { ok: false, reason: 'not_found' };
      if (plan && !PLAN[a.kind]) return { ok: false, reason: 'not_found' };
      if (!plan) { const F = live(ctx, a.id); if (F.length && F.every((f) => NO_REPAIR.has(f.type) && !f.hidden)) return { ok: false, reason: 'no_tech' }; }
      return add(ctx, s, a.id, plan ? 'plan' : 'repair', c.role, ctx.cause) ? { ok: true } : { ok: false, reason: 'already' };
    },
    'wo.cancel': (_c, s, c) => { const w = s.wo.find((x) => x.id === Number(c.args?.id)); if (!w || !['wait', 'part', 'way'].includes(w.st)) return { ok: false, reason: 'not_now' }; if (w.part && w.st === 'way') s.parts[w.part]!++; s.wo = s.wo.filter((x) => x !== w); return { ok: true }; },
    'wo.auto': (_c, s, c) => { s.auto = Boolean(c.args?.on); return { ok: true }; },
    'part.order': (ctx, s, c) => { const k = String(c.args?.part ?? ''), p = PARTS[k]; if (!p) return { ok: false, reason: 'not_found' }; if (s.order.some((o) => o.part === k)) return { ok: false, reason: 'already' }; s.order.push({ part: k, n: p.start, t: ctx.t + p.lead * 3600 }); return { ok: true }; },
  },
  view: (_c, s) => ({ ...s, seen: {} }),
};
