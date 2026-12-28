import type { Command, CommandResult, EngineState, LoggedCommand, PointDef, StartConfig } from './types';
import { Ctx, type Module, type Registry } from './context';
import { startTime } from './time';

export const STATE_VERSION = 1;
const SNAP_EVERY = 300;
const TREND_EVERY = 30;

export interface Snapshot { t: number; json: string; commands: number }

/** Fixed one-second steps. The caller decides how many steps to run; the result never depends on that. */
export class Engine {
  readonly ctx: Ctx;
  readonly log: LoggedCommand[] = [];
  readonly snapshots: Snapshot[] = [];
  readonly trends = new Map<string, { t: number[]; v: number[] }>();
  private queue: LoggedCommand[] = [];
  private nextCmd = 1;
  private trendPoints: PointDef[];
  recording = true;
  private readonly reg: Registry;
  readonly modules: Module[];

  constructor(reg: Registry, modules: Module[], cfg: StartConfig) {
    this.reg = reg;
    this.modules = modules;
    const state: EngineState = {
      version: STATE_VERSION, t: startTime(cfg), cfg, nextEvent: 1, nextFault: 1, rng: {}, events: [], alarms: {}, alarmTimers: {},
      faults: [], points: {}, ctl: {}, supply: {}, dark: {}, draw: {}, mods: {},
    };
    this.ctx = new Ctx(reg, state);
    this.trendPoints = [...reg.points.values()].filter((p) => p.trend);
    this.ctx.emit('sim_start', undefined, { seed: cfg.seed });
    for (const m of modules) state.mods[m.id] = m.init(this.ctx);
  }

  get state() { return this.ctx.state; }
  get t() { return this.ctx.state.t; }

  /** Commands take effect at the start of the next step, in the order they arrive. */
  command(cmd: Command): number {
    const c: LoggedCommand = { ...cmd, t: this.t, id: this.nextCmd++ };
    this.queue.push(c);
    return c.id;
  }
  /** Runs one command between two steps and returns the answer. The result is the same as with command(). */
  commandNow(cmd: Command): CommandResult {
    const c: LoggedCommand = { ...cmd, t: this.t, id: this.nextCmd++ };
    return this.apply(c);
  }

  private apply(c: LoggedCommand): CommandResult {
    const { ctx } = this;
    this.log.push(c);
    const allowed = this.reg.permissions[c.type];
    if (!allowed) return this.refuse(c, 'unknown_command');
    if (!allowed.includes(c.role)) return this.refuse(c, 'role');
    const ev = ctx.emit('command', c.target, { ...c.args, cmd: c.type, role: c.role }, { kind: 'command' });
    const res = ctx.withCause(ev, () => {
      const core = CORE[c.type];
      if (core) return core(ctx, c);
      for (const m of this.modules) {
        const h = m.commands?.[c.type];
        if (h) return h(ctx, ctx.state.mods[m.id], c) ?? { ok: true };
      }
      return { ok: false, reason: 'unknown_command' };
    });
    if (!res.ok) ctx.emit('refused', c.target, { cmd: c.type, reason: res.reason ?? '' }, { cause: ev, kind: 'command' });
    const out = { ...res, event: ev };
    return out;
  }
  private refuse(c: LoggedCommand, reason: string): CommandResult {
    const event = this.ctx.emit('refused', c.target, { cmd: c.type, reason, role: c.role }, { kind: 'command' });
    return { ok: false, reason, event };
  }

  step() {
    const { ctx } = this;
    const s = ctx.state;
    if (this.recording && s.t % SNAP_EVERY === 0) this.snapshot();
    if (this.queue.length) { const q = this.queue; this.queue = []; for (const c of q) this.apply(c); }
    s.t += 1;
    ctx.cause = undefined;
    this.startFaults();
    for (const m of this.modules) { if (m.step) m.step(ctx, s.mods[m.id]); ctx.cause = undefined; }
    if (s.t % 5 === 0) for (const m of this.modules) { if (m.slow) m.slow(ctx, s.mods[m.id], 5); ctx.cause = undefined; }
    if (s.t % 10 === 0) this.alarmHousekeeping();
    if (s.t % TREND_EVERY === 0) this.sample();
  }
  run(steps: number) { for (let i = 0; i < steps; i++) this.step(); }

  private startFaults() {
    for (const f of this.state.faults) {
      if (!f.active && f.ev === undefined && f.start <= this.t) {
        f.active = true;
        f.ev = this.ctx.emit('fault', f.target, { type: f.type, hidden: f.hidden }, { kind: 'fault', cause: 0 });
      }
    }
  }
  private alarmHousekeeping() {
    const { ctx } = this;
    for (const a of Object.values(ctx.state.alarms)) {
      if (a.shelvedUntil !== undefined && a.shelvedUntil <= ctx.t) { a.shelvedUntil = undefined; ctx.emit('unshelved', a.asset, { code: a.code }, { cause: a.ev, kind: 'alarm' }); }
    }
  }
  private sample() {
    for (const p of this.trendPoints) {
      const v = this.state.points[p.id];
      if (!v) continue;
      let tr = this.trends.get(p.id);
      if (!tr) this.trends.set(p.id, (tr = { t: [], v: [] }));
      tr.t.push(this.t); tr.v.push(v.v);
      if (tr.t.length > 3000) { tr.t.splice(0, 200); tr.v.splice(0, 200); }
    }
  }

