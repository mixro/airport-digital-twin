// Plain data types of the engine. Everything in EngineState must survive JSON, because
// snapshots, rewind and browser storage copy the whole state.

export type Quality = 'good' | 'uncertain' | 'bad' | 'stale';
export type Source = 'simulated' | 'calculated' | 'manual';
export type PointType = 'AI' | 'AO' | 'DI' | 'DO' | 'AV';
export type SystemId =
  | 'traffic' | 'agl' | 'navaids' | 'stands' | 'pax' | 'baggage' | 'fuel' | 'electrical' | 'hvac' | 'water'
  | 'fire' | 'rescue' | 'security' | 'lifts' | 'it' | 'energy' | 'cargo' | 'landside' | 'weather' | 'core';
export type LoadClass = 'nobreak' | 'short' | 'essential' | 'normal';
export type Role = 'admin' | 'duty' | 'engineer' | 'ground' | 'terminal' | 'student' | 'viewer';
export type Priority = 1 | 2 | 3 | 4; // critical, high, medium, low
export type Json = string | number | boolean | null | undefined | Json[] | { [k: string]: Json };
export type Args = Record<string, string | number | boolean | undefined>;

/** A fixed piece of equipment or a place. The ID is the same in 3D, diagrams, alarms and lessons. */
export interface AssetDef {
  id: string;
  kind: string; // text key: kind.<kind>
  tag: string; // number or short name shown after the kind
  system: SystemId;
  pos: [number, number, number]; // metres: x east, height, z south
  size?: [number, number, number];
  level?: 'B1' | 'L0' | 'L1' | 'L2' | 'RF' | 'EXT' | 'UG';
  feed?: string; // electrical board that supplies it
  up?: string[]; // other assets it needs (process side)
  loadClass?: LoadClass;
  kw?: number; // rated electrical load
  controller?: string; // named controller that reads and drives it
}

export interface PointDef {
  id: string; // <asset>.<name>
  asset: string;
  name: string; // text key: point.<name>
  type: PointType;
  unit: string;
  source: Source;
  trend?: boolean;
  digits?: number;
  tech?: 1 | 2 | 3; // lowest explanation level that shows it
}
export interface PointValue { v: number; q: Quality; t: number }

export interface SimEvent {
  id: number;
  t: number; // seconds since the simulation epoch (UTC)
  type: string; // text key: ev.<type>
  asset?: string;
  data?: Args;
  cause?: number; // event ID that led to this one
  kind: 'info' | 'command' | 'fault' | 'alarm' | 'safety';
}

export interface AlarmState {
  key: string;
  code: string;
  asset: string;
  prio: Priority;
  since: number;
  active: boolean;
  acked: boolean;
  ackBy?: Role;
  comment?: string;
  shelvedUntil?: number;
  ev: number; // event of the alarm itself
  root: number; // first cause, used for grouping
}

export interface FaultState {
  id: number;
  type: string;
  target: string;
  start: number;
  severity: number; // 0..1
  active: boolean;
  hidden: boolean; // an exercise fault: never shown by name
  quiet: boolean; // raises no alarm of its own
  work?: boolean; // no fault: the machine is switched off for planned work
  ev?: number;
}

export interface ControlState { mode: 'auto' | 'manual'; out: number; sp?: number; i?: number; by?: number }
export interface LoopParams { kp: number; ti: number; min: number; max: number; reverse?: boolean }

export interface Command {
  type: string;
  role: Role;
  target?: string;
  args?: Args;
}
export interface LoggedCommand extends Command { t: number; id: number }
export interface CommandResult { ok: boolean; reason?: string; event?: number }

export interface Supply { on: boolean; src: 'grid' | 'gen' | 'ups' | 'none'; ev: number; since: number }

/** Movement along a path: a list of [distance, time] knots; between knots the speed changes evenly. */
export interface Motion {
  path: string | [number, number, number][]; // path ID or points
  t0: number;
  knots: [number, number, number][]; // [time after t0, distance, speed]
}

export interface StartConfig {
  seed: number;
  startLocalHour: number;
  traffic: number; // 1 = normal day
  weather: string;
  scenario?: string;
}

export interface EngineState {
  version: number;
  t: number;
  cfg: StartConfig;
  nextEvent: number;
  nextFault: number;
  rng: Record<string, number>;
  events: SimEvent[];
  alarms: Record<string, AlarmState>;
  alarmTimers: Record<string, number>;
  faults: FaultState[];
  points: Record<string, PointValue>;
  ctl: Record<string, ControlState>;
  supply: Record<string, Supply>;
  dark: Record<string, true>; // assets behind a dead network switch: their readings are old
  draw: Record<string, number>; // present electrical power of machines, in kW
  mods: Record<string, unknown>;
}
