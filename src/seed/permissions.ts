import type { Role } from '@/engine/types';

export const ROLES: Role[] = ['admin', 'duty', 'engineer', 'ground', 'terminal', 'student', 'viewer'];
const everyone: Role[] = ['admin', 'duty', 'engineer', 'ground', 'terminal', 'student'];
const plant: Role[] = ['admin', 'duty', 'engineer', 'student'];
const teacher: Role[] = ['admin', 'duty', 'student'];

const atc: Role[] = ['admin', 'duty', 'ground', 'student'];

/** Who may send which command. The engine checks this for every command. */
export const PERMISSIONS: Record<string, readonly Role[]> = {
  'alarm.ack': everyone, 'alarm.comment': everyone, 'alarm.shelve': ['admin', 'duty', 'engineer', 'student'],
  'ctl.mode': plant, 'ctl.out': plant, 'ctl.sp': plant,
  'rwy.use': atc, 'rwy.close': atc, 'rwy.inspect': atc, 'twy.close': atc, 'stand.close': atc, 'atc.auto': atc,
  'flight.hold': atc, 'flight.push': atc, 'flight.stand': atc, 'flight.route': atc, 'flight.goaround': atc, 'flight.divert': atc, 'flight.cancel': teacher, 'flight.emergency': teacher,
  'vehicle.out': teacher, 'fleet.out': teacher,
  'weather.set': teacher, 'fault.add': teacher, 'fault.clear': plant,
};
