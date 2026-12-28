import type { SupplyView } from '@/engine/systems/supply';
import type { AglState } from '@/engine/systems/agl';
import type { NavState } from '@/engine/systems/navaids';
import type { WeatherState } from '@/engine/systems/weather';
import { BOARDS } from '@/seed/power';
import { on, type Action, type Lesson, type LessonCtx } from '../types';

const el = (c: LessonCtx) => c.snap.mods.supply as SupplyView, ag = (c: LessonCtx) => c.snap.mods.agl as AglState, nv = (c: LessonCtx) => c.snap.mods.navaids as NavState, wx = (c: LessonCtx) => c.snap.mods.weather as WeatherState;
const root = (c: LessonCtx, id: string) => el(c).live[id]?.root ?? '', fault = (c: LessonCtx, type: string, target: string) => c.snap.faults.some((f) => f.active && f.type === type && f.target === target);
const GRID = ['GF-1', 'GF-2'];

export const power: Lesson[] = [
  {
    id: 'power1', system: 'electrical', steps: [
      { k: 'read', go: '/electrical' },
      { k: 'do', go: '/electrical', check: (c) => c.selected === 'UPS-AF', solve: () => [{ select: 'UPS-AF' }] },
      { k: 'predict', go: '/electrical', options: 3, right: 1 },
      { k: 'do', go: '/electrical', check: (c) => GRID.every((g) => fault(c, 'grid_loss', g)), solve: () => [...GRID.map((g) => ({ cmd: 'fault.add', target: g, args: { type: 'grid_loss' } })), { wait: 1 }] },
      { k: 'see', go: '/electrical', check: (c) => root(c, 'LV-AF').startsWith('GEN'), solve: () => [{ wait: 10 }] },
      { k: 'do', go: '/electrical', fast: 10, check: (c) => root(c, 'LV-CG').startsWith('GEN') && BOARDS.some((b) => b.gridOnly && b.id === c.selected), solve: () => [{ wait: 60 }, { select: 'LV-EC-N' }] },
      { k: 'quiz', options: 3, right: 2 },
      { k: 'do', go: '/electrical', check: (c) => !GRID.some((g) => fault(c, 'grid_loss', g)), solve: () => [...GRID.map((g) => ({ cmd: 'fault.clear', target: g, args: { type: 'grid_loss' } })), { wait: 1 }] },
      { k: 'see', go: '/electrical', fast: 10, check: (c) => root(c, 'LV-EC-N').startsWith('GF') && root(c, 'MV-A').startsWith('GF'), solve: () => [{ wait: 60 }] },
      { k: 'read' },
    ],
  },
  {
    id: 'agl1', system: 'agl', steps: [
      { k: 'read', go: '/agl' },
      { k: 'do', go: '/agl', check: (c) => ag(c).c['RE-1']!.step === 5 && ag(c).c['CL-1']!.step === 5, solve: () => [{ cmd: 'agl.all', args: { step: 5 } }, { wait: 5 }] },
      { k: 'quiz', go: '/agl', options: 3, right: 1 },
      { k: 'predict', go: '/agl', options: 3, right: 0 },
      { k: 'do', go: '/agl', check: (c) => !ag(c).c['CL-1']!.able, solve: () => [{ cmd: 'fault.add', target: 'CCR-CL-1', args: { type: 'ccr_fail' } }, { wait: 5 }] },
      { k: 'do', go: '/navaids', check: (c) => on(c, '/navaids') && nv(c).cat['09'] === 1, solve: () => [{ go: '/navaids' }, { wait: 5 }] },
      { k: 'quiz', go: '/navaids', options: 3, right: 2 },
      { k: 'do', go: '/agl', check: (c) => ag(c).c['CL-1']!.able && c.snap.ctl['CCR-CL-1.step']?.mode === 'auto', solve: (): Action[] => [{ cmd: 'fault.clear', target: 'CCR-CL-1', args: { type: 'ccr_fail' } }, { cmd: 'agl.all', args: { step: -1 } }, { wait: 5 }] },
      { k: 'read' },
    ],
  },
  {
    id: 'nav1', system: 'navaids', steps: [
      { k: 'read', go: '/navaids' },
      { k: 'do', go: '/navaids', check: (c) => wx(c).preset === 'fog', solve: () => [{ cmd: 'weather.set', args: { preset: 'fog' } }, { wait: 2 }] },
      { k: 'see', go: '/navaids', fast: 30, check: (c) => nv(c).rvr[0]! < 550, solve: () => [{ wait: 120 }] },
      { k: 'quiz', go: '/navaids', options: 3, right: 0 },
      { k: 'predict', go: '/navaids', options: 3, right: 1 },
      { k: 'do', go: '/navaids', check: (c) => fault(c, 'signal_drift', 'LOC-09'), solve: () => [{ cmd: 'fault.add', target: 'LOC-09', args: { type: 'signal_drift' } }, { wait: 1 }] },
      { k: 'see', go: '/navaids', check: (c) => nv(c).cat['09'] === 0, solve: () => [{ wait: 10 }] },
      { k: 'quiz', go: '/navaids', options: 3, right: 2 },
      { k: 'do', go: '/navaids', check: (c) => nv(c).cat['09'] === 2, solve: () => [{ cmd: 'fault.clear', target: 'LOC-09', args: { type: 'signal_drift' } }, { wait: 5 }] },
      { k: 'read' },
    ],
  },
];
