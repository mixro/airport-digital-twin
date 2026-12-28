import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { LEVELS } from './site';

/** An air zone with its air handling unit. Powers in kW, air in m³/s, `ua` in kW for each degree. */
export interface AirZone { id: string; tag: string; ahu: string; level: 'B1' | 'L0' | 'L1' | 'L2'; x0: number; z0: number; x1: number; z1: number; vol: number; air: number; fresh: number; sun: number; ua: number; kit: number; feed: string; fire: string[]; ctrl: string; pos: [number, number, number] }
const Z = (id: string, tag: string, n: number, level: AirZone['level'], b: [number, number, number, number], q: [number, number, number, number, number, number], feed: string, fire: string[], ctrl: string, pos: [number, number, number]): AirZone => ({ id, tag, ahu: `AHU-${n}`, level, x0: b[0], z0: b[1], x1: b[2], z1: b[3], vol: q[0], air: q[1], fresh: 0.18, sun: q[2], ua: q[3], kit: q[4], feed, fire, ctrl, pos });
export const AIR_ZONES: AirZone[] = [
  Z('HZ-CHK', 'check-in hall', 1, 'L1', [-165, 650, 165, 682], [100_000, 92, 520, 12, 230, 0], 'LV-T-N', ['FZ-T1'], 'BMS-T', [-60, 20.4, 668]),
  Z('HZ-AIR', 'shops and security', 2, 'L1', [-165, 600, 165, 650], [120_000, 112, 260, 8, 560, 0], 'LV-T-N', ['FZ-T1'], 'BMS-T', [-60, 20.4, 616]),
  Z('HZ-ARR', 'arrivals and reclaim', 3, 'L0', [-165, 600, 165, 682], [135_000, 80, 130, 6, 380, 0], 'LV-T-N', ['FZ-T0'], 'BMS-T', [60, 20.4, 616]),
  Z('HZ-PA', 'pier A', 4, 'L1', [-165, 335, -135, 600], [70_000, 78, 430, 10, 170, 0], 'LV-PA-N', ['FZ-A0', 'FZ-A1'], 'BMS-PA', [-150, 13.9, 520]),
  Z('HZ-PB', 'pier B', 5, 'L1', [135, 335, 165, 600], [70_000, 78, 430, 10, 170, 0], 'LV-PB-N', ['FZ-B0', 'FZ-B1'], 'BMS-PB', [150, 13.9, 520]),
  Z('HZ-OFF', 'offices and lounge', 6, 'L2', [-165, 604, 165, 678], [55_000, 58, 210, 6, 320, 0], 'LV-T-N', ['FZ-T2'], 'BMS-T', [60, 20.4, 668]),
  Z('HZ-BAG', 'baggage basement', 7, 'B1', [-60, 604, 160, 680], [80_000, 42, 0, 1.5, 330, 0], 'LV-BH', ['FZ-BH'], 'BMS-T', [-66, -6, 648]),
];
export const AIRZONE = new Map(AIR_ZONES.map((z) => [z.id, z])), AHU_ZONE = new Map(AIR_ZONES.map((z) => [z.ahu, z]));
export const CHILLERS = [1, 2, 3, 4, 5].map((n) => `CH-${n}`);
/** Cooling power of one chiller in kW, water in the two loops in tonnes. */
export const PLANT = { kw: 3500, chw: 260, cw: 180, flow: 168, tower: 1050 };
export const CRACS = [{ id: 'CRAC-1', tag: 'server room 1, chilled water', dx: false }, { id: 'CRAC-2', tag: 'server room 2, chilled water', dx: false }, { id: 'CRAC-3', tag: 'server room 3, own compressor', dx: true }];

