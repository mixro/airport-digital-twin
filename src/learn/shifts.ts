import type { SystemId } from '@/engine/types';
import type { Act, Scenario } from './scenarios';

/** A shift is a longer run with several events in one role. It uses the same engine run as the scenarios. */
export interface Shift extends Scenario { msgs: number[]; safe: string[] } // minutes of the messages; commands that belong to safety
const F = (m: number, type: string, target: string, severity = 1): Act => [m, 'fault.add', target, { type, severity }], fix = (m: number, target: string): Act => [m, 'wo.new', target], fleet = (m: number, kind: string, n: number): Act => [m, 'fleet.out', undefined, { kind, n }];
const S = (id: string, hour: number, acts: Act[], best: Act[], stages: [number, number, number], systems: SystemId[], see: string[], look: string, msgs: number[], safe: string[], weather?: string): Shift => ({ id, group: 'shift', hour, min: 100, acts, best, stages, systems, see, look, msgs, safe, proof: {}, ...(weather ? { weather } : {}) });

export const SHIFTS: Shift[] = [
  S('duty', 9, [F(8, 'road_accident', 'ROAD-1'), F(22, 'lane_down', 'SEC-L01'), F(22, 'lane_down', 'SEC-L02'), F(40, 'rwy_disabled', 'RWY-1'), F(66, 'switch_fail', 'SW-C1')],
    [[9, 'road.clear', 'ROAD-1'], [10, 'bus.extra', 'BUS-1', { on: true }], fix(23, 'SEC-L01'), fix(24, 'SEC-L02'), [41, 'rwy.recover', 'RWY-1'], fix(67, 'SW-C1')], [8, 40, 85], ['traffic', 'pax', 'landside', 'it'], ['RWY-1.moves', 'SEC-W.wait', 'ROAD-1.roaddelay'], 'RWY-1', [12, 42, 70], ['rwy.recover', 'road.clear']),
  S('ground', 10, [F(8, 'rwy_birds', 'RWY-1'), F(25, 'twy_blocked', 'TWY-B-265~B0'), F(48, 'rwy_debris', 'RWY-1'), F(70, 'rwy_disabled', 'RWY-1')],
    [[8.7, 'rwy.inspect', 'RWY-1'], [26, 'rwy.recover', 'RWY-1'], [48.7, 'rwy.inspect', 'RWY-1'], [71, 'rwy.recover', 'RWY-1']], [8, 48, 85], ['traffic', 'stands', 'rescue'], ['RWY-1.moves', 'RWY-1.holding', 'GSE-1.standsused'], 'RWY-1', [10, 50, 73], ['rwy.inspect', 'rwy.recover']),
  S('bags', 9, [F(8, 'bag_jam', 'SRT-1'), F(30, 'xray_down', 'XR-1'), F(48, 'motor_trip', 'CAR-1'), F(62, 'reader_dirty', 'BHS-1')],
    [[9, 'bag.stop', 'SRT-1'], [9.2, 'bag.isolate', 'SRT-1'], [9.4, 'bag.clear', 'SRT-1'], [11, 'bag.release', 'SRT-1'], [11.2, 'bag.start', 'SRT-1'], [31, 'bag.divert', undefined, { line: 2 }], fix(31, 'XR-1'), fix(49, 'CAR-1'), fix(64, 'BHS-1')], [8, 30, 85], ['baggage', 'pax', 'stands'], ['BHS-1.inside', 'CK-1.wait', 'BHS-1.noread'], 'SRT-1', [12, 33, 52], ['bag.stop', 'bag.isolate', 'bag.release']),
  S('engineer', 12, [F(8, 'chiller_trip', 'CH-1'), F(22, 'ahu_belt', 'AHU-1'), F(40, 'lift_drive', 'LF-1'), F(58, 'trafo_fault', 'TX-T1'), F(72, 'water_pump', 'P-W1')],
    [fix(9, 'CH-1'), fix(23, 'AHU-1'), fix(41, 'LF-1'), fix(59, 'TX-T1'), fix(73, 'P-W1')], [8, 40, 85], ['hvac', 'lifts', 'electrical', 'water'], ['HZ-CHK.temp', 'LMS-1.waitW', 'TX-T2.loadpct'], 'CHP-1', [26, 42, 60], [], 'hot'),
  S('planner', 10, [fleet(8, 'tug', 8), [28, 'fuel.estop', 'FUEL-1'], fleet(48, 'loader', 12), F(68, 'fuel_spill', 'PIT-A3', 0.6)],
    [fleet(12, 'tug', 2), [31, 'fuel.reset'], fleet(52, 'loader', 3), [68.5, 'fuel.pit', 'PIT-A3', { on: false }]], [8, 48, 85], ['stands', 'fuel', 'traffic'], ['GSE-1.standsused', 'GSE-1.avgdelay', 'FUEL-1.fuelflow'], 'GSE-1', [14, 29, 70], ['fuel.pit', 'fuel.reset']),
  S('watch', 11, [F(8, 'detector_dirty', 'FZ-B1'), F(24, 'fuel_spill', 'PIT-A3', 0.8), F(46, 'fire', 'FZ-A1', 0.6), F(68, 'rff_out', 'RFF-2')],
    [[9, 'fire.verify', 'FZ-B1'], [10, 'fire.clean', 'FZ-B1'], [24.5, 'fuel.pit', 'PIT-A3', { on: false }], [48.1, 'fire.verify', 'FZ-A1'], fix(69, 'RFF-2')], [8, 46, 85], ['fire', 'rescue', 'fuel', 'water'], ['CREW-1.category', 'FZ-A1.temp', 'OS-1.oil'], 'BLD-FS', [9, 26, 50], ['fire.verify', 'fuel.pit']),
];
export const SHIFT = new Map(SHIFTS.map((s) => [s.id, s]));
