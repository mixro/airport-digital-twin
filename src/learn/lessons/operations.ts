import type { CargoState } from '@/engine/systems/cargo';
import type { LandsideState } from '@/engine/systems/landside';
import type { MaintState } from '@/engine/systems/maint';
import { did, tr, type Action, type Lesson, type LessonCtx } from '../types';

const cg = (c: LessonCtx) => c.snap.mods.cargo as CargoState, ls = (c: LessonCtx) => c.snap.mods.landside as LandsideState, mt = (c: LessonCtx) => c.snap.mods.maint as MaintState;
const active = (c: LessonCtx, type: string) => c.snap.faults.filter((f) => f.active && f.type === type);
const add = (target: string, type: string): Action => ({ cmd: 'fault.add', target, args: { type } });
const clear = (c: LessonCtx, type: string): Action[] => active(c, type).map((f) => ({ cmd: 'fault.clear', target: f.target, args: { type } }));
const val = (c: LessonCtx, id: string) => c.snap.points[id]?.v ?? 0;
/** The next flight with cargo that still waits for a part of it. */
const next = (c: LessonCtx) => { const L = Object.values(cg(c).l); return Object.values(tr(c).flights).filter((f) => cg(c).seen[f.id] && !f.aobt && L.some((l) => l.out && l.f === f.id)).sort((a, b) => a.std - b.std)[0]; };
const job = (c: LessonCtx) => mt(c).wo.find((w) => w.asset === 'P-W1' && w.id === Math.max(...mt(c).wo.filter((x) => x.asset === 'P-W1').map((x) => x.id)));

export const operations: Lesson[] = [
  {
    id: 'day1', system: 'operations', steps: [
      { k: 'read', go: '/' },
      { k: 'quiz', go: '/', options: 3, right: 1 },
      { k: 'do', go: '/', check: (c) => (c.snap.mods.weather as { preset: string }).preset === 'fog', solve: () => [{ cmd: 'weather.set', args: { preset: 'fog' } }, { wait: 2 }] },
      { k: 'see', go: '/', fast: 60, check: (c) => (c.snap.mods.navaids as { cat: Record<string, number> }).cat[tr(c).rwy.use] === 2 && tr(c).cat === 2, solve: () => [{ wait: 900 }] },
      { k: 'do', go: '/', check: (c) => (c.snap.mods.weather as { preset: string }).preset === 'clear', solve: () => [{ cmd: 'weather.set', args: { preset: 'clear' } }, { wait: 2 }] },
      { k: 'do', go: '/', check: (c) => mt(c).auto, solve: () => [{ cmd: 'wo.auto', args: { on: true } }, { wait: 1 }] },
      { k: 'quiz', go: '/', options: 3, right: 2 },
      { k: 'read' },
    ],
  },
  {
    id: 'chain1', system: 'operations', steps: [
      { k: 'read', go: '/' },
      { k: 'do', go: '/electrical', check: (c) => active(c, 'grid_loss').length > 0, solve: () => [{ select: 'GF-1' }, add('GF-1', 'grid_loss'), { wait: 2 }] },
      { k: 'predict', go: '/', options: 3, right: 1 },
      { k: 'see', go: '/', fast: 10, check: (c) => c.snap.t - c.t0 > 30 && (c.snap.alarms.some((a) => a.active && a.asset.startsWith('CAR-')) || c.snap.t - c.t0 > 600), solve: () => [{ wait: 200 }] },
      { k: 'do', go: '/alarms', check: (c) => c.why !== null, solve: (c) => [{ go: '/alarms' }, { why: c.snap.alarms[0]!.ev }] },
      { k: 'quiz', go: '/alarms', options: 3, right: 1 },
      { k: 'do', go: '/electrical', check: (c) => !active(c, 'grid_loss').length, solve: (c) => clear(c, 'grid_loss') },
      { k: 'quiz', go: '/', options: 3, right: 2 },
      { k: 'read' },
    ],
  },
  {
    id: 'cargo1', system: 'cargo', steps: [
      { k: 'read', go: '/cargo' },
      { k: 'quiz', go: '/cargo', options: 3, right: 1 },
      { k: 'do', go: '/cargo', check: (c) => did(c, 'cargo.first'), solve: (c) => [{ cmd: 'cargo.first', target: next(c)!.id }, { wait: 1 }] },
      { k: 'do', go: '/cargo', check: (c) => active(c, 'cold_fail').length > 0, solve: () => [{ select: 'CST-1' }, add('CST-1', 'cold_fail'), { wait: 2 }] },
      { k: 'predict', go: '/cargo', options: 3, right: 1 },
      { k: 'see', go: '/cargo', fast: 60, check: (c) => cg(c).temp > 8, solve: () => [{ wait: 6000 }] },
      { k: 'do', go: '/cargo', check: (c) => cg(c).box, solve: () => [{ cmd: 'cargo.cool' }, { wait: 1 }] },
      { k: 'do', go: '/cargo', check: (c) => !active(c, 'cold_fail').length, solve: (c) => clear(c, 'cold_fail') },
      { k: 'read' },
    ],
  },
  {
    id: 'road1', system: 'landside', steps: [
      { k: 'read', go: '/cargo' },
      { k: 'do', go: '/cargo', check: (c) => c.selected === 'ROAD-1', solve: () => [{ select: 'ROAD-1' }] },
      { k: 'do', go: '/cargo', check: (c) => active(c, 'road_accident').length > 0, solve: () => [add('ROAD-1', 'road_accident'), { wait: 2 }] },
      { k: 'predict', go: '/cargo', options: 3, right: 2 },
      { k: 'see', go: '/cargo', fast: 60, check: (c) => val(c, 'ROAD-1.roaddelay') > 8, solve: () => [{ wait: 1800 }] },
      { k: 'do', go: '/cargo', check: (c) => ls(c).tow !== undefined || !active(c, 'road_accident').length, solve: () => [{ cmd: 'road.clear', target: 'ROAD-1' }, { wait: 1 }] },
      { k: 'see', go: '/cargo', fast: 60, check: (c) => !active(c, 'road_accident').length, solve: () => [{ wait: 1600 }] },
      { k: 'quiz', go: '/cargo', options: 3, right: 0 },
      { k: 'read' },
    ],
  },
  {
    id: 'maint1', system: 'maintenance', steps: [
      { k: 'read', go: '/assets' },
      { k: 'do', go: '/water', check: (c) => active(c, 'water_pump').some((f) => f.target === 'P-W1'), solve: () => [{ select: 'P-W1' }, add('P-W1', 'water_pump'), { wait: 5 }] },
      { k: 'do', go: '/assets', check: (c) => !!job(c) && job(c)!.st !== 'done', solve: () => [{ cmd: 'wo.new', target: 'P-W1' }, { wait: 2 }] },
      { k: 'quiz', go: '/assets', options: 3, right: 1 },
      { k: 'see', go: '/assets', fast: 60, check: (c) => job(c)?.st === 'work', solve: () => [{ wait: 600 }] },
      { k: 'predict', go: '/assets', options: 3, right: 2 },
      { k: 'see', go: '/assets', fast: 60, check: (c) => job(c)?.st === 'done' && !active(c, 'water_pump').length, solve: () => [{ wait: 3600 }] },
      { k: 'quiz', go: '/assets', options: 3, right: 0 },
      { k: 'read' },
    ],
  },
];
