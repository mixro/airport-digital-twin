import type { Lesson } from '../types';
import { airside } from './airside';
import { terminal } from './terminal';
import { power } from './power';

export const LESSONS: Lesson[] = [...airside, ...terminal, ...power];
export const LESSON = new Map(LESSONS.map((l) => [l.id, l]));
