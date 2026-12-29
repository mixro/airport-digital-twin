import type { Engine } from '@/engine/engine';
import { GONE } from '@/engine/flights';
import { addRec, type Rec, type RecordState } from '@/engine/systems/records';
import type { TrafficState } from '@/engine/systems/traffic';
import type { Args, LoggedCommand, SimEvent, StartConfig } from '@/engine/types';
import { SCENARIO } from './plans';
import type { Act, Figure } from './scenarios';

export interface Extra { type: string; target: string; min: number; severity: number }
export type RunKind = 'student' | 'normal' | 'alone' | 'best';
/** What the student chose before the start. */
export interface RunSpec { id: string; mode: 'auto' | 'guided'; kind: RunKind; extras: Extra[] }
export interface RunState extends RunSpec {
  cfg: StartConfig; // as chosen, before the warm-up time
  t0: number; end: number; next: number; // next step of the plan
  stage: number; over?: number; base: number[]; samples: number[][]; see: number[][]; // each minute: the figures, and the points that the scenario shows
  replay?: LoggedCommand[]; // commands of the student that are played again
}
/** Order of the figures in a sample. */
export const FIGURES: Figure[] = ['delay', 'missed', 'left', 'cancelled', 'diverted', 'safety', 'alarms', 'wait', 'kwh', 'cost'];
/** Teaching prices for one minute of delay, one missed passenger, one bag, one diversion and one cancelled flight. */
export const PRICE = { delay: 100, missed: 300, left: 100, diverted: 10_000, cancelled: 20_000 };
export const fig = (s: number[] | undefined, f: Figure) => s?.[FIGURES.indexOf(f)] ?? 0;

/** The counters of the airport at this moment. */
export function measure(e: Engine): number[] {
  const s = e.state.mods.records as RecordState, r: Rec = s.h.reduce(addRec, s.cur), tr = e.state.mods.traffic as TrafficState;
  // Flights that are late but have not taken off yet count from their planned time.
  let open = 0; for (const f of Object.values(tr.flights)) if (!GONE.includes(f.st)) open += Math.max(0, (f.aobt ?? e.t) - f.std) / 60;
  const delay = r.delay + open, alarms = r.alarms[0] + r.alarms[1] + r.alarms[2] + r.alarms[3];
  return [delay, r.missed, r.left, r.cancelled, r.diverted, r.safety, alarms, Math.max(e.ctx.val('SEC-W.wait'), e.ctx.val('SEC-E.wait')), r.kwh, r.cost];
}
const since = (now: number[], base: number[]): number[] => {
  const o = now.map((v, i) => (FIGURES[i] === 'wait' ? v : v - base[i]!)); // the wait is a value, everything else is a count
  o[9] = o[9]! + Math.max(0, o[0]!) * PRICE.delay + o[1]! * PRICE.missed + o[2]! * PRICE.left + o[3]! * PRICE.cancelled + o[4]! * PRICE.diverted; return o.map((v) => Math.round(v * 10) / 10);
};
/** Result of a run: the last sample, with the longest wait of the whole run. */
export const result = (s: number[][]): number[] => { const l = s[s.length - 1] ?? FIGURES.map(() => 0), w = FIGURES.indexOf('wait'); return l.map((v, i) => (i === w ? Math.max(0, ...s.map((x) => x[w]!)) : v)); };

/** The plan of a run in the order of time. */
export function plan(r: RunSpec): { t: number; a: Act; own: boolean }[] {
  const s = SCENARIO.get(r.id)!; if (r.kind === 'normal') return [];
  const x = r.extras.map((q): Act => [q.min, 'fault.add', q.target, { type: q.type, severity: q.severity }]);
  return [...[...s.acts, ...x].map((a) => ({ t: Math.round(a[0] * 60), a, own: false })), ...(r.kind === 'best' ? s.best.map((a) => ({ t: Math.round(a[0] * 60), a, own: true })) : [])].sort((p, q) => p.t - q.t || Number(p.own) - Number(q.own));
}
export function startRun(e: Engine, spec: RunSpec, cfg: StartConfig): RunState {
  return { ...spec, cfg, t0: e.t, end: e.t + SCENARIO.get(spec.id)!.min * 60, next: 0, stage: 0, base: measure(e), samples: [], see: [] };
}
/** Stage of a time: 0 before the event, 1 start, 2 spread, 3 end of the event. A stage begins 20 seconds after its event, so the first alarms are already there. */
const LAG = 20;
export const stageAt = (r: { id: string; t0: number }, t: number) => SCENARIO.get(r.id)!.stages.filter((m) => t >= r.t0 + m * 60 + LAG).length;
export const stageTime = (r: { id: string; t0: number; end: number }, k: number) => (k < 1 ? r.t0 : k > 3 ? r.end : r.t0 + SCENARIO.get(r.id)!.stages[k - 1]! * 60 + LAG);

