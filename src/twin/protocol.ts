import type { Debrief, RunSpec, RunState } from '@/learn/run';
import type { AlarmState, Command, CommandResult, ControlState, FaultState, PointValue, SimEvent, StartConfig, Supply } from '@/engine/types';

export interface TwinSnapshot {
  t: number;
  speed: number; // chosen speed, 0 = paused
  realSpeed: number; // speed that this computer reaches
  cfg: StartConfig;
  alarms: AlarmState[];
  faults: FaultState[]; // hidden faults are left out
  hiddenFaults: number;
  points: Record<string, PointValue>;
  ctl: Record<string, ControlState>;
  supply: Record<string, Supply>;
  newEvents: SimEvent[];
  resetEvents: boolean;
  mods: Record<string, unknown>;
  snapTimes: number[];
  run?: RunView;
}
/** The running scenario without its long lists. */
export type RunView = Omit<RunState, 'samples' | 'see' | 'base' | 'replay'> & { replaying: boolean; now: number[]; jump: boolean };

export type Query =
  | { q: 'trend'; ids: string[]; from?: number }
  | { q: 'chain'; id: number }
  | { q: 'events'; asset?: string; kind?: string; limit: number }
  | { q: 'export' }
  | { q: 'run' }
  | { q: 'mod'; mod: string; name: string; arg?: string | number };
export type Control =
  | { op: 'speed'; speed: number }
  | { op: 'step'; seconds: number }
  | { op: 'reset'; cfg: StartConfig }
  | { op: 'rewind'; t: number; again?: boolean }
  | { op: 'run'; cfg: StartConfig; spec: RunSpec; speed: number }
  | { op: 'next' } | { op: 'finish' } | { op: 'leave' }
  | { op: 'mode'; mode: RunSpec['mode'] }
  | { op: 'import'; json: string };

export type ToWorker =
  | { k: 'init'; cfg: StartConfig; fresh: boolean; build: string }
  | { k: 'command'; n: number; cmd: Command }
  | { k: 'control'; n: number; c: Control }
  | { k: 'query'; n: number; q: Query };
export type FromWorker =
  | { k: 'snap'; s: TwinSnapshot }
  | { k: 'reply'; n: number; r: unknown }
  | { k: 'error'; message: string };

export interface RunReport { samples: number[][]; see: number[][]; debrief: Debrief; end: number }
/** The only door between the screens and a twin. A real server can implement it later. */
export interface TwinSource {
  subscribe(fn: (s: TwinSnapshot) => void): () => void;
  command(cmd: Command): Promise<CommandResult>;
  control(c: Control): Promise<boolean>;
  query<T>(q: Query): Promise<T>;
  dispose(): void;
}
export interface TrendData { [id: string]: { t: number[]; v: number[] } }
