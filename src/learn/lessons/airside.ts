import { FLEET } from '@/engine/systems/stands';
import { did, on, st, tr, type Lesson } from '../types';

export const airside: Lesson[] = [
  {
    id: 'traffic1', system: 'traffic', steps: [
      { k: 'read', go: '/traffic' },
      { k: 'do', go: '/3d?vp=runway', check: (c) => on(c, '/3d'), solve: () => [{ go: '/3d' }] },
      { k: 'do', go: '/flights', check: (c) => c.path.startsWith('/flights?f=AC-'), solve: (c) => [{ go: `/flights?f=${Object.keys(tr(c).flights)[0]}` }] },
      { k: 'quiz', options: 3, right: 1 },
      { k: 'predict', go: '/traffic', options: 3, right: 1 },
      { k: 'do', go: '/traffic', check: (c) => did(c, 'rwy.close', { on: true }) && tr(c).rwy.closed, solve: () => [{ cmd: 'rwy.close', target: 'RWY-1', args: { on: true } }, { wait: 5 }] },
      { k: 'see', go: '/traffic', fast: 30, check: (c) => tr(c).rwy.closedBy !== undefined && Object.values(tr(c).flights).some((f) => (f.st === 'holding' || f.st === 'inbound') && f.why === 'runway'), solve: () => [{ wait: 60 }] },
      { k: 'do', go: '/traffic', check: (c) => c.why !== null, solve: (c) => [{ why: Object.values(tr(c).flights).find((f) => f.why === 'runway')!.whyEv! }] },
      { k: 'do', go: '/traffic', check: (c) => !tr(c).rwy.closed, solve: () => [{ cmd: 'rwy.close', target: 'RWY-1', args: { on: false } }, { wait: 5 }] },
      { k: 'read' },
    ],
  },
  {
    id: 'stands1', system: 'stands', steps: [
      { k: 'read', go: '/stands' },
      { k: 'do', go: '/stands', check: (c) => on(c, '/stands'), solve: () => [{ go: '/stands' }] },
      { k: 'quiz', options: 3, right: 2 },
      { k: 'predict', go: '/stands', options: 3, right: 0 },
      { k: 'do', go: '/stands', check: (c) => Object.values(st(c).v).every((v) => v.k !== 'catering' || v.out), solve: () => [{ cmd: 'fleet.out', target: 'GSE-1', args: { kind: 'catering', n: FLEET.catering } }, { wait: 4 }] },
      { k: 'see', go: '/stands', fast: 30, check: (c) => Object.values(tr(c).flights).some((f) => f.tasks?.some((x) => x.k === 'cater' && x.st === 0 && x.why === 'no_catering')), solve: () => [{ wait: 120 }] },
      { k: 'do', go: '/stands', check: (c) => Object.values(st(c).v).every((v) => v.k !== 'catering' || !v.out), solve: () => [{ cmd: 'fleet.out', target: 'GSE-1', args: { kind: 'catering', n: 0 } }, { wait: 4 }] },
      { k: 'see', go: '/stands', fast: 10, check: (c) => Object.values(tr(c).flights).some((f) => f.tasks?.some((x) => x.k === 'cater' && x.st === 1)), solve: () => [{ wait: 60 }] },
      { k: 'quiz', options: 3, right: 1 },
      { k: 'read' },
    ],
  },
];
