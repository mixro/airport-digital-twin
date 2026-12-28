import type { Lesson } from '../types';
import { airside } from './airside';
import { terminal } from './terminal';
import { power } from './power';
import { safety } from './safety';
import { building } from './building';
import { operations } from './operations';

export const LESSONS: Lesson[] = [...airside, ...terminal, ...power, ...safety, ...building, ...operations];
export const LESSON = new Map(LESSONS.map((l) => [l.id, l]));
