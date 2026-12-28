import type { Lesson } from '../types';
import { airside } from './airside';
import { terminal } from './terminal';
import { power } from './power';
import { safety } from './safety';

export const LESSONS: Lesson[] = [...airside, ...terminal, ...power, ...safety];
export const LESSON = new Map(LESSONS.map((l) => [l.id, l]));
