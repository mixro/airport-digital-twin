import type { EnergyState } from '@/engine/systems/energy';
import type { HvacState } from '@/engine/systems/hvac';
import type { ItState } from '@/engine/systems/it';
import type { LiftsState } from '@/engine/systems/lifts';
import type { SecurityState } from '@/engine/systems/security';
import type { UtilityState } from '@/engine/systems/utility';
import { did, type Action, type Lesson, type LessonCtx } from '../types';

const mod = <T>(id: string) => (c: LessonCtx) => c.snap.mods[id] as T;
const hv = mod<HvacState>('hvac'), wa = mod<UtilityState>('utility'), lf = mod<LiftsState>('lifts'), se = mod<SecurityState>('security'), en = mod<EnergyState>('energy');
const net = mod<Pick<ItState, 'upd' | 'manual'>>('it');
const active = (c: LessonCtx, type: string) => c.snap.faults.filter((f) => f.active && f.type === type);
const add = (target: string, type: string): Action => ({ cmd: 'fault.add', target, args: { type } });
const clear = (c: LessonCtx, type: string): Action[] => active(c, type).map((f) => ({ cmd: 'fault.clear', target: f.target, args: { type } }));
const running = (c: LessonCtx) => Object.entries(hv(c).ch).filter(([, x]) => x.st === 'run').map(([id]) => id);
const pump = (c: LessonCtx) => ['P-W1', 'P-W2', 'P-W3'].filter((id) => wa(c).pumps[id]!.on);
const call = (c: LessonCtx) => Object.values(se(c).calls).find((x) => x.kind === 'door');

