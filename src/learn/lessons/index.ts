import type { Lesson } from '../types';
import { airside } from './airside';
import { terminal } from './terminal';
import { power } from './power';
import { safety } from './safety';
import { building } from './building';
import { operations } from './operations';

export const LESSONS: Lesson[] = [...airside, ...terminal, ...power, ...safety, ...building, ...operations];
export const LESSON = new Map(LESSONS.map((l) => [l.id, l]));
/** The place of each lesson in the 3D airport. */
export const LOOK: Record<string, string> = { traffic1: 'RWY-1', stands1: 'STAND-A3', pax1: 'SEC-W', bag1: 'SRT-1', power1: 'MV-A', agl1: 'CCR-RE-1', nav1: 'LOC-09', fuel1: 'FUEL-1', fire1: 'FZ-A1', rescue1: 'BLD-FS', hvac1: 'CHP-1', water1: 'P-W1', lifts1: 'LF-1', it1: 'SRV-1', security1: 'SEC-W', energy1: 'EMS-1', day1: 'BLD-T', cargo1: 'BLD-CG', road1: 'ROAD-1', maint1: 'P-W1', chain1: 'SRT-1' };
