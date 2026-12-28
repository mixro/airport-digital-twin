import { Engine, STATE_VERSION } from '@/engine/engine';
import type { StartConfig } from '@/engine/types';
import { REGISTRY } from '@/seed/registry';
import { MODULES } from '@/engine/modules';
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
  constructor(cfg: StartConfig) { this.engine = this.fresh(cfg); }

  private fresh(cfg: StartConfig) { const e = createEngine(cfg); e.run(WARMUP); this.lastEvent = 0; this.resetEvents = true; return e; }

  /** Runs the steps that belong to `wallMs`. If the computer is too slow, the twin runs slower and says so. */
  tick(wallMs: number, budgetMs = 40, now: () => number = () => performance.now()): boolean {
    if (this.speed === 0) return false;
    this.debt += (wallMs / 1000) * this.speed;
    const t0 = now();
    let n = 0;
    while (this.debt >= 1) {
      this.engine.step(); this.debt -= 1; n++;
      if (now() - t0 > budgetMs) { this.debt = Math.min(this.debt, 1); break; }
    }
    this.ran += n; this.ranWall += wallMs;
    if (this.ranWall > 1500) { this.realSpeed = this.ran / (this.ranWall / 1000); this.ran = 0; this.ranWall = 0; }
    return n > 0;
  }

  control(c: Control): boolean {
    switch (c.op) {
      case 'speed': this.speed = c.speed; this.debt = 0; this.ran = 0; this.ranWall = 0; this.realSpeed = c.speed; return true;
      case 'step': this.engine.run(c.seconds); return true;
      case 'reset': this.engine = this.fresh(c.cfg); return true;
      case 'rewind': { const ok = this.engine.rewind(c.t); if (ok) { this.lastEvent = 0; this.resetEvents = true; } return ok; }
      case 'import': return this.restore(c.json);
    }
  }
  save(build = ''): string { return JSON.stringify({ v: STATE_VERSION, build, state: this.engine.state }); }
  restore(json: string, build?: string): boolean {
    try {
      const d = JSON.parse(json) as { v: number; build: string; state: { cfg: StartConfig } };
      if (d.v !== STATE_VERSION || (build !== undefined && d.build !== build)) return false;
      const e = new Engine(REGISTRY, MODULES, d.state.cfg);
      e.load(JSON.stringify(d.state));
      this.engine = e; this.lastEvent = 0; this.resetEvents = true;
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
      case 'mod': return e.modules.find((m) => m.id === q.mod)?.query?.(e.ctx, e.state.mods[q.mod], q.name, q.arg) ?? null;
    }
  }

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
    this.resetEvents = false;
    return snap;
  }
}
