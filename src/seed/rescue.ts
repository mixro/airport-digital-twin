import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';

/** Rescue and fire fighting vehicles. The number of ready foam tenders gives the fire category of the airport. */
export interface RescueUnit { id: string; tag: string; kind: 'tender' | 'command'; water: number; foam: number; x: number }
export const UNITS: RescueUnit[] = [
  { id: 'RFF-1', tag: '1', kind: 'tender', water: 12000, foam: 1500, x: -27 }, { id: 'RFF-2', tag: '2', kind: 'tender', water: 12000, foam: 1500, x: -9 }, { id: 'RFF-3', tag: '3', kind: 'tender', water: 12000, foam: 1500, x: 9 }, { id: 'RIV-1', tag: '4', kind: 'command', water: 2000, foam: 200, x: 27 },
];
export const UNIT = new Map(UNITS.map((u) => [u.id, u]));
/** Response time to the end of each runway: the goal and the longest time allowed. */
export const RESPONSE = { goal: 120, max: 180 };
export const rescuePack: Pack = {
  assets: [
    ...UNITS.map((u): AssetDef => ({ id: u.id, kind: u.kind === 'tender' ? 'rescuetruck' : 'rescuecommand', tag: u.tag, system: 'rescue', pos: [u.x, 0, -222], size: [4, 4, 12], level: 'EXT' })),
    { id: 'CREW-1', kind: 'firecrew', tag: '', system: 'rescue', pos: [0, 0, -244], size: [12, 0.3, 6], level: 'EXT' },
  ],
  points: [pt('CREW-1', 'category', '', { digits: 0, trend: true, source: 'calculated' }), pt('CREW-1', 'response', 's', { digits: 0, source: 'calculated' }), ...UNITS.map((u) => pt(u.id, 'water', 'l', { digits: 0 }))],
  alarms: [{ code: 'RE_CATEGORY', prio: 2, system: 'rescue', delay: 5 }, { code: 'RE_CALL', prio: 1, system: 'rescue' }, { code: 'RE_LATE', prio: 1, system: 'rescue' }, { code: 'RE_VEHICLE', prio: 3, system: 'rescue' }],
  faults: [{ type: 'rff_out', system: 'rescue', kinds: ['rescuetruck', 'rescuecommand'], alarm: 'RE_VEHICLE' }, { type: 'crew_short', system: 'rescue', kinds: ['firecrew'], alarm: 'RE_CATEGORY' }, { type: 'aircraft_fire', system: 'rescue', kinds: ['runway'], alarm: 'RE_CALL', severity: true }],
};
