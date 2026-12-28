import type { Role } from '@/engine/types';

export const ROLES: Role[] = ['admin', 'duty', 'engineer', 'ground', 'terminal', 'student', 'viewer'];
const everyone: Role[] = ['admin', 'duty', 'engineer', 'ground', 'terminal', 'student'];
const plant: Role[] = ['admin', 'duty', 'engineer', 'student'];
const teacher: Role[] = ['admin', 'duty', 'student'];

const atc: Role[] = ['admin', 'duty', 'ground', 'student'];
const terminal: Role[] = ['admin', 'duty', 'terminal', 'student'];
const belts: Role[] = ['admin', 'duty', 'engineer', 'terminal', 'student'];

/** Who may send which command. The engine checks this for every command. */
export const PERMISSIONS: Record<string, readonly Role[]> = {
  'alarm.ack': everyone, 'alarm.comment': everyone, 'alarm.shelve': ['admin', 'duty', 'engineer', 'student'],
  'ctl.mode': belts, 'ctl.out': belts, 'ctl.sp': plant,
  'rwy.use': atc, 'rwy.close': atc, 'rwy.inspect': atc, 'rwy.recover': atc, 'twy.close': atc, 'stand.close': atc, 'atc.auto': atc,
  'flight.hold': atc, 'flight.push': atc, 'flight.stand': atc, 'flight.route': atc, 'flight.goaround': atc, 'flight.divert': atc, 'flight.cancel': teacher, 'flight.emergency': teacher,
  'vehicle.out': teacher, 'fleet.out': teacher,
  'pax.sign': terminal, 'pax.egates': terminal, 'pax.call': terminal, 'pax.wait': terminal, 'pax.close': terminal,
  'bag.stop': belts, 'bag.start': belts, 'bag.estop': everyone, 'bag.reset': belts, 'bag.isolate': belts, 'bag.clear': belts, 'bag.release': belts, 'bag.divert': belts, 'bag.makeup': belts,
  'el.switch': plant, 'el.reset': plant, 'el.ground': plant, 'el.auto': plant, 'gen.start': plant, 'gen.stop': plant, 'gen.auto': plant,
  'agl.bar': [...atc, 'engineer'], 'agl.all': [...atc, 'engineer'],
  'fuel.estop': everyone, 'fuel.reset': [...plant, 'ground'], 'fuel.valve': plant, 'fuel.pit': [...plant, 'ground'], 'fuel.pump': plant, 'fuel.duty': plant, 'fuel.test': plant, 'fuel.drain': plant, 'fuel.service': plant,
  'drain.pump': plant, 'drain.gate': plant, 'drain.empty': plant,
  'fire.alarm': everyone, 'fire.verify': [...belts], 'fire.reset': ['admin', 'duty', 'engineer', 'student'], 'fire.clean': plant, 'rescue.drill': atc, 'rescue.recall': atc,
  'hvac.chiller': plant, 'hvac.tune': plant, 'hvac.filter': plant, 'hvac.night': plant, 'water.pump': plant, 'water.irrigate': plant, 'waste.collect': belts,
  'lift.call': everyone, 'lift.service': belts, 'lift.free': belts, 'belt.run': belts, 'belt.turn': belts, 'it.test': plant, 'it.manual': belts, 'it.restart': plant,
  'sec.look': terminal, 'sec.send': terminal, 'sec.close': terminal, 'sec.auto': terminal, 'energy.charge': plant, 'light.test': plant, 'light.reset': plant,
  'cargo.first': [...atc, 'terminal'], 'cargo.cool': belts, 'cargo.wait': atc, 'road.clear': terminal, 'bus.extra': terminal,
  'wo.new': [...belts, 'ground'], 'wo.auto': plant, 'wo.cancel': plant, 'part.order': plant,
  'weather.set': teacher, 'fault.add': teacher, 'fault.clear': plant,
};