export const building: Lesson[] = [
  {
    id: 'hvac1', system: 'hvac', steps: [
      { k: 'read', go: '/hvac' },
      { k: 'do', go: '/hvac', check: (c) => running(c).includes(c.selected ?? ''), solve: (c) => [{ select: running(c)[0]! }] },
      { k: 'quiz', go: '/hvac', options: 3, right: 2 },
      { k: 'do', go: '/hvac', check: (c) => active(c, 'chiller_trip').length > 0, solve: (c) => [add(running(c)[0]!, 'chiller_trip'), { wait: 5 }] },
      { k: 'predict', go: '/hvac', options: 3, right: 0 },
      { k: 'see', go: '/hvac', fast: 10, check: (c) => running(c).length > 0 && hv(c).sup < 9.5, solve: () => [{ wait: 60 }] },
      { k: 'do', go: '/hvac', check: (c) => !active(c, 'chiller_trip').length, solve: (c) => clear(c, 'chiller_trip') },
      { k: 'do', go: '/hvac', fast: 10, check: (c) => Object.values(hv(c).z).some((z) => z.kp >= 20), solve: () => [{ cmd: 'hvac.tune', target: 'AHU-1', args: { kp: 38, ti: 5 } }, { wait: 5 }] },
      { k: 'quiz', go: '/hvac', options: 3, right: 1 },
      { k: 'do', go: '/hvac', check: (c) => Object.values(hv(c).z).every((z) => z.kp < 10), solve: (c) => Object.values(hv(c).z).some((z) => z.kp >= 10) ? [{ cmd: 'hvac.tune', target: 'AHU-1', args: { auto: true } }, { wait: 5 }] : [] },
    ],
  },
  {
    id: 'water1', system: 'water', steps: [
      { k: 'read', go: '/water' },
      { k: 'do', go: '/water', check: (c) => pump(c).includes(c.selected ?? ''), solve: (c) => [{ select: pump(c)[0]! }] },
      { k: 'quiz', go: '/water', options: 3, right: 1 },
      { k: 'do', go: '/water', check: (c) => active(c, 'water_pump').some((f) => f.target.startsWith('P-W')), solve: (c) => [add(pump(c)[0]!, 'water_pump'), { wait: 5 }] },
      { k: 'predict', go: '/water', options: 3, right: 2 },
      { k: 'see', go: '/water', fast: 10, check: (c) => c.snap.t > c.t0 + 60 && pump(c).length > 0 && wa(c).bar > 3, solve: () => [{ wait: 60 }] },
      { k: 'do', go: '/water', check: (c) => !active(c, 'water_pump').length, solve: (c) => clear(c, 'water_pump') },
      { k: 'do', go: '/water', check: (c) => wa(c).irr > 0, solve: () => [{ cmd: 'water.irrigate', args: { on: true } }, { wait: 10 }] },
      { k: 'quiz', go: '/water', options: 3, right: 0 },
      { k: 'read' },
    ],
  },
  {
    id: 'lifts1', system: 'lifts', steps: [
      { k: 'read', go: '/lifts' },
      { k: 'do', go: '/lifts', check: (c) => did(c, 'lift.call'), solve: () => [{ select: 'LF-1' }, { cmd: 'lift.call', target: 'LF-1', args: { from: 'L0', to: 'L1' } }, { wait: 1 }] },
      { k: 'quiz', go: '/lifts', options: 3, right: 1 },
      { k: 'do', go: '/lifts', check: (c) => ['ES-5', 'ES-6'].some((id) => !lf(c).m[id]!.on), solve: () => [{ cmd: 'belt.run', target: 'ES-5', args: { on: false } }, { wait: 5 }] },
      { k: 'predict', go: '/lifts', options: 3, right: 0 },
      { k: 'do', go: '/lifts', check: (c) => Object.values(lf(c).m).every((m) => m.on), solve: (c) => Object.entries(lf(c).m).filter(([, m]) => !m.on).map(([id]) => ({ cmd: 'belt.run', target: id, args: { on: true } })) },
      { k: 'do', go: '/lifts', fast: 10, check: (c) => active(c, 'lift_drive').length > 0 && Object.values(lf(c).l).some((l) => l.st === 'stuck'), solve: (c) => [...(active(c, 'lift_drive').length ? [] : [add('LF-1', 'lift_drive')]), { wait: 120 }] },
      { k: 'quiz', go: '/lifts', options: 3, right: 2 },
      { k: 'do', go: '/lifts', fast: 10, check: (c) => !active(c, 'lift_drive').length && Object.values(lf(c).l).every((l) => l.st !== 'stuck'), solve: (c) => [{ wait: 300 }, ...clear(c, 'lift_drive'), { wait: 30 }] },
      { k: 'read' },
    ],
  },
  {
    id: 'it1', system: 'it', steps: [
      { k: 'read', go: '/it' },
      { k: 'do', go: '/it', check: (c) => did(c, 'it.test'), solve: () => [{ cmd: 'it.test' }, { wait: 1 }] },
      { k: 'see', go: '/it', check: (c) => net(c).upd.some((u) => u.kind === 'test' && Object.keys(u.hop).length === 9), solve: () => [{ wait: 20 }] },
      { k: 'do', go: '/it', check: (c) => active(c, 'link_down').some((f) => f.target === 'LNK-AODB'), solve: () => [add('LNK-AODB', 'link_down'), { wait: 5 }] },
      { k: 'predict', go: '/it', options: 3, right: 1 },
      { k: 'do', go: '/it', check: (c) => c.snap.t > c.t0 + 15 && net(c).upd.some((u) => u.t >= c.t0 - 1 && Object.keys(u.hop).length === 1), solve: () => [{ cmd: 'it.test' }, { wait: 20 }] },
      { k: 'do', go: '/it', check: (c) => net(c).manual, solve: () => [{ cmd: 'it.manual', args: { on: true } }, { wait: 1 }] },
      { k: 'quiz', go: '/it', options: 3, right: 2 },
      { k: 'do', go: '/it', check: (c) => !net(c).manual && !active(c, 'link_down').length, solve: (c) => [...clear(c, 'link_down'), { cmd: 'it.manual', args: { on: false } }, { wait: 1 }] },
      { k: 'read' },
    ],
  },
  {
    id: 'security1', system: 'security', steps: [
      { k: 'read', go: '/security' },
      { k: 'do', go: '/security', check: (c) => !se(c).auto, solve: () => [{ cmd: 'sec.auto', args: { on: false } }, { wait: 1 }] },
      { k: 'do', go: '/security', check: (c) => !!call(c), solve: () => [add('DR-6', 'door_forced'), { wait: 3 }] },
      { k: 'quiz', go: '/security', options: 3, right: 0 },
      { k: 'do', go: '/security', check: (c) => call(c)?.seen !== undefined, solve: (c) => [{ cmd: 'sec.look', args: { call: call(c)!.id } }, { wait: 1 }] },
      { k: 'do', go: '/security', check: (c) => !!call(c)?.team, solve: (c) => [{ cmd: 'sec.send', args: { call: call(c)!.id } }, { wait: 1 }] },
      { k: 'see', go: '/security', fast: 10, check: (c) => !call(c) && se(c).done.some((x) => x.kind === 'door'), solve: () => [{ wait: 60 }] },
      { k: 'quiz', go: '/security', options: 3, right: 2 },
      { k: 'do', go: '/security', check: (c) => se(c).auto, solve: () => [{ cmd: 'sec.auto', args: { on: true } }, { wait: 1 }] },
      { k: 'read' },
    ],
  },
  {
    id: 'energy1', system: 'energy', steps: [
      { k: 'read', go: '/energy' },
      { k: 'do', go: '/energy', check: (c) => c.selected === 'LZ-CHK', solve: () => [{ select: 'LZ-CHK' }] },
      { k: 'quiz', go: '/energy', options: 3, right: 1 },
      { k: 'do', go: '/energy', check: (c) => active(c, 'lights_off').length > 0, solve: () => [add('LZ-CHK', 'lights_off'), { wait: 10 }] },
      { k: 'predict', go: '/energy', options: 3, right: 1 },
      { k: 'do', go: '/energy', check: (c) => !active(c, 'lights_off').length, solve: (c) => active(c, 'lights_off').map((f) => ({ cmd: 'light.reset', target: f.target })) },
      { k: 'do', go: '/energy', check: (c) => en(c).mode === 'now', solve: () => [{ cmd: 'energy.charge', args: { mode: 'now' } }, { wait: 5 }] },
      { k: 'quiz', go: '/energy', options: 3, right: 0 },
      { k: 'do', go: '/energy', check: (c) => en(c).mode === 'smart', solve: () => [{ cmd: 'energy.charge', args: { mode: 'smart' } }, { wait: 5 }] },
      { k: 'read' },
    ],
  },
];
