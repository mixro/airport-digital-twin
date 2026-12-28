import type { Skill } from './skills';

/** A hidden fault to find. The student gets a call, looks at the live twin and answers where, what and what to do first. */
export interface Exercise {
  id: string; level: 1 | 2 | 3; skill: Skill; hour: number; weather?: string;
  target: string; type: string; lead: number; // minutes between the fault and the call
  where: [string, string, string]; what: [string, string, string]; // wrong answers
  go: string; // a good page to start
  sign: { id: string; by: number }; // the reading that gives the fault away, and how far it is from a normal day
  kit?: Kit; // safe repair order that fits
}
export const KITS = ['belt', 'pump', 'cable', 'lift', 'chiller', 'fuel', 'light', 'server'] as const;
export type Kit = (typeof KITS)[number];
const X = (id: string, level: 1 | 2 | 3, skill: Skill, hour: number, type: string, target: string, lead: number, go: string, where: [string, string, string], what: [string, string, string], sign: [string, number], kit?: Kit, weather?: string): Exercise => ({ id, level, skill, hour, type, target, lead, go, where, what, sign: { id: sign[0], by: sign[1] }, ...(kit ? { kit } : {}), ...(weather ? { weather } : {}) });

export const EXERCISES: Exercise[] = [
  // Level 1: the machine raises its own alarm
  X('tap', 1, 'water', 9, 'water_pump', 'P-W1', 8, '/water', ['P-D1', 'WT-1', 'WIN-1'], ['pipe_leak', 'city_water', 'drain_pump'], ['P-W1.bar', 1], 'pump'),
  X('jam', 1, 'baggage', 9, 'bag_jam', 'SRT-1', 12, '/baggage', ['SRT-2', 'CB-1', 'CAR-1'], ['motor_trip', 'xray_down', 'reader_dirty'], ['SRT-1.bags', 15], 'belt'),
  X('stuck', 1, 'lifts', 10, 'lift_drive', 'LF-2', 8, '/lifts', ['LF-1', 'LF-5', 'ES-1'], ['lift_door', 'chain_fault', 'board_trip'], ['LMS-1.waitW', 2], 'lift'),
  X('edge', 1, 'agl', 20, 'ccr_fail', 'CCR-RE-1', 5, '/agl', ['CCR-TZ-1', 'CCR-RE-2', 'LV-AF'], ['earth_fault', 'lamps_out', 'board_trip'], ['CCR-RE-1.amps', 3], 'light'),
  X('server', 1, 'it', 11, 'server_fail', 'SRV-1', 8, '/it', ['SRV-2', 'SW-C1', 'LNK-AODB'], ['switch_fail', 'link_down', 'fibre_cut'], ['SRV-1.cpu', 30], 'server'),
  X('warmroom', 1, 'hvac', 13, 'crac_fail', 'CRAC-1', 15, '/hvac', ['CRAC-3', 'CH-1', 'AHU-1'], ['chiller_trip', 'ahu_belt', 'plant_trip'], ['CRAC-1.run', 0.5], undefined, 'hot'),
  X('scanner', 1, 'cargo', 17, 'cargo_scan', 'CGX-1', 40, '/cargo', ['CGX-2', 'CST-1', 'CAR-1'], ['etv_fail', 'dock_block', 'cold_fail'], ['CGX-2.cgqueue', 15]),
  X('chiller', 1, 'hvac', 13, 'chiller_trip', 'CH-1', 12, '/hvac', ['CH-4', 'CHP-1', 'CT-1'], ['plant_trip', 'hvac_pump', 'towerfan_fail'], ['CH-1.load', 40], 'chiller', 'hot'),
  X('belt', 1, 'hvac', 11, 'ahu_belt', 'AHU-1', 40, '/hvac', ['AHU-2', 'CHP-1', 'CH-1'], ['filter_dirty', 'valve_stuck', 'chiller_trip'], ['HZ-CHK.temp', 1.5], undefined, 'hot'),
  X('claim', 1, 'baggage', 9, 'motor_trip', 'CAR-1', 25, '/baggage', ['CAR-2', 'SRT-1', 'TX-1'], ['bag_jam', 'reader_dirty', 'xray_down'], ['CAR-1.running', 0.5], 'belt'),
  // Level 2: the faulty machine is silent
  X('balance', 2, 'fuel', 10, 'hydrant_leak', 'HS-2', 40, '/fuel', ['FF-1', 'P-F1', 'TK-1'], ['filter_block', 'pump_trip', 'tank_water'], ['FUEL-1.imbalance', 8000], 'fuel'),
  X('filter', 2, 'fuel', 10, 'filter_block', 'FF-1', 30, '/fuel', ['FF-2', 'HS-2', 'P-F2'], ['hydrant_leak', 'pump_trip', 'cp_fail'], ['FF-1.dp', 0.8], 'fuel'),
  X('gates', 2, 'pax', 10, 'egates_down', 'PPD-1', 25, '/pax', ['PPA-1', 'SEC-W', 'CK-2'], ['lane_down', 'staff_short', 'system_slow'], ['PPD-1.wait', 25]),
  X('rainpit', 2, 'water', 12, 'drain_pump', 'P-D1', 50, '/water', ['P-W1', 'GV-1', 'WT-1'], ['gate_stuck', 'pipe_leak', 'water_pump'], ['SMP-1.level', 25], 'pump', 'storm'),
  X('unread', 2, 'baggage', 10, 'reader_dirty', 'BHS-1', 30, '/baggage', ['SRT-1', 'XR-1', 'CAR-1'], ['bag_jam', 'motor_trip', 'xray_down'], ['BHS-1.noread', 12]),
  X('thirst', 2, 'water', 9, 'pipe_leak', 'WT-1', 40, '/water', ['P-W1', 'WIN-1', 'SMP-1'], ['water_pump', 'city_water', 'heater_fail'], ['P-W1.demand', 25], 'pump'),
  X('vaccine', 2, 'cargo', 10, 'cold_fail', 'CST-1', 40, '/cargo', ['CGX-1', 'ETV-1', 'LV-CG'], ['etv_fail', 'cargo_scan', 'board_trip'], ['CST-1.temp', 4], 'chiller', 'hot'),
  X('oldtimes', 2, 'it', 10, 'program_fail', 'AODB-1', 10, '/it', ['LNK-AODB', 'SRV-1', 'SW-C1'], ['link_down', 'server_fail', 'switch_fail'], ['AODB-1.answer', 30], 'server'),
  X('onepath', 2, 'it', 10, 'fibre_cut', 'SW-PA', 10, '/it', ['SW-PB', 'SW-C2', 'SRV-2'], ['switch_fail', 'program_fail', 'server_fail'], ['SW-PA.paths', 0.5], 'server'),
  X('trays', 2, 'security', 10, 'tray_return', 'SEC-L01', 30, '/security', ['SEC-L05', 'PPD-1', 'CK-1'], ['access_down', 'camera_loss', 'door_forced'], ['SEC-L01.trays', 30]),
  // Level 3: the first sign is far away from the fault
  X('sensor', 3, 'hvac', 11, 'temp_drift', 'HZ-CHK', 60, '/hvac', ['AHU-1', 'CHP-1', 'HZ-AIR'], ['valve_stuck', 'filter_dirty', 'ahu_belt'], ['AHU-1.valvepos', 15], undefined, 'hot'),
  X('ring', 3, 'electrical', 11, 'cable_fault', 'RC-3', 10, '/electrical', ['RC-2', 'TX-AF', 'GEN-1'], ['trafo_fault', 'board_trip', 'grid_loss'], ['RC-4.kw', 100], 'cable'),
  X('transfer', 3, 'electrical', 14, 'trafo_fault', 'TX-T1', 8, '/electrical', ['TX-T2', 'RC-2', 'UPS-T'], ['cable_fault', 'ups_fail', 'grid_loss'], ['TX-T1.kw', 300], 'cable'),
  X('beam', 3, 'navaids', 7, 'signal_drift', 'LOC-09', 25, '/navaids', ['GP-09', 'CCR-TZ-1', 'WX-1'], ['tx_fail', 'sensor_stuck', 'ccr_fail'], ['LOC-09.signal', 50], undefined, 'fog'),
  X('coldpump', 3, 'hvac', 13, 'hvac_pump', 'CHWP-1', 20, '/hvac', ['CH-1', 'CT-1', 'CHP-1'], ['chiller_trip', 'towerfan_fail', 'plant_trip'], ['CH-1.load', 40], 'pump', 'hot'),
  X('screens', 3, 'it', 10, 'link_down', 'LNK-AODB', 25, '/it', ['FIDS-1', 'AODB-1', 'SW-C1'], ['program_fail', 'server_fail', 'switch_fail'], ['FIDS-1.age', 600], 'server'),
  X('island', 3, 'pax', 9, 'system_slow', 'CK-2', 30, '/pax', ['CK-1', 'SEC-W', 'DCS-1'], ['staff_short', 'lane_down', 'egates_down'], ['CK-2.wait', 3]),
  X('rank', 3, 'landside', 10, 'taxi_short', 'TAXI-1', 45, '/cargo', ['ROAD-1', 'PBG-1', 'BUS-1'], ['road_accident', 'barrier_fail', 'egates_down'], ['TAXI-1.wait', 15]),
];
export const EXERCISE = new Map(EXERCISES.map((e) => [e.id, e]));
/** 100 marks: 40 for the place, 30 for the kind of fault, 30 for the first action. Each hint costs 10. */
export const marks = (a: { where: boolean; what: boolean; first: boolean; hints: number }) => Math.max(0, (a.where ? 40 : 0) + (a.what ? 30 : 0) + (a.first ? 30 : 0) - a.hints * 10);
/** Mixes a list in the same way for the same word, so an exercise looks the same after a reload. */
export function mix<T>(list: readonly T[], word: string): T[] { let h = 2166136261; for (const c of word) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const o = [...list]; for (let i = o.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822507) ^ i; const j = (h >>> 0) % (i + 1); [o[i], o[j]] = [o[j]!, o[i]!]; } return o; }

