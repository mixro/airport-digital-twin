import type { Lesson } from '../types';
import { airside } from './airside';
import { terminal } from './terminal';

export const LESSONS: Lesson[] = [...airside, ...terminal];
export const LESSON = new Map(LESSONS.map((l) => [l.id, l]));
