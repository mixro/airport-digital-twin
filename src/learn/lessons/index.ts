import type { Lesson } from '../types';
import { airside } from './airside';

export const LESSONS: Lesson[] = [...airside];
export const LESSON = new Map(LESSONS.map((l) => [l.id, l]));
