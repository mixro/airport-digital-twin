import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';

export type Skill = 'el' | 'me' | 'it' | 'air';
/** Eight technicians in the day, four at night. */
export const TECHS: { id: string; skill: Skill; night: boolean }[] = [
  { id: 'TN-1', skill: 'el', night: true }, { id: 'TN-2', skill: 'el', night: false }, { id: 'TN-3', skill: 'me', night: true }, { id: 'TN-4', skill: 'me', night: false }, { id: 'TN-5', skill: 'me', night: false }, { id: 'TN-6', skill: 'it', night: true }, { id: 'TN-7', skill: 'air', night: true }, { id: 'TN-8', skill: 'air', night: false },
];
export const SKILL: Record<string, Skill> = { electrical: 'el', energy: 'el', agl: 'air', navaids: 'air', traffic: 'air', weather: 'air', it: 'it', security: 'it' };
/** Work time in minutes and spare part of a repair. Everything else takes 25 minutes and no part. */
export const REPAIR: Record<string, { min: number; part?: string }> = {
  chiller_trip: { min: 35, part: 'card' }, plant_trip: { min: 20 }, hvac_pump: { min: 30, part: 'motor' }, towerfan_fail: { min: 25, part: 'belt' }, ahu_belt: { min: 20, part: 'belt' }, filter_dirty: { min: 10, part: 'filter' }, water_pump: { min: 30, part: 'motor' }, pump_trip: { min: 30, part: 'motor' }, drain_pump: { min: 30, part: 'motor' }, motor_trip: { min: 20, part: 'motor' }, bag_jam: { min: 6 },
  board_trip: { min: 20, part: 'breaker' }, cable_fault: { min: 60, part: 'breaker' }, trafo_fault: { min: 60, part: 'breaker' }, gen_start_fail: { min: 25, part: 'battery' }, battery_weak: { min: 30, part: 'battery' }, ups_fail: { min: 30, part: 'card' }, ccr_fail: { min: 25, part: 'card' }, lamps_out: { min: 35, part: 'lamp' }, lights_off: { min: 10, part: 'lamp' }, tx_fail: { min: 25, part: 'card' }, signal_drift: { min: 25 },
  server_fail: { min: 25, part: 'card' }, program_fail: { min: 8 }, switch_fail: { min: 15, part: 'card' }, fibre_cut: { min: 45 }, link_down: { min: 15 }, camera_loss: { min: 15, part: 'sensor' }, lux_stuck: { min: 10, part: 'sensor' }, sensor_stuck: { min: 12, part: 'sensor' }, temp_drift: { min: 12, part: 'sensor' }, lift_drive: { min: 30, part: 'card' }, chain_fault: { min: 25, part: 'belt' }, cold_fail: { min: 30, part: 'motor' }, etv_fail: { min: 30, part: 'motor' }, cargo_scan: { min: 25, part: 'card' }, xray_down: { min: 25, part: 'card' }, hydrant_leak: { min: 60, part: 'seal' }, pipe_leak: { min: 35, part: 'seal' }, filter_block: { min: 25, part: 'filter' },
};
/** These events need other people, not a technician. */
export const NO_REPAIR = new Set(['fire', 'aircraft_fire', 'lost_item', 'zone_breach', 'door_forced', 'fence_touch', 'rwy_debris', 'rwy_birds', 'rwy_incursion', 'rwy_disabled', 'twy_blocked', 'grid_loss', 'city_water', 'road_accident', 'taxi_short', 'staff_short', 'crew_short', 'fuel_spill', 'overfill', 'tank_water']);
/** Planned work: the machine is off as with this fault, but nobody is surprised. Interval in running hours. */
export const PLAN: Record<string, { fault: string; every: number; min: number; part?: string }> = {
  chiller: { fault: 'chiller_trip', every: 2000, min: 60, part: 'filter' }, coolingtower: { fault: 'towerfan_fail', every: 1500, min: 40, part: 'belt' }, chwpump: { fault: 'hvac_pump', every: 3000, min: 40, part: 'seal' }, ahu: { fault: 'ahu_belt', every: 1500, min: 30, part: 'filter' }, boosterpump: { fault: 'water_pump', every: 2500, min: 40, part: 'seal' }, blower: { fault: 'water_pump', every: 2500, min: 30, part: 'belt' }, fuelpump: { fault: 'pump_trip', every: 2500, min: 45, part: 'seal' },
  escalator: { fault: 'chain_fault', every: 1000, min: 45, part: 'belt' }, movingwalk: { fault: 'chain_fault', every: 1200, min: 45, part: 'belt' }, generator: { fault: 'gen_start_fail', every: 250, min: 60, part: 'filter' }, bagsorter: { fault: 'motor_trip', every: 1200, min: 45, part: 'belt' }, ccr: { fault: 'ccr_fail', every: 4000, min: 30 }, server: { fault: 'server_fail', every: 4000, min: 30 }, cargoscan: { fault: 'cargo_scan', every: 1500, min: 40, part: 'card' },
};
export const PARTS: Record<string, { start: number; min: number; lead: number }> = { motor: { start: 2, min: 1, lead: 6 }, belt: { start: 4, min: 2, lead: 3 }, filter: { start: 6, min: 2, lead: 3 }, card: { start: 2, min: 1, lead: 8 }, breaker: { start: 2, min: 1, lead: 8 }, sensor: { start: 5, min: 2, lead: 4 }, lamp: { start: 12, min: 4, lead: 3 }, seal: { start: 3, min: 1, lead: 4 }, battery: { start: 2, min: 1, lead: 6 } };
export const WORKSHOP: [number, number] = [290, 720];
const a = (id: string, kind: string, pos: [number, number, number], size: [number, number, number]): AssetDef => ({ id, kind, tag: '', system: 'core', pos, size, level: 'EXT', feed: 'LV-EC-N', kw: 6 });
export const maintPack: Pack = {
  assets: [a('WSH-1', 'workshop', [290, 0, 722], [26, 5, 12]), a('PRT-1', 'partstore', [320, 0, 722], [16, 5, 12])],
  points: [pt('WSH-1', 'openjobs', '', { digits: 0, trend: true }), pt('WSH-1', 'techfree', '', { digits: 0, trend: true }), pt('PRT-1', 'partlow', '', { digits: 0 })],
  alarms: [{ code: 'MT_PART', prio: 4, system: 'core' }], faults: [],
};