// ---------------------------------------------------------------- codes of the instructor
/** Everything that a hidden fault needs. The code is mixed so that students cannot read it at once. It is not a secret. */
export interface Hidden { type: string; target: string; sev: number; hour: number; seed: number; weather: string; lead: number; quiet: boolean }
export function toCode(h: Hidden): string {
  const s = [h.type, h.target, Math.round(h.sev * 10), h.hour, h.seed, h.weather, h.lead, h.quiet ? 1 : 0].join('|'), sum = [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 1296, 7);
  return btoa([...s].map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ (17 + ((i * 29) % 90)))).join('')).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_') + '.' + sum.toString(36).padStart(2, '0');
}
export function fromCode(code: string): Hidden | null {
  try {
    const [a, b] = code.trim().split('.'), s = [...atob(a!.replace(/-/g, '+').replace(/_/g, '/'))].map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ (17 + ((i * 29) % 90)))).join(''), sum = [...s].reduce((x, c) => (x * 31 + c.charCodeAt(0)) % 1296, 7);
    if (sum.toString(36).padStart(2, '0') !== b) return null;
    const [type, target, sev, hour, seed, weather, lead, quiet] = s.split('|'); return { type: type!, target: target!, sev: Number(sev) / 10, hour: Number(hour), seed: Number(seed), weather: weather!, lead: Number(lead), quiet: quiet === '1' };
  } catch { return null; }
}
