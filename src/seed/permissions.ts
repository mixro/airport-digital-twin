import type { Role } from '@/engine/types';

export const ROLES: Role[] = ['admin', 'duty', 'engineer', 'ground', 'terminal', 'student', 'viewer'];
const everyone: Role[] = ['admin', 'duty', 'engineer', 'ground', 'terminal', 'student'];
const plant: Role[] = ['admin', 'duty', 'engineer', 'student'];
const teacher: Role[] = ['admin', 'duty', 'student'];

/** Who may send which command. The engine checks this for every command. */
export const PERMISSIONS: Record<string, readonly Role[]> = {
  'alarm.ack': everyone, 'alarm.comment': everyone, 'alarm.shelve': ['admin', 'duty', 'engineer', 'student'],
  'ctl.mode': plant, 'ctl.out': plant, 'ctl.sp': plant,
  'weather.set': teacher, 'fault.add': teacher, 'fault.clear': plant,
};
