import { create } from 'zustand';
import type { Args, CommandResult, Role, SimEvent, StartConfig } from '@/engine/types';
import type { Control, Query, TwinSnapshot, TwinSource } from './protocol';
import { SimulatedSource } from './simulatedSource';
import { usePrefs } from './prefs';
import { t } from '@/i18n';

export const DEFAULT_CFG: StartConfig = { seed: 2027, startLocalHour: 6, traffic: 1, weather: 'clear' };

interface TwinStore {
  snap: TwinSnapshot | null;
  events: SimEvent[];
  error: string | null;
  selected: string | null;
  toasts: { id: number; text: string; bad: boolean }[];
  select(id: string | null): void;
  toast(text: string, bad?: boolean): void;
}
export const useTwin = create<TwinStore>((set) => ({
  snap: null, events: [], error: null, selected: null, toasts: [],
  select: (selected) => set({ selected }),
  toast: (text, bad = false) => {
    const id = performance.now();
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, bad }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 5000);
  },
}));

/** Simulated time for moving pictures: smooth between snapshots and never ahead of the engine. */
export const simClock = { t: 0, at: 0, speed: 0, now(): number { return Math.min(this.t, this.t - this.speed * 0.3 + ((performance.now() - this.at) / 1000) * this.speed); } };

let source: TwinSource | undefined;
export function startTwin() {
  if (source) return;
  const q = new URLSearchParams(location.search);
  const cfg: StartConfig = { ...DEFAULT_CFG };
  if (q.has('seed')) cfg.seed = Number(q.get('seed')) || cfg.seed;
  if (q.has('hour')) cfg.startLocalHour = Number(q.get('hour'));
  if (q.has('weather')) cfg.weather = q.get('weather')!;
  source = new SimulatedSource(cfg, q.has('fresh'), (error) => useTwin.setState({ error }));
  source.subscribe((snap) => {
    simClock.t = snap.t; simClock.at = performance.now(); simClock.speed = snap.speed === 0 ? 0 : Math.min(snap.speed, Math.max(0.2, snap.realSpeed));
    useTwin.setState((s) => ({ snap, events: snap.resetEvents ? snap.newEvents : snap.newEvents.length ? [...s.events, ...snap.newEvents].slice(-3000) : s.events }));
  });
}
export async function send(type: string, target?: string, args?: Args, role?: Role): Promise<CommandResult> {
  const r = await source!.command({ type, target, args, role: role ?? usePrefs.getState().role });
  if (!r.ok) useTwin.getState().toast(t(`refused.${r.reason ?? 'not_found'}`), true);
  return r;
}
export const control = (c: Control) => source!.control(c);
export const query = <T,>(q: Query) => source!.query<T>(q);
export const usePoint = (id: string) => useTwin((s) => s.snap?.points[id]);
export function useMod<T>(id: string): T | undefined { return useTwin((s) => s.snap?.mods[id]) as T | undefined; }
/** A small handle for browser tests and for students who like the console. */
Object.assign(globalThis, { __twin: { control, send, query, get snap() { return useTwin.getState().snap; } } });
