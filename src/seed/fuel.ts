import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { STANDS, TANKS } from './site';

type XZ = [number, number];
/** The hydrant ring: five valves and four pipe sections. A leak in one section can be cut out, because fuel can come from both sides. */
export const SECTIONS: { id: string; tag: string; pier?: 'A' | 'B'; way: XZ[]; ends: [string, string] }[] = [
  { id: 'HS-1', tag: 'to the piers', way: [[-930, 520], [-600, 520], [-600, 470], [-330, 470]], ends: ['V-1', 'V-2'] },
  { id: 'HS-2', tag: 'pier A', pier: 'A', way: [[-330, 470], [-190, 470], [-190, 345], [-110, 345], [-110, 470], [0, 470]], ends: ['V-2', 'V-3'] },
  { id: 'HS-3', tag: 'pier B', pier: 'B', way: [[0, 470], [110, 470], [110, 345], [190, 345], [190, 470], [330, 470]], ends: ['V-3', 'V-4'] },
  { id: 'HS-4', tag: 'back to the farm', way: [[330, 470], [330, 312], [-620, 312], [-620, 505], [-920, 505]], ends: ['V-4', 'V-5'] },
];
export const VALVES: { id: string; pos: XZ }[] = [{ id: 'V-1', pos: [-930, 522] }, { id: 'V-2', pos: [-330, 470] }, { id: 'V-3', pos: [0, 470] }, { id: 'V-4', pos: [330, 470] }, { id: 'V-5', pos: [-920, 505] }];
export const FUEL_PUMPS = ['P-F1', 'P-F2', 'P-F3'];
/** Contact stands have a hydrant pit in the ground. */
export const PITS = STANDS.filter((s) => s.contact);
export const TANK_M3 = 3050;
export const PUMP_LMIN = 5000, TRUCK_L = 38000, ROAD_TANKER_L = 40000;
/** Speed of fuelling in kg a minute at full pressure. */
export const FUEL_RATE = { C: 1050, E: 1900 } as const;

const a = (id: string, kind: string, tag: string, pos: [number, number, number], size: [number, number, number], x: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag, system: 'fuel', pos, size, level: 'EXT', controller: 'FMS-1', ...x });
export const fuelPack: Pack = {
  assets: [
    a('FUEL-1', 'fuelfarm', '', [-930, 0, 455], [150, 0.4, 20]),
    ...FUEL_PUMPS.map((id, i) => a(id, 'fuelpump', String(i + 1), [-960 + i * 6, 0, 512], [2.4, 1.5, 1.2], { feed: 'LV-FU', kw: 110 })),
    a('FF-1', 'fuelfilter', '1', [-938, 0, 512], [2, 2.6, 2]), a('FF-2', 'fuelfilter', '2', [-934, 0, 512], [2, 2.6, 2]),
    a('BAY-1', 'fuelbay', '1', [-905, 0, 522], [14, 0.3, 4.5], { feed: 'LV-FU', kw: 30 }), a('BAY-2', 'fuelbay', '2', [-905, 0, 530], [14, 0.3, 4.5], { feed: 'LV-FU', kw: 30 }),
    ...SECTIONS.map((s) => { const xs = s.way.map((p) => p[0]), zs = s.way.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs); return a(s.id, 'hydrantpipe', s.tag, [(x0 + x1) / 2, -2, (z0 + z1) / 2], [x1 - x0 + 1, 0.8, z1 - z0 + 1], { level: 'UG' }); }),
    ...VALVES.map((v) => a(v.id, 'fuelvalve', v.id.slice(2), [v.pos[0], -1, v.pos[1]], [3, 1.4, 3])),
    ...PITS.map((s) => a(`PIT-${s.id}`, 'pit', s.id, [s.nose[0] - s.heading[0] * 19 - s.heading[1] * 11, 0, s.nose[1] - s.heading[1] * 19 + s.heading[0] * 11], [1.2, 0.15, 1.2])),
    a('CP-1', 'cathodic', '', [-895, 0, 512], [1, 1.6, 0.8], { feed: 'LV-FU', kw: 1 }), a('FMS-1', 'fuelplc', '', [-890, 0, 512], [1.4, 2, 0.8], { feed: 'LV-FU', kw: 1 }),
  ],
  points: [
    pt('FUEL-1', 'stock', 'm³', { digits: 0, trend: true, source: 'calculated' }), pt('FUEL-1', 'fuelflow', 'l/min', { digits: 0, trend: true }), pt('FUEL-1', 'bar', 'bar', { digits: 1, trend: true }), pt('FUEL-1', 'rho', 'kg/l', { digits: 3 }), pt('FUEL-1', 'imbalance', 'l', { digits: 0, source: 'calculated', tech: 2 }), pt('FUEL-1', 'given', 't', { digits: 0, source: 'calculated', trend: true }),
    ...TANKS.flatMap((k) => [pt(k.id, 'level', '%', { digits: 1, trend: true }), pt(k.id, 'volume', 'm³', { digits: 0, source: 'calculated' }), pt(k.id, 'watercut', 'l', { digits: 0 })]),
    ...FUEL_PUMPS.map((id) => pt(id, 'fuelflow', 'l/min', { digits: 0 })), ...['FF-1', 'FF-2'].map((id) => pt(id, 'dp', 'bar', { digits: 2 })),
    ...SECTIONS.map((s) => pt(s.id, 'bar', 'bar', { digits: 2, trend: true })), pt('CP-1', 'potential', 'mV', { digits: 0 }),
  ],
  alarms: [
    { code: 'FU_ESD', prio: 2, system: 'fuel' }, { code: 'FU_LEAK', prio: 1, system: 'fuel' }, { code: 'FU_PRESS', prio: 2, system: 'fuel', delay: 30 }, { code: 'FU_LOW', prio: 2, system: 'fuel', delay: 10 }, { code: 'FU_HIGH', prio: 1, system: 'fuel' }, { code: 'FU_WATER', prio: 2, system: 'fuel' },
    { code: 'FU_FILTER', prio: 3, system: 'fuel', delay: 10 }, { code: 'FU_CP', prio: 3, system: 'fuel', delay: 10 }, { code: 'FU_SPILL', prio: 1, system: 'fuel' }, { code: 'FU_PUMP', prio: 2, system: 'fuel' },
  ],
  faults: [
    { type: 'pump_trip', system: 'fuel', kinds: ['fuelpump'], alarm: 'FU_PUMP' }, { type: 'hydrant_leak', system: 'fuel', kinds: ['hydrantpipe'], alarm: 'FU_LEAK', severity: true }, { type: 'fuel_spill', system: 'fuel', kinds: ['pit'], alarm: 'FU_SPILL', severity: true },
    { type: 'tank_water', system: 'fuel', kinds: ['fueltank'], alarm: 'FU_WATER' }, { type: 'overfill', system: 'fuel', kinds: ['fueltank'], alarm: 'FU_HIGH' }, { type: 'filter_block', system: 'fuel', kinds: ['fuelfilter'], alarm: 'FU_FILTER' }, { type: 'cp_fail', system: 'fuel', kinds: ['cathodic'], alarm: 'FU_CP' },
  ],
};