/** Runs before each step of the engine: starts the events of the plan and plays old commands again. */
export function before(e: Engine, r: RunState, list: ReturnType<typeof plan>) {
  if (r.over) return; const { ctx } = e;
  while (r.next < list.length && r.t0 + list[r.next]!.t <= e.t) {
    const { a: [, type, target, args], own } = list[r.next++]!, to = typeof target === 'function' ? target(ctx) : target, x = typeof args === 'function' ? args(ctx) : args;
    if (typeof target === 'function' && !to) continue; const all: Args = { ...x, sc: own ? 2 : 1 };
    e.commandNow({ type, role: 'admin', ...(to ? { target: to } : {}), args: all });
  }
  while (r.replay?.length && r.replay[0]!.t <= e.t) { const { type, role, target, args } = r.replay.shift()!; e.commandNow({ type, role, ...(target ? { target } : {}), ...(args ? { args } : {}) }); }
  if (r.replay && !r.replay.length) delete r.replay;
}
const sample = (e: Engine, r: RunState) => { r.samples.push(since(measure(e), r.base)); r.see.push(SCENARIO.get(r.id)!.see.map((p) => Math.round(e.ctx.val(p) * 100) / 100)); };
/** Runs after each step. Returns true when a new stage or the end begins. */
export function after(e: Engine, r: RunState): boolean {
  if (r.over) return false;
  if ((e.t - r.t0) % 60 === 0) sample(e, r);
  if (e.t >= r.end) { finish(e, r); return true; }
  const k = stageAt(r, e.t); if (k !== r.stage) { r.stage = k; return true; } return false;
}
export function finish(e: Engine, r: RunState) { if (r.over) return; r.over = e.t; r.end = e.t; if ((e.t - r.t0) % 60) sample(e, r); delete r.replay; }
/** After a jump back in time. */
export function rewound(e: Engine, r: RunState, list: ReturnType<typeof plan>, again: LoggedCommand[] | undefined) {
  delete r.over; r.end = r.t0 + SCENARIO.get(r.id)!.min * 60; r.next = list.findIndex((x) => r.t0 + x.t >= e.t); if (r.next < 0) r.next = list.length; r.stage = stageAt(r, e.t); { const n = Math.floor((e.t - r.t0) / 60); r.samples = r.samples.slice(0, n); r.see = r.see.slice(0, n); } delete r.replay; if (again?.length) r.replay = again;
}

// ---------------------------------------------------------------- debrief
export interface Reaction { type: string; target: string; t: number; alarm?: number; ack?: number; act?: number; clear?: number }
export interface Mine { t: number; cmd: string; target?: string; ok: boolean }
export interface Advice { min: number; cmd: string; target?: string; done?: number }
export interface Debrief { story: SimEvent[]; react: Reaction[]; mine: Mine[]; advice: Advice[]; first?: number }
const NOISE = new Set(['command', 'refused', 'sim_start', 'weather']);
export function debrief(e: Engine, r: RunState): Debrief {
  const ev = e.state.events.filter((x) => x.t >= r.t0 && x.t <= r.end), s = SCENARIO.get(r.id)!, own = (x: SimEvent) => x.data?.sc === undefined;
  const refused = new Set(ev.filter((x) => x.type === 'refused').map((x) => x.cause));
  const mine = ev.filter((x) => x.type === 'command' && own(x)).map((x): Mine => ({ t: x.t, cmd: String(x.data?.cmd), ...(x.asset ? { target: x.asset } : {}), ok: !refused.has(x.id) }));
  const react = ev.filter((x) => x.type === 'fault' && !x.data?.hidden).map((x): Reaction => {
    const type = String(x.data?.type), target = x.asset!, o: Reaction = { type, target, t: x.t }, root = new Map(ev.filter((y) => y.id >= x.id).map((y) => [y.id, y]));
    const from = (y: SimEvent) => { let c: SimEvent | undefined = y; for (let n = 0; c && n < 30; n++) { if (c.id === x.id) return true; c = c.cause ? root.get(c.cause) : undefined; } return false; };
    const al = ev.find((y) => y.type === 'alarm_on' && y.t >= x.t && from(y)); if (al) o.alarm = al.t;
    const ack = al && mine.find((m) => m.cmd === 'alarm.ack' && m.t >= al.t); if (ack) o.ack = ack.t;
    const act = mine.find((m) => m.ok && !m.cmd.startsWith('alarm.') && m.t >= x.t && !['fault.add', 'weather.set'].includes(m.cmd)); if (act) o.act = act.t;
    const clear = ev.find((y) => y.type === 'repaired' && y.asset === target && y.data?.type === type && y.t > x.t); if (clear) o.clear = clear.t; return o;
  });
  const advice = s.best.map(([min, cmd, target]): Advice => { const to = typeof target === 'string' ? target : undefined, hit = mine.find((m) => m.ok && m.cmd === cmd && (!to || m.target === to)); return { min, cmd, ...(to ? { target: to } : {}), ...(hit ? { done: hit.t } : {}) }; });
  // The story: safety events, faults and the first alarm of each kind.
  const seen = new Set<string>(), story = ev.filter((x) => { if (NOISE.has(x.type) || (x.data?.hidden && x.type === 'fault')) return false; const k = `${x.type}/${x.kind === 'safety' ? x.asset : ''}/${String(x.data?.code ?? x.data?.type ?? x.data?.reason ?? '')}`; if (!['fault', 'alarm', 'safety'].includes(x.kind) && x.type !== 'repaired') return false; if (x.type === 'alarm_clear' || seen.has(k)) return false; seen.add(k); return true; }).slice(0, 40);
  return { story, react, mine, advice };
}
