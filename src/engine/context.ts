import type { Args, AssetDef, Command, CommandResult, EngineState, LoopParams, PointDef, Priority, Quality, Role, SimEvent } from './types';
import { hashSeed, nextRandom } from './rng';

export interface AlarmDef { code: string; prio: Priority; system: string; delay?: number; hold?: number } // hold: seconds without the condition before the alarm ends, so that it does not flicker
export interface FaultDef { type: string; system: string; kinds: string[]; alarm?: string; severity?: boolean }

/** Static registries. They come from seed files and never change during a run. */
export interface Registry {
  assets: Map<string, AssetDef>;
  points: Map<string, PointDef>;
  alarms: Map<string, AlarmDef>;
  faults: Map<string, FaultDef>;
  permissions: Record<string, readonly Role[]>;
}

export interface Module<S = unknown> {
  id: string;
  init(ctx: Ctx): S;
  /** Every simulated second. */
  step?(ctx: Ctx, s: S): void;
  /** Every five simulated seconds, with dt = 5. */
  slow?(ctx: Ctx, s: S, dt: number): void;
  commands?: Record<string, (ctx: Ctx, s: S, cmd: Command) => CommandResult | void>;
  /** Small copy for the screens. */
  view?(ctx: Ctx, s: S): unknown;
  /** Details that a screen asks for, such as one bag or all people. */
  query?(ctx: Ctx, s: S, name: string, arg?: string | number): unknown;
}

const MAX_EVENTS = 30_000;

/** The services that every module uses. It holds no state of its own except the current cause. */
export class Ctx {
  cause: number | undefined;
  readonly reg: Registry;
  state: EngineState;
  private byId = new Map<number, SimEvent>();
  constructor(reg: Registry, state: EngineState) {
    this.reg = reg;
    this.state = state;
    this.reindex();
  }

  get t() { return this.state.t; }
  mod<T>(id: string): T { return this.state.mods[id] as T; }
  reindex() { this.byId = new Map(this.state.events.map((e) => [e.id, e])); }

  rng(stream: string): number {
    const cur = this.state.rng[stream] ?? hashSeed(this.state.cfg.seed, stream);
    const [v, n] = nextRandom(cur);
    this.state.rng[stream] = n;
    return v;
  }
  range(stream: string, a: number, b: number) { return a + (b - a) * this.rng(stream); }

  /** Writes to the event log and returns the event ID, so that later events can name it as their cause. */
  emit(type: string, asset?: string, data?: Args, opt: { cause?: number; kind?: SimEvent['kind'] } = {}): number {
    const id = this.state.nextEvent++;
    const cause = opt.cause ?? this.cause;
    const e: SimEvent = { id, t: this.state.t, type, kind: opt.kind ?? 'info' };
    if (asset) e.asset = asset;
    if (data) e.data = data;
    if (cause !== undefined && cause > 0) e.cause = cause;
    this.state.events.push(e);
    this.byId.set(id, e);
    if (this.state.events.length > MAX_EVENTS + 2000) {
      for (const old of this.state.events.splice(0, 2000)) this.byId.delete(old.id);
    }
    return id;
  }
  event(id: number | undefined) { return id === undefined ? undefined : this.byId.get(id); }

  /** The chain of causes, newest first. */
  chain(id: number): SimEvent[] {
    const out: SimEvent[] = [];
    const seen = new Set<number>();
    let e = this.event(id);
    while (e && !seen.has(e.id) && out.length < 40) { seen.add(e.id); out.push(e); e = this.event(e.cause); }
    return out;
  }
  root(id: number): number { const c = this.chain(id); return c.length ? c[c.length - 1]!.id : id; }

  withCause<T>(cause: number | undefined, fn: () => T): T {
    const before = this.cause;
    this.cause = cause;
    try { return fn(); } finally { this.cause = before; }
  }

  /** Severity of an active fault, or 0. */
  fault(asset: string, type: string): number {
    for (const f of this.state.faults) if (f.active && f.target === asset && f.type === type) return f.severity;
    return 0;
  }
  faultEvent(asset: string, type?: string): number | undefined {
    for (const f of this.state.faults) if (f.active && f.target === asset && (!type || f.type === type)) return f.ev;
    return undefined;
  }

