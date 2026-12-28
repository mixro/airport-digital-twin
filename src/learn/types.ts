import type { SimEvent } from '@/engine/types';
import type { TwinSnapshot } from '@/twin/protocol';
import type { TrafficState } from '@/engine/systems/traffic';
import type { StandsState } from '@/engine/systems/stands';

/** What the lesson player can see of the student and of the twin. */
export interface LessonCtx {
  snap: TwinSnapshot;
  events: SimEvent[]; // since the start of this step
  path: string; // page with its query
  selected: string | null;
  why: number | null; // event of the open Why window
  t0: number; // simulated time at the start of this step
  answers: Record<number, number>;
}
export type Action = { go: string } | { select: string } | { why: number } | { cmd: string; target?: string; args?: Record<string, string | number | boolean> } | { wait: number };
/**
 * read: text only. do: the student acts and the twin checks it. predict: the student chooses what will happen.
 * see: the app waits for the result and compares it with the prediction. quiz: one question with one right answer.
 */
export interface Step {
  k: 'read' | 'do' | 'predict' | 'see' | 'quiz';
  go?: string | ((c: LessonCtx) => string); // page that belongs to the step
  options?: number; right?: number;
  check?: (c: LessonCtx) => boolean;
  fast?: number; // speed that the step offers
  solve?: (c: LessonCtx) => Action[]; // used by the test that proves that the lesson can be completed
}
export interface Lesson { id: string; system: string; steps: Step[] }

export const tr = (c: LessonCtx) => c.snap.mods.traffic as TrafficState;
export const st = (c: LessonCtx) => c.snap.mods.stands as StandsState;
/** Did the student send this command in this step, and did the twin accept it? */
export const did = (c: LessonCtx, cmd: string, args: Record<string, unknown> = {}) => c.events.some((e) => e.type === 'command' && e.data?.cmd === cmd && Object.entries(args).every(([k, v]) => e.data?.[k] === v) && !c.events.some((r) => r.type === 'refused' && r.cause === e.id));
export const on = (c: LessonCtx, path: string) => c.path.split('?')[0] === path;