  // Recorder
  snapshot() {
    const last = this.snapshots[this.snapshots.length - 1];
    if (last && last.t >= this.t) return;
    // The event log only grows, so a snapshot does not repeat it. It keeps the number of the next event.
    this.snapshots.push({ t: this.t, json: JSON.stringify({ ...this.state, events: [] }), commands: this.log.length });
    // Keep five-minute steps for two hours and thirty-minute steps before that, for 24 hours.
    const keep = this.snapshots.filter((s) => this.t - s.t <= 7200 || (s.t % 1800 === 0 && this.t - s.t <= 86400));
    if (keep.length !== this.snapshots.length) this.snapshots.splice(0, this.snapshots.length, ...keep);
  }
  /** Goes back to an earlier second: loads the snapshot before it and runs the same commands again. */
  rewind(t: number, replay = true): boolean {
    let snap: Snapshot | undefined;
    for (const s of this.snapshots) if (s.t <= t) snap = s;
    if (!snap) return false;
    const later = this.log.slice(snap.commands).filter((c) => c.t < t);
    const events = this.state.events;
    this.load(snap.json);
    this.state.events = events.filter((e) => e.id < this.state.nextEvent);
    this.ctx.reindex();
    this.log.length = snap.commands;
    this.snapshots.splice(0, this.snapshots.length, ...this.snapshots.filter((s) => s.t <= snap.t));
    for (const tr of this.trends.values()) { const i = tr.t.findIndex((x) => x > snap.t); if (i >= 0) { tr.t.length = i; tr.v.length = i; } }
    if (replay) {
      let i = 0;
      while (this.t < t) {
        while (i < later.length && later[i]!.t <= this.t) this.queue.push(later[i++]!);
        this.step();
      }
    }
    return true;
  }
  load(json: string) {
    this.ctx.state = JSON.parse(json) as EngineState;
    this.ctx.reindex();
    this.queue = [];
  }

  view(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const m of this.modules) if (m.view) out[m.id] = m.view(this.ctx, this.state.mods[m.id]);
    return out;
  }
}

/** Commands that belong to no single system. */
const CORE: Record<string, (ctx: Ctx, c: Command) => CommandResult> = {
  'alarm.ack': (ctx, c) => {
    const key = c.target ?? '';
    const list = key === '*' ? Object.values(ctx.state.alarms) : [ctx.state.alarms[key]];
    for (const a of list) {
      if (!a) return { ok: false, reason: 'not_found' };
      if (!a.acked) { a.acked = true; a.ackBy = c.role; }
      if (!a.active) delete ctx.state.alarms[a.key];
    }
    return { ok: true };
  },
  'alarm.comment': (ctx, c) => {
    const a = ctx.state.alarms[c.target ?? ''];
    if (!a) return { ok: false, reason: 'not_found' };
    a.comment = String(c.args?.text ?? '').slice(0, 200);
    return { ok: true };
  },
  'alarm.shelve': (ctx, c) => {
    const a = ctx.state.alarms[c.target ?? ''];
    if (!a) return { ok: false, reason: 'not_found' };
    if (a.prio === 1) return { ok: false, reason: 'critical_no_shelve' };
    a.shelvedUntil = ctx.t + Math.min(60, Math.max(1, Number(c.args?.minutes ?? 15))) * 60;
    return { ok: true };
  },
  'ctl.mode': (ctx, c) => {
    const ctl = ctx.state.ctl[c.target ?? ''];
    if (!ctl) return { ok: false, reason: 'not_found' };
    ctl.mode = c.args?.mode === 'manual' ? 'manual' : 'auto';
    ctl.by = ctx.cause;
    return { ok: true };
  },
  'ctl.out': (ctx, c) => {
    const ctl = ctx.state.ctl[c.target ?? ''];
    if (!ctl) return { ok: false, reason: 'not_found' };
    if (ctl.mode !== 'manual') return { ok: false, reason: 'in_auto' };
    ctl.out = Number(c.args?.value ?? 0);
    ctl.by = ctx.cause;
    return { ok: true };
  },
  'ctl.sp': (ctx, c) => {
    const ctl = ctx.state.ctl[c.target ?? ''];
    if (!ctl || ctl.sp === undefined) return { ok: false, reason: 'not_found' };
    ctl.sp = Number(c.args?.value ?? ctl.sp);
    ctl.by = ctx.cause;
    return { ok: true };
  },
  'fault.add': (ctx, c) => {
    const type = String(c.args?.type ?? '');
    const def = ctx.reg.faults.get(type);
    const asset = ctx.reg.assets.get(c.target ?? '');
    if (!def || !asset || !def.kinds.includes(asset.kind)) return { ok: false, reason: 'not_found' };
    if (ctx.state.faults.some((f) => f.active && f.type === type && f.target === asset.id)) return { ok: false, reason: 'already' };
    ctx.state.faults.push({
      id: ctx.state.nextFault++, type, target: asset.id, start: ctx.t + Number(c.args?.delay ?? 0),
      severity: Math.min(1, Math.max(0.05, Number(c.args?.severity ?? 1))), active: false, hidden: Boolean(c.args?.hidden), quiet: Boolean(c.args?.quiet),
    });
    return { ok: true };
  },
  'fault.clear': (ctx, c) => {
    const type = c.args?.type;
    const hit = ctx.state.faults.filter((f) => (c.target === '*' || f.target === c.target) && (!type || f.type === type));
    if (!hit.length) return { ok: false, reason: 'not_found' };
    ctx.state.faults = ctx.state.faults.filter((f) => !hit.includes(f));
    for (const f of hit) if (f.active) ctx.emit('repaired', f.target, { type: f.type });
    return { ok: true };
  },
};