const a = (id: string, kind: string, tag: string, pos: [number, number, number], size: [number, number, number], r: Partial<AssetDef>): AssetDef => ({ id, kind, tag, system: 'hvac', pos, size, level: 'EXT', controller: 'BMS-P', ...r });
const x = (i: number) => 286 + i * 11;
export const hvacPack: Pack = {
  assets: [
    a('CHP-1', 'chillerplant', '', [280, 0, 672], [1.2, 2.2, 1], { feed: 'LV-EC-E', kw: 3 }),
    ...CHILLERS.flatMap((id, i) => [
      a(id, 'chiller', String(i + 1), [x(i), 0, 671], [3.2, 3, 7], { feed: 'LV-EC-N', kw: 640, up: [`CWP-${i + 1}`, `CHWP-${i + 1}`, `CT-${i + 1}`] }),
      a(`CHWP-${i + 1}`, 'chwpump', String(i + 1), [x(i) - 1.6, 0, 658], [1.4, 1.4, 2.2], { feed: 'LV-EC-N', kw: 75 }), a(`CWP-${i + 1}`, 'cwpump', String(i + 1), [x(i) + 1.6, 0, 658], [1.4, 1.4, 2.2], { feed: 'LV-EC-N', kw: 60 }),
      a(`CT-${i + 1}`, 'coolingtower', String(i + 1), [x(i), 12.8, 652], [8, 5.7, 9], { feed: 'LV-EC-N', kw: 37 }),
    ]),
    ...AIR_ZONES.flatMap((z) => [
      a(z.id, 'airzone', z.tag, [(z.x0 + z.x1) / 2, LEVELS[z.level], (z.z0 + z.z1) / 2], [z.x1 - z.x0, 0.3, z.z1 - z.z0], { level: z.level, controller: z.ctrl, up: [z.ahu] }),
      a(z.ahu, 'ahu', z.tag, z.pos, [9, 3.2, 4], { level: z.level === 'B1' ? 'B1' : 'RF', feed: z.feed, kw: Math.round(z.air * 1.15), controller: z.ctrl, up: ['CHP-1'] }),
    ]),
    a('HZ-SRV', 'airzone', 'server room', [-112, LEVELS.B1, 668], [96, 0.3, 24], { level: 'B1', controller: 'BMS-T' }), a('HZ-AOC', 'airzone', 'operations room', [-25, LEVELS.L2, 655], [50, 0.3, 30], { level: 'L2', controller: 'BMS-T' }),
    ...CRACS.map((c, i) => a(c.id, 'crac', c.tag, [-90 + i * 4, LEVELS.B1, 678.5], [2.6, 2, 0.9], { level: 'B1', feed: 'LV-T-E', kw: c.dx ? 38 : 9, controller: 'BMS-T' })), a('SPL-1', 'splitunit', 'operations room', [-48, LEVELS.L2 + 2.6, 641], [2.4, 0.5, 0.8], { level: 'L2', feed: 'LV-T-E', kw: 14, controller: 'BMS-T' }),
  ],
  points: [
    pt('CHP-1', 'chws', '°C', { trend: true }), pt('CHP-1', 'chwr', '°C', { trend: true }), pt('CHP-1', 'cwt', '°C', { trend: true }), pt('CHP-1', 'cooling', 'kW', { trend: true, digits: 0, source: 'calculated' }), pt('CHP-1', 'chwflow', 'l/s', { digits: 0 }), pt('CHP-1', 'cop', '', { digits: 1, source: 'calculated', tech: 2, trend: true }), pt('CHP-1', 'basin', '%', { digits: 0, trend: true }),
    ...CHILLERS.flatMap((id) => [pt(id, 'load', '%', { digits: 0, trend: true }), pt(id, 'kw', 'kW', { digits: 0 }), pt(id, 'hours', 'h', { digits: 0, tech: 2 })]),
    ...AIR_ZONES.flatMap((z) => [pt(z.id, 'temp', '°C', { trend: true }), pt(z.id, 'co2', 'ppm', { trend: true, digits: 0 }), pt(z.id, 'heatin', 'kW', { digits: 0, source: 'calculated', tech: 2 }), pt(z.ahu, 'sat', '°C', { trend: true }), pt(z.ahu, 'fanpct', '%', { digits: 0 }), pt(z.ahu, 'valvepos', '%', { digits: 0, tech: 2, trend: true }), pt(z.ahu, 'filter', 'Pa', { digits: 0, tech: 2 })]),
    pt('HZ-SRV', 'temp', '°C', { trend: true }), pt('HZ-AOC', 'temp', '°C', { trend: true }), ...CRACS.map((c) => pt(c.id, 'run', '', { digits: 0, type: 'DI' })), pt('SPL-1', 'run', '', { digits: 0, type: 'DI' }),
  ],
  alarms: [
    { code: 'HV_CHILLER', prio: 2, system: 'hvac' }, { code: 'HV_CHW', prio: 2, system: 'hvac', delay: 120 }, { code: 'HV_PLANT', prio: 1, system: 'hvac' }, { code: 'HV_CWT', prio: 2, system: 'hvac', delay: 30 }, { code: 'HV_HOT', prio: 3, system: 'hvac', delay: 120 }, { code: 'HV_CO2', prio: 3, system: 'hvac', delay: 180 },
    { code: 'HV_AHU', prio: 3, system: 'hvac', delay: 10 }, { code: 'HV_FILTER', prio: 4, system: 'hvac', delay: 30 }, { code: 'HV_SERVER', prio: 1, system: 'hvac', delay: 10 }, { code: 'HV_SPARE', prio: 3, system: 'hvac', delay: 20 }, { code: 'HV_PUMP', prio: 3, system: 'hvac' }, { code: 'HV_BASIN', prio: 2, system: 'hvac', delay: 30 },
  ],
  faults: [
    { type: 'plant_trip', system: 'hvac', kinds: ['chillerplant'], alarm: 'HV_PLANT' }, { type: 'chiller_trip', system: 'hvac', kinds: ['chiller'], alarm: 'HV_CHILLER' }, { type: 'hvac_pump', system: 'hvac', kinds: ['chwpump', 'cwpump'], alarm: 'HV_PUMP' }, { type: 'towerfan_fail', system: 'hvac', kinds: ['coolingtower'], alarm: 'HV_PUMP' },
    { type: 'ahu_belt', system: 'hvac', kinds: ['ahu'], alarm: 'HV_AHU' }, { type: 'filter_dirty', system: 'hvac', kinds: ['ahu'], alarm: 'HV_FILTER' }, { type: 'valve_stuck', system: 'hvac', kinds: ['ahu'] }, { type: 'temp_drift', system: 'hvac', kinds: ['airzone'] }, { type: 'crac_fail', system: 'hvac', kinds: ['crac', 'splitunit'], alarm: 'HV_SPARE' },
  ],
};