  /** The fault ends by itself, for example a fire that is out. */
  endFault(asset: string, type: string) { this.state.faults = this.state.faults.filter((f) => !(f.active && f.target === asset && f.type === type)); }

  asset(id: string): AssetDef {
    const a = this.reg.assets.get(id);
    if (!a) throw new Error(`Unknown asset ${id}`);
    return a;
  }

  /** Is the board that feeds this asset alive? Boards ask about themselves. */
  powered(id: string): boolean {
    const own = this.state.supply[id];
    if (own) return own.on;
    const feed = this.reg.assets.get(id)?.feed;
    return feed ? (this.state.supply[feed]?.on ?? true) : true;
  }
  /** A machine reports the electrical power that it takes now, in kW. */
  use(id: string, kw: number) { this.state.draw[id] = kw; }
  /** Event that last changed the supply of this asset: the cause to name when it stops. */
  supplyEvent(id: string): number | undefined {
    const s = this.state.supply[id] ?? this.state.supply[this.reg.assets.get(id)?.feed ?? ''];
    return s?.ev;
  }

  setPoint(id: string, v: number, q: Quality = 'good') {
    const p = this.state.points[id], asset = id.slice(0, id.lastIndexOf('.'));
    if (!p) { this.state.points[id] = { v, q, t: this.state.t }; return; }
    if (this.state.dark[asset]) { p.q = 'stale'; return; }
    if (this.fault(asset, 'sensor_stuck')) { p.q = this.state.t - p.t > 60 ? 'stale' : 'good'; return; }
    p.v = v; p.q = q; p.t = this.state.t;
  }
  val(id: string): number { return this.state.points[id]?.v ?? 0; }

  /** Output of a control: the automatic value unless a person took manual control. */
  output(id: string, auto: number): number {
    const c = (this.state.ctl[id] ??= { mode: 'auto', out: auto });
    if (c.mode === 'auto') c.out = auto;
    return c.out;
  }
  setpoint(id: string, def: number): number {
    const c = (this.state.ctl[id] ??= { mode: 'auto', out: 0, sp: def });
    return (c.sp ??= def);
  }
  /** Proportional-integral loop with anti-windup. `reverse` = output falls when the value rises. */
  pi(id: string, pv: number, defSp: number, p: LoopParams, dt: number): number {
    const c = (this.state.ctl[id] ??= { mode: 'auto', out: p.min, sp: defSp, i: p.min });
    const sp = (c.sp ??= defSp);
    if (c.mode === 'manual') { c.i = c.out; return c.out; }
    const err = p.reverse ? sp - pv : pv - sp;
    const i = Math.min(p.max, Math.max(p.min, (c.i ?? p.min) + (p.kp * err * dt) / p.ti));
    c.i = i;
    c.out = Math.min(p.max, Math.max(p.min, i + p.kp * err));
    return c.out;
  }

  /** Reports an alarm condition. Call it every step; the alarm bank adds delay, reset and grouping. */
  alarm(asset: string, code: string, on: boolean, cause?: number, data?: Args) {
    const def = this.reg.alarms.get(code);
    if (!def) throw new Error(`Unknown alarm ${code}`);
    const key = `${asset}|${code}`;
    const cur = this.state.alarms[key];
    if (!on) {
      delete this.state.alarmTimers[key];
      if (cur?.active) {
        const off = `${key}|off`;
        if (def.hold && this.state.t - (this.state.alarmTimers[off] ??= this.state.t) < def.hold) return;
        delete this.state.alarmTimers[off];
        cur.active = false;
        this.emit('alarm_clear', asset, { code }, { cause: cur.ev, kind: 'alarm' });
        if (cur.acked) delete this.state.alarms[key];
      }
      return;
    }
    if (cur?.active) { if (def.hold) delete this.state.alarmTimers[`${key}|off`]; return; }
    if (this.state.faults.some((f) => f.active && f.quiet && f.target === asset)) return;
    const t0 = (this.state.alarmTimers[key] ??= this.state.t);
    if (this.state.t - t0 < (def.delay ?? 0)) return;
    const ev = this.emit('alarm_on', asset, { code, ...data }, { cause: cause ?? this.cause, kind: 'alarm' });
    this.state.alarms[key] = { key, code, asset, prio: def.prio, since: this.state.t, active: true, acked: false, ev, root: this.root(ev) };
  }
}
