import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';

/** Shares of the parties on the way to the airport and on the way home. */
export const MODES = ['drop', 'park', 'taxi', 'bus'] as const;
export type Mode = (typeof MODES)[number];
export const SHARE: Record<'in' | 'out', Record<Mode, number>> = { in: { drop: 0.35, park: 0.25, taxi: 0.22, bus: 0.18 }, out: { drop: 0.28, park: 0.22, taxi: 0.27, bus: 0.23 } };
export const LAND = { cap: 2300, bays: 44, stop: 150, park: 1000, busEvery: 480, busSeats: 80, taxi: 270, rank: 36 };
const a = (id: string, kind: string, pos: [number, number, number], size: [number, number, number], r: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag: '', system: 'landside', pos, size, level: 'EXT', ...r });
export const landsidePack: Pack = {
  assets: [
    a('ROAD-1', 'accessroad', [230, 0, 850], [12, 0.6, 180]), a('KERB-1', 'kerb', [0, 6, 694], [300, 2, 8], { up: ['ROAD-1'] }), a('PBG-1', 'barrier', [0, 0, 757], [16, 1.6, 4], { feed: 'LV-T-N', kw: 2, up: ['ROAD-1'] }),
    a('TAXI-1', 'taxirank', [120, 0, 718], [70, 0.6, 5], { up: ['ROAD-1'] }), a('BUS-1', 'busstop', [-120, 0, 718], [40, 3.2, 5], { up: ['ROAD-1'] }),
  ],
  points: [
    pt('ROAD-1', 'flowveh', '/h', { digits: 0, trend: true }), pt('ROAD-1', 'speed', 'km/h', { digits: 0, trend: true }), pt('ROAD-1', 'roaddelay', 'min', { trend: true, source: 'calculated' }), pt('KERB-1', 'used', '%', { digits: 0, trend: true }),
    pt('CARPARK-1', 'used', '%', { digits: 0, trend: true }), pt('PBG-1', 'queue', '', { digits: 0 }), pt('TAXI-1', 'wait', 'min', { digits: 0, trend: true, source: 'calculated' }), pt('TAXI-1', 'queue', '', { digits: 0 }), pt('BUS-1', 'wait', 'min', { digits: 0, trend: true, source: 'calculated' }), pt('BUS-1', 'queue', '', { digits: 0 }),
  ],
  alarms: [{ code: 'LS_ROAD', prio: 3, system: 'landside', delay: 60 }, { code: 'LS_KERB', prio: 4, system: 'landside', delay: 300 }, { code: 'LS_PARK', prio: 3, system: 'landside', delay: 30 }, { code: 'LS_TAXI', prio: 4, system: 'landside', delay: 120 }],
  faults: [{ type: 'road_accident', system: 'landside', kinds: ['accessroad'], alarm: 'LS_ROAD', severity: true }, { type: 'barrier_fail', system: 'landside', kinds: ['barrier'], alarm: 'LS_PARK' }, { type: 'taxi_short', system: 'landside', kinds: ['taxirank'], alarm: 'LS_TAXI' }],
};
