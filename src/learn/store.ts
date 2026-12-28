import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface LessonResult { at: string; first: number; of: number }
interface LearnStore {
  lesson: string | null; step: number; done: boolean; // of the present step
  t0: number; ev0: number; // time and last event at the start of the step
  answers: Record<number, number>; tries: Record<number, number>;
  folded: boolean;
  results: Record<string, LessonResult>;
  set(p: Partial<Omit<LearnStore, 'set'>>): void;
}
export const useLearn = create<LearnStore>()(persist((set) => ({
  lesson: null, step: 0, done: false, t0: 0, ev0: 0, answers: {}, tries: {}, folded: false, results: {}, set: (p) => set(p),
}), { name: 'mr0-learn' }));
