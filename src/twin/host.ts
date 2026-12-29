import { Engine, STATE_VERSION } from '@/engine/engine';
import type { Command, CommandResult, StartConfig } from '@/engine/types';
import { REGISTRY } from '@/seed/registry';
import { MODULES } from '@/engine/modules';
import { after, before, debrief, finish, plan, rewound, startRun, stageTime, type RunState } from '@/learn/run';
import type { Control, Query, TrendData, TwinSnapshot } from './protocol';

/** Seconds that run before the student sees the airport, so that lists and trends are not empty. */
export const WARMUP = 1800;
export function createEngine(cfg: StartConfig): Engine {
  const e = new Engine(REGISTRY, MODULES, { ...cfg, startLocalHour: cfg.startLocalHour - WARMUP / 3600 });
  return e;
}

/** Drives an engine against the clock on the wall. It runs in the worker, and tests can use it directly. */
export class Host {
  engine: Engine;
  speed = 1;
  private debt = 0;
  private realSpeed = 1;
  private lastEvent = 0;
  private resetEvents = true;
  private ran = 0;
  private ranWall = 0;
  run?: RunState;
  private plan: ReturnType<typeof plan> = [];
  private jump?: number; // time that `next stage` wants to reach
  private want = 1; // speed after a jump or a stop
  constructor(cfg: StartConfig) { this.engine = this.fresh(cfg); }

  private fresh(cfg: StartConfig) { const e = createEngine(cfg); e.run(WARMUP); this.lastEvent = 0; this.resetEvents = true; return e; }

  /** One second of the twin, with the events of the scenario. Returns true when the clock must stop. */
  one(): boolean {
    const r = this.run; if (r) before(this.engine, r, this.plan);
    this.engine.step(); if (!r || !after(this.engine, r)) return false;
    if (r.over || r.mode === 'guided') { if (this.speed) this.want = this.speed; this.speed = 0; this.jump = undefined; return true; } return false;
  }
  /** Runs the steps that belong to `wallMs`. If the computer is too slow, the twin runs slower and says so. */
  tick(wallMs: number, budgetMs = 40, now: () => number = () => performance.now()): boolean {
    if (this.jump !== undefined) { // run as fast as the computer can
      const t0 = now(); while (this.jump !== undefined && this.engine.t < this.jump && now() - t0 < budgetMs + 5) if (this.one()) return true;
      if (this.jump !== undefined && this.engine.t >= this.jump) this.jump = undefined; this.debt = 0; return true;
    }
    if (this.speed === 0) return false;
    this.debt += (wallMs / 1000) * this.speed;
    const t0 = now();
    let n = 0;
    while (this.debt >= 1) {
      this.debt -= 1; n++; if (this.one()) { this.debt = 0; break; }
      if (now() - t0 > budgetMs) { this.debt = Math.min(this.debt, 1); break; }
    }
    this.ran += n; this.ranWall += wallMs;
    if (this.ranWall > 1500) { this.realSpeed = this.ran / (this.ranWall / 1000); this.ran = 0; this.ranWall = 0; }
    return n > 0;
  }

