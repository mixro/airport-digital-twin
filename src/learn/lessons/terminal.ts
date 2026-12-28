import type { BagView } from '@/engine/systems/baggage';
import type { PaxView } from '@/engine/systems/pax';
import { did, on, type Action, type Lesson, type LessonCtx } from '../types';

const px = (c: LessonCtx) => c.snap.mods.pax as PaxView, bg = (c: LessonCtx) => c.snap.mods.baggage as BagView, v = (c: LessonCtx, id: string) => c.snap.points[id]?.v ?? 0;
const lanes = (n: number): Action[] => ['SEC-W', 'SEC-E'].flatMap((g): Action[] => [{ cmd: 'ctl.mode', target: `${g}.open`, args: { mode: 'manual' } }, { cmd: 'ctl.out', target: `${g}.open`, args: { value: n } }]);
const auto = (c: LessonCtx, id: string) => c.snap.ctl[`${id}.open`]?.mode === 'auto', wait = (c: LessonCtx) => Math.max(v(c, 'SEC-W.wait'), v(c, 'SEC-E.wait'));

export const terminal: Lesson[] = [
  {
    id: 'pax1', system: 'pax', steps: [
      { k: 'read', go: '/pax' },
      { k: 'do', go: '/3d?vp=security', check: (c) => on(c, '/3d') && !!c.selected?.startsWith('PX-'), solve: () => [{ go: '/3d' }, { select: 'PX-1' }] },
      { k: 'quiz', go: '/pax', options: 3, right: 1 },
      { k: 'predict', go: '/pax', options: 3, right: 2 },
      { k: 'do', go: '/pax', check: (c) => px(c).g['SEC-W'].open <= 1 && px(c).g['SEC-E'].open <= 1, solve: () => [...lanes(1), { wait: 5 }] },
      { k: 'see', go: '/pax', fast: 30, check: (c) => wait(c) > 10, solve: () => [{ wait: 300 }] },
      { k: 'do', go: '/pax', check: (c) => auto(c, 'SEC-W') && auto(c, 'SEC-E'), solve: () => [...['SEC-W', 'SEC-E'].map((g): Action => ({ cmd: 'ctl.mode', target: `${g}.open`, args: { mode: 'auto' } })), { wait: 5 }] },
      { k: 'see', go: '/pax', fast: 30, check: (c) => wait(c) < 6, solve: () => [{ wait: 300 }] },
      { k: 'quiz', options: 3, right: 0 },
      { k: 'read' },
    ],
  },
  {
    id: 'bag1', system: 'baggage', steps: [
      { k: 'read', go: '/baggage' },
      { k: 'do', go: '/3d?vp=baggage', check: (c) => on(c, '/3d') && (c.selected === 'SRT-1' || c.selected === 'SRT-2'), solve: () => [{ go: '/3d' }, { select: 'SRT-1' }] },
      { k: 'predict', go: '/baggage', options: 3, right: 0 },
      { k: 'do', go: '/baggage', check: (c) => !!bg(c).z['SRT-1']!.jam, solve: () => [{ cmd: 'fault.add', target: 'SRT-1', args: { type: 'bag_jam' } }, { wait: 5 }] },
      { k: 'do', go: '/baggage', check: (c) => bg(c).div === 2 || did(c, 'bag.divert', { line: 2 }), solve: () => [{ cmd: 'bag.divert', target: 'BHS-1', args: { line: 2 } }, { wait: 3 }] },
      { k: 'quiz', go: '/baggage', options: 3, right: 2 },
      { k: 'do', go: '/baggage', fast: 10, check: (c) => !bg(c).z['SRT-1']!.jam && !!bg(c).z['SRT-1']!.stop, solve: () => [{ cmd: 'bag.stop', target: 'SRT-1' }, { wait: 2 }, { cmd: 'bag.isolate', target: 'SRT-1' }, { wait: 2 }, { cmd: 'bag.clear', target: 'SRT-1' }, { wait: 70 }] },
      { k: 'do', go: '/baggage', fast: 10, check: (c) => bg(c).z['SRT-1']!.on && !bg(c).z['SRT-1']!.iso && bg(c).div === 0, solve: () => [{ cmd: 'bag.release', target: 'SRT-1' }, { wait: 2 }, { cmd: 'bag.start', target: 'SRT-1' }, { wait: 2 }, { cmd: 'bag.divert', target: 'BHS-1', args: { line: 0 } }, { wait: 30 }] },
      { k: 'quiz', options: 3, right: 1 },
      { k: 'read' },
    ],
  },
];
