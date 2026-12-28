/// <reference lib="webworker" />
import { Host } from './host';
import type { StartConfig } from '@/engine/types';
import type { RunKind, RunSpec } from '@/learn/run';
import { SCENARIO } from '@/learn/scenarios';

/** Runs the same day again without a screen: the normal day, the event without an answer, and the good plan. */
export interface BenchJob { key: string; cfg: StartConfig; spec: RunSpec }
export interface BenchDone { key: string; kind: RunKind; samples: number[][]; see: number[][] }
declare const self: DedicatedWorkerGlobalScope;
let job = '';
self.onmessage = async (m: MessageEvent<BenchJob>) => {
  const { key, cfg, spec } = m.data; job = key;
  for (const kind of kinds(spec.id)) {
    const h = new Host(cfg); h.control({ op: 'run', cfg, spec: { ...spec, mode: 'auto', kind }, speed: 1 });
    while (!h.run!.over) { for (let i = 0; i < 300 && !h.run!.over; i++) h.one(); await new Promise((r) => setTimeout(r)); if (job !== key) return; } // a newer job stops this one
    self.postMessage({ key, kind, samples: h.run!.samples, see: h.run!.see } satisfies BenchDone);
  }
};
const kinds = (id: string): RunKind[] => ['normal', 'alone', ...(SCENARIO.get(id)!.best.length ? (['best'] as const) : [])];
