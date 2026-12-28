import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';

/** The lowest part of the airfield: rain from 12 hectares of concrete runs to one pumping station. */
export const DRAIN = { area: 120_000, runoff: 0.9, store: 420, pump: 1800, edge: 'B-960~B-700', x: -830, z: 235, pond: 39_000 };
export const DRAIN_PUMPS = ['P-D1', 'P-D2', 'P-D3'];
const a = (id: string, kind: string, tag: string, x: number, z: number, size: [number, number, number], r: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag, system: 'water', pos: [x, 0, z], size, level: 'EXT', ...r });
export const waterPack: Pack = {
  assets: [
    a('SMP-1', 'drainsump', '', DRAIN.x, DRAIN.z, [14, 0.6, 8]), ...DRAIN_PUMPS.map((id, i) => a(id, 'drainpump', String(i + 1), DRAIN.x - 5 + i * 5, DRAIN.z, [2.2, 1.8, 2.2], { feed: 'LV-AF', kw: 55 })),
    a('OS-1', 'oilseparator', '', -1150, 470, [18, 1.2, 9]), a('GV-1', 'outletgate', '', -1404, 480, [2, 2.6, 5], { feed: 'LV-FU', kw: 2 }),
  ],
  points: [
    pt('SMP-1', 'level', '%', { digits: 0, trend: true }), pt('SMP-1', 'inflow', 'm³/h', { digits: 0, trend: true, source: 'calculated' }), pt('SMP-1', 'depth', 'mm', { digits: 0, trend: true, source: 'calculated' }), ...DRAIN_PUMPS.map((id) => pt(id, 'flow', 'm³/h', { digits: 0 })),
    pt('OS-1', 'oil', 'l', { digits: 0, trend: true }), pt('POND-1', 'level', '%', { digits: 0, trend: true }), pt('POND-1', 'oil', 'mg/l', { digits: 1, trend: true }), pt('GV-1', 'outlet', '', { digits: 0 }), pt('GV-1', 'offsite', 'l', { digits: 0, source: 'calculated' }),
  ],
  alarms: [{ code: 'WA_FLOOD', prio: 2, system: 'water' }, { code: 'WA_SUMP', prio: 2, system: 'water', delay: 20 }, { code: 'WA_PUMP', prio: 3, system: 'water' }, { code: 'WA_OIL', prio: 2, system: 'water' }, { code: 'WA_OFFSITE', prio: 1, system: 'water' }, { code: 'WA_SEP', prio: 3, system: 'water', delay: 10 }],
  faults: [{ type: 'drain_pump', system: 'water', kinds: ['drainpump'], alarm: 'WA_PUMP' }, { type: 'gate_stuck', system: 'water', kinds: ['outletgate'], alarm: 'WA_OFFSITE' }],
};
