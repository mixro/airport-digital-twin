import type { FireState } from '@/engine/systems/fire';
import type { FuelView } from '@/engine/systems/fuel';
import type { RescueState } from '@/engine/systems/rescue';
import { did, on, tr, type Action, type Lesson, type LessonCtx } from '../types';

const fu = (c: LessonCtx) => c.snap.mods.fuel as FuelView, fi = (c: LessonCtx) => c.snap.mods.fire as FireState, re = (c: LessonCtx) => c.snap.mods.rescue as RescueState;
const fault = (c: LessonCtx, type: string, target: string) => c.snap.faults.some((f) => f.active && f.type === type && f.target === target);
const Z = 'FZ-A1';

export const safety: Lesson[] = [
  {
    id: 'fuel1', system: 'fuel', steps: [
      { k: 'read', go: '/fuel' },
      { k: 'do', go: '/fuel', check: (c) => fu(c).tk[c.selected ?? '']?.st === 'service', solve: (c) => [{ select: Object.entries(fu(c).tk).find(([, k]) => k.st === 'service')![0] }] },
      { k: 'do', go: '/fuel', check: (c) => fault(c, 'hydrant_leak', 'HS-3'), solve: () => [{ cmd: 'fault.add', target: 'HS-3', args: { type: 'hydrant_leak' } }, { wait: 2 }] },
      { k: 'see', go: '/fuel', fast: 10, check: (c) => fu(c).imb > 1500, solve: () => [{ wait: 120 }] },
      { k: 'do', go: '/fuel', fast: 10, check: (c) => (fu(c).res?.drop['HS-3'] ?? 0) > 0.5, solve: () => [{ cmd: 'fuel.test' }, { wait: 126 }] },
      { k: 'predict', go: '/fuel', options: 3, right: 2 },
      { k: 'do', go: '/fuel', check: (c) => !fu(c).open['V-3'] && !fu(c).open['V-4'] && fu(c).open['V-1']! && fu(c).open['V-5']!, solve: () => [{ cmd: 'fuel.valve', target: 'V-3', args: { on: false } }, { cmd: 'fuel.valve', target: 'V-4', args: { on: false } }, { wait: 5 }] },
      { k: 'quiz', go: '/fuel', options: 3, right: 1 },
      { k: 'do', go: '/fuel', check: (c) => !fault(c, 'hydrant_leak', 'HS-3') && Object.values(fu(c).open).every(Boolean), solve: (): Action[] => [{ cmd: 'fault.clear', target: 'HS-3', args: { type: 'hydrant_leak' } }, { cmd: 'fuel.valve', target: 'V-3', args: { on: true } }, { cmd: 'fuel.valve', target: 'V-4', args: { on: true } }, { wait: 2 }] },
      { k: 'read' },
    ],
  },
  {
    id: 'fire1', system: 'fire', steps: [
      { k: 'read', go: '/fire' },
      { k: 'do', go: '/fire', check: (c) => c.selected === Z, solve: () => [{ select: Z }] },
      { k: 'quiz', go: '/fire', options: 3, right: 1 },
      { k: 'do', go: '/fire', check: (c) => fault(c, 'fire', Z) || fi(c).z[Z]!.st === 'alarm', solve: () => [{ cmd: 'fault.add', target: Z, args: { type: 'fire' } }, { wait: 2 }] },
      { k: 'see', go: '/fire', fast: 10, check: (c) => fi(c).z[Z]!.st === 'alarm', solve: () => [{ wait: 60 }] },
      { k: 'predict', go: '/fire', options: 3, right: 0 },
      { k: 'see', go: '/fire', fast: 10, check: (c) => fi(c).z[Z]!.fx.fan?.ok !== undefined && fi(c).z[Z]!.fx.lifts?.ok !== undefined, solve: () => [{ wait: 60 }] },
      { k: 'do', go: '/fire', fast: 30, check: (c) => fi(c).z[Z]!.st === 'normal' && fi(c).z[Z]!.q === 0, solve: (): Action[] => [{ wait: 900 }, { cmd: 'fire.reset', target: Z }, { wait: 700 }] },
      { k: 'quiz', go: '/fire', options: 3, right: 2 },
      { k: 'read' },
    ],
  },
  {
    id: 'rescue1', system: 'rescue', steps: [
      { k: 'read', go: '/rescue' },
      { k: 'do', go: '/rescue', check: (c) => did(c, 'rescue.drill'), solve: () => [{ cmd: 'rescue.drill', args: { place: 'R:1700' } }, { wait: 2 }] },
      { k: 'predict', go: '/rescue', options: 3, right: 1 },
      { k: 'see', go: '/rescue', check: (c) => (re(c).log.at(-1)?.t ?? 0) > c.t0, fast: 10, solve: () => [{ wait: 60 }] },
      { k: 'do', go: '/rescue', check: (c) => fault(c, 'rff_out', 'RFF-2') && re(c).cat < 9, solve: () => [{ cmd: 'fault.add', target: 'RFF-2', args: { type: 'rff_out' } }, { wait: 5 }] },
      { k: 'quiz', go: '/rescue', options: 3, right: 0 },
      { k: 'do', go: '/rescue', check: (c) => !fault(c, 'rff_out', 'RFF-2'), solve: () => [{ cmd: 'fault.clear', target: 'RFF-2', args: { type: 'rff_out' } }, { wait: 5 }] },
      { k: 'do', go: '/rescue', fast: 10, check: (c) => fault(c, 'aircraft_fire', 'RWY-1') && on(c, '/traffic') && tr(c).rwy.closedBy === 'rwy_fire', solve: () => [{ cmd: 'fault.add', target: 'RWY-1', args: { type: 'aircraft_fire', severity: 0.7 } }, { go: '/traffic' }, { wait: 5 }] },
      { k: 'see', go: '/rescue', fast: 10, check: (c) => Object.values(re(c).inc).some((i) => i.kind === 'aircraft' && i.t2 !== undefined), solve: () => [{ wait: 120 }] },
      { k: 'read' },
    ],
  },
];
