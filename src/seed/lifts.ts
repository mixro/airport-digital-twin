import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { ESCALATORS, LEVELS, LIFTS, WALKS, type Level } from './site';

export interface LiftDef { id: string; group: string; floors: Level[]; x: number; z: number; feed: string; fire: string[] }
export const LIFT_DEFS: LiftDef[] = LIFTS.map((l) => { const pier = l.z < 600; return { ...l, group: l.id === 'LF-1' || l.id === 'LF-2' ? 'W' : pier ? (l.x < 0 ? 'PA' : 'PB') : 'E', floors: pier ? ['L0', 'L1'] : ['B1', 'L0', 'L1', 'L2'], feed: pier ? `LV-P${l.x < 0 ? 'A' : 'B'}-E` : 'LV-T-E', fire: pier ? [`FZ-${l.x < 0 ? 'A' : 'B'}0`, `FZ-${l.x < 0 ? 'A' : 'B'}1`] : ['FZ-T0', 'FZ-T1', 'FZ-T2'] }; });
export const LIFT_GROUPS = ['W', 'E', 'PA', 'PB'];
export const LIFT = { speed: 1.6, acc: 0.9, cap: 21, door: 3 };
/** Escalators and moving walks. `way` marks the walking route that needs it. */
export interface BeltDef { id: string; kind: 'escalator' | 'movingwalk'; len: number; dir: string; feed: string; fire: string[]; way?: string }
export const MOVERS: BeltDef[] = [
  ...ESCALATORS.map((e): BeltDef => ({ id: e.id, kind: 'escalator', len: 15, dir: e.from === 'L0' ? 'up' : 'down', feed: 'LV-T-N', fire: ['FZ-T0', 'FZ-T1'], ...(e.id === 'ES-5' ? { way: '1' } : e.id === 'ES-6' ? { way: '2' } : {}) })),
  ...WALKS.map((w, i): BeltDef => ({ id: w.id, kind: 'movingwalk', len: w.z1 - w.z0, dir: i % 2 ? 'south' : 'north', feed: `LV-P${w.x < 0 ? 'A' : 'B'}-N`, fire: w.x < 0 ? ['FZ-A0', 'FZ-A1'] : ['FZ-B0', 'FZ-B1'], way: 'abcd'[i]! })),
];
export const MOVER = new Map(MOVERS.map((m) => [m.id, m]));
const a = (r: Partial<AssetDef> & Pick<AssetDef, 'id' | 'kind' | 'tag' | 'pos'>): AssetDef => ({ system: 'lifts', controller: 'LMS-1', ...r });
export const liftPack: Pack = {
  assets: [
    ...LIFT_DEFS.map((l) => a({ id: l.id, kind: 'lift', tag: l.id.slice(3), pos: [l.x, LEVELS.L0, l.z], size: [2.6, 3, 2.8], level: 'L1', feed: l.feed, kw: 18 })),
    ...ESCALATORS.map((e) => a({ id: e.id, kind: 'escalator', tag: e.id.slice(3), pos: [e.x, Math.min(LEVELS[e.from], LEVELS[e.to]), e.z], size: [1.4, 6, 13], level: e.from === 'L1' && e.to === 'L2' ? 'L1' : e.from === 'L2' ? 'L1' : 'L0', feed: 'LV-T-N', kw: 11 })),
    ...WALKS.map((w) => a({ id: w.id, kind: 'movingwalk', tag: w.id.slice(3), pos: [w.x, LEVELS.L1, (w.z0 + w.z1) / 2], size: [1.6, 1, w.z1 - w.z0], level: 'L1', feed: `LV-P${w.x < 0 ? 'A' : 'B'}-N`, kw: 24 })),
    a({ id: 'LMS-1', kind: 'liftcontrol', tag: '', pos: [-18, LEVELS.L2, 641], size: [1, 2, 0.6], level: 'L2', feed: 'UPS-T', kw: 1 }),
  ],
  points: [
    ...LIFT_DEFS.flatMap((l) => [pt(l.id, 'height', 'm', { digits: 1 }), pt(l.id, 'riders', '', { digits: 0 }), pt(l.id, 'trips', '', { digits: 0, source: 'calculated', tech: 2 })]),
    ...LIFT_GROUPS.map((g) => pt('LMS-1', `wait${g}`, 's', { digits: 0, trend: true, source: 'calculated' })), ...MOVERS.flatMap((m) => [pt(m.id, 'speed', 'm/s', { digits: 2, trend: true }), pt(m.id, 'load', '%', { digits: 0, trend: true, source: 'calculated' })]),
  ],
  alarms: [{ code: 'LI_STUCK', prio: 1, system: 'lifts' }, { code: 'LI_DOOR', prio: 3, system: 'lifts', delay: 30 }, { code: 'LI_STOP', prio: 3, system: 'lifts' }, { code: 'LI_WAIT', prio: 3, system: 'lifts', delay: 120 }, { code: 'LI_RECALL', prio: 2, system: 'lifts' }],
  faults: [{ type: 'lift_drive', system: 'lifts', kinds: ['lift'], alarm: 'LI_STUCK' }, { type: 'lift_door', system: 'lifts', kinds: ['lift'], alarm: 'LI_DOOR' }, { type: 'chain_fault', system: 'lifts', kinds: ['escalator', 'movingwalk'], alarm: 'LI_STOP' }],
};
