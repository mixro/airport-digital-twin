import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { LEVELS } from './site';

/** Light zones. `day` is the share of the light that the sun can replace. `kw` is the power at full light. */
export interface LightZone { id: string; tag: string; kw: number; day: number; feed: string; back?: string; min: number; x0: number; z0: number; x1: number; z1: number; level: AssetDef['level']; clock: 'open' | 'night' | 'office'; zone?: string }
export const LIGHTS: LightZone[] = [
  { id: 'LZ-CHK', tag: 'check-in hall', kw: 96, day: 0.75, feed: 'LV-T-N', back: 'LV-T-E', min: 30, x0: -165, z0: 650, x1: 165, z1: 682, level: 'L1', clock: 'open', zone: 'HZ-CHK' }, { id: 'LZ-AIR', tag: 'shops and security', kw: 170, day: 0.35, feed: 'LV-T-N', back: 'LV-T-E', min: 30, x0: -165, z0: 600, x1: 165, z1: 650, level: 'L1', clock: 'open', zone: 'HZ-AIR' },
  { id: 'LZ-ARR', tag: 'arrivals', kw: 190, day: 0.2, feed: 'LV-T-N', back: 'LV-T-E', min: 30, x0: -165, z0: 600, x1: 165, z1: 682, level: 'L0', clock: 'open', zone: 'HZ-ARR' }, { id: 'LZ-PA', tag: 'pier A', kw: 84, day: 0.8, feed: 'LV-PA-N', back: 'LV-PA-E', min: 25, x0: -165, z0: 335, x1: -135, z1: 600, level: 'L1', clock: 'open', zone: 'HZ-PA' },
  { id: 'LZ-PB', tag: 'pier B', kw: 84, day: 0.8, feed: 'LV-PB-N', back: 'LV-PB-E', min: 25, x0: 135, z0: 335, x1: 165, z1: 600, level: 'L1', clock: 'open', zone: 'HZ-PB' }, { id: 'LZ-OFF', tag: 'offices', kw: 90, day: 0.45, feed: 'LV-T-N', back: 'LV-T-E', min: 10, x0: -165, z0: 604, x1: 165, z1: 678, level: 'L2', clock: 'office' },
  { id: 'LZ-BAG', tag: 'baggage basement', kw: 70, day: 0, feed: 'LV-BH', min: 40, x0: -60, z0: 604, x1: 160, z1: 680, level: 'B1', clock: 'open' }, { id: 'LZ-APR', tag: 'apron masts', kw: 118, day: 1, feed: 'LV-PA-E', min: 0, x0: -400, z0: 325, x1: 430, z1: 600, level: 'EXT', clock: 'night' }, { id: 'LZ-RD', tag: 'road and parking', kw: 46, day: 1, feed: 'LV-T-N', min: 0, x0: -170, z0: 700, x1: 170, z1: 900, level: 'EXT', clock: 'night' },
];
export const CHARGERS = 26, CHARGER_KW = 22;
/** Price in units for each kWh by local hour, and grams of CO₂ for each kWh from the grid. */
export const PRICE = (h: number) => (h >= 18 && h < 22 ? 0.19 : h >= 7 && h < 18 ? 0.14 : 0.08), GRID_CO2 = 430, JET_CO2 = 3.16;
/** Power of the whole airport on a normal clear day, MW for each hour. Measured in a simulated clear day with seed 1. */
export const NORMAL_MW = [3.7, 3.6, 3.45, 3.4, 3.55, 4.0, 4.4, 4.5, 4.6, 4.4, 4.1, 4.1, 4.3, 4.45, 4.5, 4.4, 4.4, 4.35, 4.9, 4.9, 4.4, 4.7, 4.3, 3.85];
export const USERS = ['cooling', 'light', 'baggage', 'airfield', 'stands', 'it', 'water', 'lifts', 'terminal', 'charging', 'fuel', 'other'] as const;
export type User = (typeof USERS)[number];
const a = (id: string, kind: string, tag: string, pos: [number, number, number], size: [number, number, number], level: AssetDef['level'], r: Partial<AssetDef>): AssetDef => ({ id, kind, tag, system: 'energy', pos, size, level, controller: 'EMS-1', ...r });
export const energyPack: Pack = {
  assets: [
    ...LIGHTS.map((z) => a(z.id, 'lightzone', z.tag, [(z.x0 + z.x1) / 2, z.level && z.level in LEVELS ? LEVELS[z.level as 'L1'] : 0, (z.z0 + z.z1) / 2], [z.x1 - z.x0, 0.3, z.z1 - z.z0], z.level, { feed: z.feed, kw: z.kw })),
    a('LCP-1', 'lightpanel', '', [-104, -6, 661], [2, 2.1, 0.8], 'B1', { feed: 'LV-T-E', kw: 1 }), a('EML-1', 'emergencylight', '', [-107, -6, 661], [2, 2.1, 0.8], 'B1', { feed: 'LV-T-E', kw: 4 }), a('EVC-1', 'vehiclecharger', '', [-232, 0, 566], [30, 2, 2], 'EXT', { feed: 'LV-PA-N', kw: 0 }), a('EMS-1', 'energymeter', '', [274, 0, 664], [1, 2.1, 0.8], 'EXT', { feed: 'UPS-T', kw: 1 }), a('LUX-1', 'luxsensor', '', [40, 19.2, 640], [0.4, 0.5, 0.4], 'RF', { feed: 'UPS-T', kw: 0 }),
  ],
  points: [
    ...LIGHTS.map((z) => pt(z.id, 'light', '%', { digits: 0, trend: true })), pt('LUX-1', 'lux', 'lx', { digits: 0, trend: true }), pt('EML-1', 'charge', '%', { digits: 0 }), pt('EVC-1', 'kw', 'kW', { digits: 0, trend: true }), pt('EVC-1', 'charge', '%', { digits: 0, trend: true }),
    pt('EMS-1', 'mw', 'MW', { digits: 2, trend: true }), pt('EMS-1', 'price', '/h', { digits: 0, trend: true, source: 'calculated' }), pt('EMS-1', 'carbon', 'kg/h', { digits: 0, trend: true, source: 'calculated' }), pt('EMS-1', 'today', 'MWh', { digits: 1, source: 'calculated' }), pt('EMS-1', 'normal', '%', { digits: 0, trend: true, source: 'calculated' }),
  ],
  alarms: [{ code: 'EN_LAMPS', prio: 3, system: 'energy', delay: 10 }, { code: 'EN_SENSOR', prio: 4, system: 'energy', delay: 60 }, { code: 'EN_EMERGENCY', prio: 2, system: 'energy', delay: 5 }, { code: 'EN_PEAK', prio: 4, system: 'energy', delay: 300 }],
  faults: [{ type: 'lights_off', system: 'energy', kinds: ['lightzone'], alarm: 'EN_LAMPS' }, { type: 'lux_stuck', system: 'energy', kinds: ['luxsensor'], alarm: 'EN_SENSOR' }, { type: 'emergency_battery', system: 'energy', kinds: ['emergencylight'], alarm: 'EN_EMERGENCY' }],
};