  control(c: Control): boolean {
    switch (c.op) {
      case 'speed': this.jump = undefined; this.speed = c.speed; this.debt = 0; this.ran = 0; this.ranWall = 0; this.realSpeed = c.speed; return true;
      case 'step': for (let i = 0; i < c.seconds; i++) if (this.one()) break; return true;
      case 'reset': this.engine = this.fresh(c.cfg); this.run = undefined; this.jump = undefined; return true;
      case 'run': this.engine = this.fresh({ ...c.cfg, scenario: c.spec.id }); this.run = startRun(this.engine, c.spec, c.cfg); this.plan = plan(c.spec); this.jump = undefined; this.speed = c.speed; this.want = c.speed || 1; this.debt = 0; return true;
      case 'next': { const r = this.run; if (!r || r.over) return false; this.jump = stageTime(r, r.stage + 1); if (this.speed) this.want = this.speed; if (r.mode === 'auto' && !this.speed) this.speed = this.want; return true; }
      case 'finish': if (!this.run || this.run.over) return false; finish(this.engine, this.run); this.speed = 0; this.jump = undefined; return true;
      case 'leave': this.run = undefined; this.jump = undefined; return true;
      case 'mode': if (!this.run) return false; this.run.mode = c.mode; return true;
      case 'rewind': { const old = c.again ? this.engine.log.filter((x) => x.t >= c.t && x.args?.sc === undefined).map((x) => ({ ...x })) : undefined, ok = this.engine.rewind(c.t); if (ok) { this.jump = undefined; this.speed = 0;
        if (this.run) { if (this.engine.t < this.run.t0) this.run = undefined; else rewound(this.engine, this.run, this.plan, old); } this.lastEvent = 0; this.resetEvents = true; } return ok; }
      case 'import': return this.restore(c.json);
    }
  }
  save(build = ''): string { return JSON.stringify({ v: STATE_VERSION, build, state: this.engine.state, run: this.run }); }
  restore(json: string, build?: string): boolean {
    try {
      const d = JSON.parse(json) as { v: number; build: string; state: { cfg: StartConfig }; run?: RunState };
      if (d.v !== STATE_VERSION || (build !== undefined && d.build !== build)) return false;
      const e = new Engine(REGISTRY, MODULES, d.state.cfg);
      e.load(JSON.stringify(d.state));
      this.engine = e; this.run = d.run; this.plan = d.run ? plan(d.run) : []; this.jump = undefined; if (d.run) this.speed = 0; this.lastEvent = 0; this.resetEvents = true;
      return true;
    } catch { return false; }
  }

  query(q: Query): unknown {
    const e = this.engine;
    switch (q.q) {
      case 'trend': {
        const out: TrendData = {};
        for (const id of q.ids) {
          const tr = e.trends.get(id);
          if (!tr) { out[id] = { t: [], v: [] }; continue; }
          const i = q.from === undefined ? 0 : Math.max(0, tr.t.findIndex((x) => x >= q.from!));
          out[id] = { t: tr.t.slice(i), v: tr.v.slice(i) };
        }
        return out;
      }
      case 'chain': return e.ctx.chain(q.id);
      case 'events': return e.state.events.filter((x) => (!q.asset || x.asset === q.asset) && (!q.kind || x.kind === q.kind)).slice(-q.limit);
      case 'export': return this.save();
      case 'run': return this.run ? { samples: this.run.samples, see: this.run.see, debrief: debrief(e, this.run), end: this.run.over ?? e.t } : null;
      case 'mod': return e.modules.find((m) => m.id === q.mod)?.query?.(e.ctx, e.state.mods[q.mod], q.name, q.arg) ?? null;
    }
  }

  /** A command of the student. During a replay it takes over from the old commands. */
  command(c: Command): CommandResult { if (this.run?.replay) delete this.run.replay; return this.engine.commandNow(c); }

  snapshot(): TwinSnapshot {
    const s = this.engine.state;
    const visible = (type: string, hidden: unknown) => !((type === 'fault' || type === 'repaired') && hidden);
    const ev = [];
    for (let i = s.events.length - 1; i >= 0 && s.events[i]!.id > this.lastEvent && ev.length < 600; i--) {
      const e = s.events[i]!;
      if (visible(e.type, e.data?.hidden)) ev.push(e);
    }
    ev.reverse();
    this.lastEvent = s.events[s.events.length - 1]?.id ?? 0;
    const snap: TwinSnapshot = {
      t: s.t, speed: this.speed, realSpeed: this.speed === 0 ? 0 : this.realSpeed, cfg: s.cfg,
      alarms: Object.values(s.alarms), faults: s.faults.filter((f) => !f.hidden), hiddenFaults: s.faults.filter((f) => f.hidden).length,
      points: s.points, ctl: s.ctl, supply: s.supply, newEvents: ev, resetEvents: this.resetEvents, mods: this.engine.view(),
      snapTimes: this.engine.snapshots.map((x) => x.t),
    };
    if (this.run) { const { cfg, id, mode, kind, extras, t0, end, next, stage, over, samples, replay } = this.run; snap.run = { cfg, id, mode, kind, extras, t0, end, next, stage, ...(over === undefined ? {} : { over }), replaying: !!replay, now: samples[samples.length - 1] ?? [], jump: this.jump !== undefined }; }
    this.resetEvents = false;
    return snap;
  }
}
