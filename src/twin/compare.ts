import { create } from 'zustand';
import type { StartConfig } from '@/engine/types';
import type { RunKind, RunSpec } from '@/learn/run';
import type { BenchDone, BenchJob } from './bench';

export type Runs = Partial<Record<RunKind, { samples: number[][]; see: number[][] }>>;
const keep = new Map<string, Runs>();
export const useCompare = create<{ key: string; runs: Runs }>(() => ({ key: '', runs: {} }));
let worker: Worker | undefined;
export const compareKey = (cfg: StartConfig, spec: Pick<RunSpec, 'id' | 'extras'>) => JSON.stringify([spec.id, cfg.seed, cfg.startLocalHour, cfg.traffic, cfg.weather, spec.extras]);
/** Starts the comparison for a run in its own worker. Results of earlier runs are kept. */
export function compare(cfg: StartConfig, spec: RunSpec) {
  const key = compareKey(cfg, spec); if (useCompare.getState().key === key) return;
  useCompare.setState({ key, runs: keep.get(key) ?? {} }); if (keep.has(key)) return;
  if (!worker) {
    worker = new Worker(new URL('./bench.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (m: MessageEvent<BenchDone>) => { const d = m.data, runs = { ...(keep.get(d.key) ?? {}), [d.kind]: { samples: d.samples, see: d.see } }; keep.set(d.key, runs); if (useCompare.getState().key === d.key) useCompare.setState({ runs }); };
  }
  keep.set(key, {}); worker.postMessage({ key, cfg, spec: { id: spec.id, mode: 'auto', kind: 'normal', extras: spec.extras } } satisfies BenchJob);
}
