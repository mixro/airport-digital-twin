import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { LEVELS, type Level } from './site';

/** What a zone does to the airport when people must leave it. */
export type Effect = 'pier' | 'arrivals' | 'departures' | 'bags' | 'none';
export interface FireZone { id: string; tag: string; level: Level; x0: number; z0: number; x1: number; z1: number; effect: Effect; pier?: 'A' | 'B'; fan: string; feed: string; h: number }
export const FIRE_ZONES: FireZone[] = [
  { id: 'FZ-A0', tag: 'pier A ground', level: 'L0', x0: -165, z0: 335, x1: -135, z1: 598, effect: 'pier', pier: 'A', fan: 'SF-A', feed: 'LV-PA-E', h: 4.5 }, { id: 'FZ-A1', tag: 'pier A gates', level: 'L1', x0: -165, z0: 335, x1: -135, z1: 598, effect: 'pier', pier: 'A', fan: 'SF-A', feed: 'LV-PA-E', h: 5 },
  { id: 'FZ-B0', tag: 'pier B ground', level: 'L0', x0: 135, z0: 335, x1: 165, z1: 598, effect: 'pier', pier: 'B', fan: 'SF-B', feed: 'LV-PB-E', h: 4.5 }, { id: 'FZ-B1', tag: 'pier B gates', level: 'L1', x0: 135, z0: 335, x1: 165, z1: 598, effect: 'pier', pier: 'B', fan: 'SF-B', feed: 'LV-PB-E', h: 5 },
  { id: 'FZ-T0', tag: 'arrivals hall', level: 'L0', x0: -165, z0: 600, x1: 165, z1: 682, effect: 'arrivals', fan: 'SF-T', feed: 'LV-T-E', h: 5 }, { id: 'FZ-T1', tag: 'departures hall', level: 'L1', x0: -165, z0: 600, x1: 165, z1: 682, effect: 'departures', fan: 'SF-T', feed: 'LV-T-E', h: 5.5 },
  { id: 'FZ-T2', tag: 'offices', level: 'L2', x0: -165, z0: 604, x1: 165, z1: 680, effect: 'none', fan: 'SF-T', feed: 'LV-T-E', h: 4 }, { id: 'FZ-BH', tag: 'baggage basement', level: 'B1', x0: -60, z0: 604, x1: 160, z1: 680, effect: 'bags', fan: 'SF-P', feed: 'LV-T-E', h: 5 },
  { id: 'FZ-PL', tag: 'plant rooms', level: 'B1', x0: -160, z0: 604, x1: -64, z1: 680, effect: 'none', fan: 'SF-P', feed: 'LV-T-E', h: 4.5 },
];
export const FZONE = new Map(FIRE_ZONES.map((z) => [z.id, z]));
export const FANS: { id: string; tag: string; pos: [number, number, number]; feed: string }[] = [{ id: 'SF-A', tag: 'pier A', pos: [-150, 13, 470], feed: 'LV-PA-E' }, { id: 'SF-B', tag: 'pier B', pos: [150, 13, 470], feed: 'LV-PB-E' }, { id: 'SF-T', tag: 'terminal', pos: [0, 19, 640], feed: 'LV-T-E' }, { id: 'SF-P', tag: 'basement', pos: [-62, -6, 676], feed: 'LV-T-E' }];
/** The cause-and-effect plan: what the alarm must do, and how many seconds the proof may take. */
export type FxKey = 'voice' | 'exits' | 'doors' | 'escalators' | 'lifts' | 'hvac' | 'dampers' | 'fan' | 'pump' | 'work' | 'call';
export const FX: { k: FxKey; s: number }[] = [{ k: 'voice', s: 4 }, { k: 'exits', s: 2 }, { k: 'doors', s: 8 }, { k: 'escalators', s: 14 }, { k: 'lifts', s: 48 }, { k: 'hvac', s: 30 }, { k: 'dampers', s: 38 }, { k: 'fan', s: 25 }, { k: 'pump', s: 9 }, { k: 'work', s: 5 }, { k: 'call', s: 3 }];
export const PROOF_LIMIT = 75;
const mid = (z: FireZone): [number, number, number] => [(z.x0 + z.x1) / 2, LEVELS[z.level], (z.z0 + z.z1) / 2];
const f = (id: string, kind: string, tag: string, pos: [number, number, number], size: [number, number, number], r: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag, system: 'fire', pos, size, level: 'L0', controller: 'FCP-1', ...r });
export const firePack: Pack = {
  assets: [
    ...FIRE_ZONES.map((z) => f(z.id, 'firezone', z.tag, mid(z), [z.x1 - z.x0, 0.3, z.z1 - z.z0], { level: z.level })),
    ...FIRE_ZONES.map((z) => f(z.id.replace('FZ', 'FD'), 'firedoor', z.tag, z.effect === 'pier' ? [mid(z)[0], LEVELS[z.level], 599] : [z.x0 + 4, LEVELS[z.level], z.z1 - 3], [3, 2.4, 0.3], { level: z.level, feed: z.feed })),
    ...FANS.map((s) => f(s.id, 'smokefan', s.tag, s.pos, [3, 2.4, 3], { feed: s.feed, kw: 45, level: s.id === 'SF-P' ? 'B1' : 'RF' })),
    f('FCP-1', 'firepanel', '', [-25, LEVELS.L2, 641], [1.6, 2, 0.4], { level: 'L2', feed: 'UPS-T', kw: 2 }), f('PA-1', 'voicealarm', '', [-22, LEVELS.L2, 641], [1.2, 2, 0.6], { level: 'L2', feed: 'UPS-T', kw: 3 }),
    f('FP-1', 'firepump', '1', [360, 0, 650], [2.6, 1.6, 1.4], { level: 'EXT', feed: 'LV-EC-E', kw: 90 }), f('FP-2', 'firepump', '2, diesel', [360, 0, 655], [2.6, 1.6, 1.4], { level: 'EXT' }), f('FWT-1', 'firetank', '', [374, 0, 652], [12, 6, 12], { level: 'EXT' }),
  ],
  points: [
    ...FIRE_ZONES.flatMap((z) => [pt(z.id, 'temp', '°C', { digits: 0, trend: true }), pt(z.id, 'smoke', '%', { digits: 0, trend: true }), pt(z.id, 'heat', 'kW', { digits: 0, source: 'calculated' })]),
    pt('FWT-1', 'level', '%', { digits: 0, trend: true }), pt('FP-1', 'bar', 'bar', { digits: 1, trend: true }), ...FANS.map((s) => pt(s.id, 'run', '', { digits: 0 })),
  ],
  alarms: [{ code: 'FI_FIRE', prio: 1, system: 'fire' }, { code: 'FI_CHECK', prio: 2, system: 'fire' }, { code: 'FI_FLOW', prio: 1, system: 'fire' }, { code: 'FI_PROOF', prio: 1, system: 'fire' }, { code: 'FI_FAULT', prio: 3, system: 'fire', delay: 10 }, { code: 'FI_WATER', prio: 2, system: 'fire', delay: 10 }],
  faults: [
    { type: 'fire', system: 'fire', kinds: ['firezone'], alarm: 'FI_FIRE', severity: true }, { type: 'detector_dirty', system: 'fire', kinds: ['firezone'], alarm: 'FI_CHECK' }, { type: 'smokefan_fail', system: 'fire', kinds: ['smokefan'], alarm: 'FI_FAULT' },
    { type: 'door_fail', system: 'fire', kinds: ['firedoor'], alarm: 'FI_FAULT' }, { type: 'voice_fail', system: 'fire', kinds: ['voicealarm'], alarm: 'FI_FAULT' }, { type: 'firepump_fail', system: 'fire', kinds: ['firepump'], alarm: 'FI_FAULT' },
  ],
};
