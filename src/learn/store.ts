import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Hidden } from './faults';

export interface LessonResult { at: string; first: number; of: number }
export interface FaultRun { id: string | null; h: Hidden; hints: number; where: string; what: string; do: string; ready: boolean; sent?: number; repair?: boolean } // id null: a hidden fault of the instructor
/** Everything that belongs to the student. One result file holds exactly this. */
export interface Results {
  results: Record<string, LessonResult>;
  quiz: Record<string, { best: number; of: number; n: number; at: string }>;
  wrong: string[]; // quiz questions to repeat, as system.number
  faults: Record<string, { best: number; n: number; at: string }>;
  repairs: Record<string, { wrong: number; at: string }>;
  shifts: Record<string, { best: number; at: string; parts: Record<string, number> }>;
  journeys: Record<string, string>; runs: Record<string, string>;
}
interface LearnStore extends Results {
  lesson: string | null; step: number; done: boolean; // of the present step
  t0: number; ev0: number; // time and last event at the start of the step
  answers: Record<number, number>; tries: Record<number, number>;
  folded: boolean; name: string;
  ex: FaultRun | null; journey: { id: string; n: number } | null;
  talk: { run: string; r: Record<number, number> }; // replies to the messages of a shift
  set(p: Partial<Omit<LearnStore, 'set'>>): void;
}
export const EMPTY: Results = { results: {}, quiz: {}, wrong: [], faults: {}, repairs: {}, shifts: {}, journeys: {}, runs: {} };
export const useLearn = create<LearnStore>()(persist((set) => ({
  lesson: null, step: 0, done: false, t0: 0, ev0: 0, answers: {}, tries: {}, folded: false, name: '', ex: null, journey: null, talk: { run: '', r: {} }, ...EMPTY, set: (p) => set(p),
}), { name: 'mr0-learn' }));
