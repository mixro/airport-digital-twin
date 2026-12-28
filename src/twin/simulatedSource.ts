import type { Command, CommandResult, StartConfig } from '@/engine/types';
import type { Control, FromWorker, Query, ToWorker, TwinSnapshot, TwinSource } from './protocol';

export class SimulatedSource implements TwinSource {
  private worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  private subs = new Set<(s: TwinSnapshot) => void>();
  private waiting = new Map<number, (r: unknown) => void>();
  private n = 0;
  constructor(cfg: StartConfig, fresh: boolean, onError: (m: string) => void) {
    this.worker.onmessage = (m: MessageEvent<FromWorker>) => {
      const d = m.data;
      if (d.k === 'snap') for (const f of this.subs) f(d.s);
      else if (d.k === 'reply') { this.waiting.get(d.n)?.(d.r); this.waiting.delete(d.n); }
      else onError(d.message);
    };
    this.worker.onerror = (e) => onError(e.message);
    this.post({ k: 'init', cfg, fresh, build: __BUILD__ });
  }
  private post(m: ToWorker) { this.worker.postMessage(m); }
  private ask<T>(make: (n: number) => ToWorker): Promise<T> {
    const n = ++this.n;
    return new Promise<T>((ok) => { this.waiting.set(n, ok as (r: unknown) => void); this.post(make(n)); });
  }
  subscribe(fn: (s: TwinSnapshot) => void) { this.subs.add(fn); return () => { this.subs.delete(fn); }; }
  command(cmd: Command) { return this.ask<CommandResult>((n) => ({ k: 'command', n, cmd })); }
  control(c: Control) { return this.ask<boolean>((n) => ({ k: 'control', n, c })); }
  query<T>(q: Query) { return this.ask<T>((n) => ({ k: 'query', n, q })); }
  dispose() { this.worker.terminate(); this.subs.clear(); }
}
