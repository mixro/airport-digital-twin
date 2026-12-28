import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';

/** Tanks in m³. */
export const WATER = { tank: 600, hot: 30, sump: 60, basin: 900, reuse: 400, booster: 90, sewage: 70, reactor: 60 };
export const BOOSTERS = ['P-W1', 'P-W2', 'P-W3'], SEWAGE = ['P-S1', 'P-S2'], BLOWERS = ['BL-1', 'BL-2'];
const a = (id: string, kind: string, tag: string, x: number, z: number, size: [number, number, number], r: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag, system: 'water', pos: [x, 0, z], size, level: 'EXT', controller: 'PLC-W', ...r });
export const utilityPack: Pack = {
  assets: [
    a('WIN-1', 'waterintake', '', 392, 700, [5, 1.8, 3]), a('WT-1', 'watertank', '1', 376, 672, [11, 8, 11], { up: ['WIN-1'] }), a('WT-2', 'watertank', '2', 376, 688, [11, 8, 11], { up: ['WIN-1'] }),
    ...BOOSTERS.map((id, i) => a(id, 'boosterpump', String(i + 1), 360, 668 + i * 4, [2.4, 1.5, 1.4], { feed: 'LV-EC-E', kw: 22, up: ['WT-1', 'WT-2'] })), a('HWT-1', 'hotwater', '', -76, 630, [3, 4, 3], { pos: [-76, -6, 630], level: 'B1', feed: 'LV-T-E', kw: 90, up: ['P-W1'] }),
    a('SPS-1', 'sewagestation', '', -60, 716, [6, 1.2, 5]), ...SEWAGE.map((id, i) => a(id, 'sewagepump', String(i + 1), -61.5 + i * 3, 716, [1, 1.6, 1], { feed: 'LV-T-E', kw: 18, up: ['SPS-1'] })),
    a('WWT-1', 'treatment', '', -715, 540, [82, 2.8, 22], { feed: 'LV-FU', kw: 12, up: ['P-S1'] }), ...BLOWERS.map((id, i) => a(id, 'blower', String(i + 1), -690, 606 + i * 5, [3, 2, 2.4], { feed: 'LV-FU', kw: 30 })), a('RWT-1', 'reusetank', '', -735, 660, [18, 9, 18], { up: ['WWT-1'] }), a('IRR-1', 'irrigation', '', -720, 652, [3, 1.6, 2], { feed: 'LV-FU', kw: 15, up: ['RWT-1'] }),
    a('AWS-1', 'aircraftwaste', '', -300, 606, [9, 4, 6], { feed: 'LV-PA-E', kw: 11 }), a('SWC-1', 'compactor', 'terminal', 176, 690, [7, 3, 3], { feed: 'LV-T-N', kw: 11 }), a('SWC-2', 'compactor', 'aircraft waste', 190, 690, [7, 3, 3], { feed: 'LV-T-N', kw: 11 }),
  ],
  points: [
    pt('WIN-1', 'flow', 'm³/h', { digits: 0, trend: true }), pt('WIN-1', 'today', 'm³', { digits: 0, source: 'calculated' }), pt('WT-1', 'level', '%', { digits: 0, trend: true }), pt('WT-2', 'level', '%', { digits: 0, trend: true }), pt('P-W1', 'bar', 'bar', { trend: true }), pt('P-W1', 'demand', 'm³/h', { digits: 0, trend: true, source: 'calculated' }),
    pt('HWT-1', 'temp', '°C', { trend: true }), pt('HWT-1', 'level', '%', { digits: 0 }), pt('SPS-1', 'level', '%', { digits: 0, trend: true }), pt('SPS-1', 'inflow', 'm³/h', { digits: 0, source: 'calculated' }), pt('WWT-1', 'oxygen', 'mg/l', { trend: true }), pt('WWT-1', 'quality', '%', { digits: 0, trend: true }), pt('WWT-1', 'flow', 'm³/h', { digits: 0 }), pt('RWT-1', 'level', '%', { digits: 0, trend: true }), pt('IRR-1', 'flow', 'm³/h', { digits: 0 }),
    pt('AWS-1', 'level', '%', { digits: 0, trend: true }), pt('SWC-1', 'level', '%', { digits: 0, trend: true }), pt('SWC-2', 'level', '%', { digits: 0, trend: true }),
  ],
  alarms: [{ code: 'WS_INTAKE', prio: 2, system: 'water', delay: 10 }, { code: 'WS_LOW', prio: 2, system: 'water', delay: 20 }, { code: 'WS_PRESSURE', prio: 2, system: 'water', delay: 20 }, { code: 'WS_PUMP', prio: 3, system: 'water' }, { code: 'WS_LEAK', prio: 3, system: 'water', delay: 300 }, { code: 'WS_HOT', prio: 3, system: 'water', delay: 300 }, { code: 'WS_SEWAGE', prio: 2, system: 'water', delay: 20 }, { code: 'WS_QUALITY', prio: 3, system: 'water', delay: 60 }, { code: 'WS_WASTE', prio: 4, system: 'water', delay: 30 }],
  faults: [{ type: 'city_water', system: 'water', kinds: ['waterintake'], alarm: 'WS_INTAKE' }, { type: 'water_pump', system: 'water', kinds: ['boosterpump', 'sewagepump', 'blower', 'irrigation'], alarm: 'WS_PUMP' }, { type: 'pipe_leak', system: 'water', kinds: ['watertank'], alarm: 'WS_LEAK', severity: true }, { type: 'heater_fail', system: 'water', kinds: ['hotwater'], alarm: 'WS_HOT' }, { type: 'compactor_jam', system: 'water', kinds: ['compactor'], alarm: 'WS_WASTE' }],
};
