import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { TAXI_EDGES, TAXI_NODE } from './site';

const n: Record<string, number> = {};
const label = (name: string) => { const i = (n[name] = (n[name] ?? 0) + 1); return ['A', 'B'].includes(name) || /^[XE]|^Lane/.test(name) ? `${name.replace('Lane ', 'lane ')}, part ${i}` : name; };
/** Taxiway segments: each one can be closed, blocked or flooded. */
export const trafficPack: Pack = {
  assets: [
    ...TAXI_EDGES.filter((e) => !e.name.startsWith('Stand')).map((e): AssetDef => {
      const a = TAXI_NODE.get(e.a)!, b = TAXI_NODE.get(e.b)!;
      return { id: `TWY-${e.id}`, kind: 'taxiway', tag: label(e.name), system: 'traffic', pos: [(a.x + b.x) / 2, 0, (a.z + b.z) / 2], size: [Math.max(23, Math.abs(a.x - b.x)), 0.3, Math.max(23, Math.abs(a.z - b.z))], level: 'EXT' };
    }),
  ],
  points: [
    pt('RWY-1', 'moves', '/h', { source: 'calculated', trend: true, digits: 0 }), pt('RWY-1', 'occupancy', 's', { source: 'calculated', trend: true, digits: 0 }),
    pt('RWY-1', 'holding', '', { source: 'calculated', digits: 0 }), pt('RWY-1', 'headwind', 'kt', { source: 'calculated', digits: 0 }), pt('RWY-1', 'crosswind', 'kt', { source: 'calculated', digits: 0 }),
    pt('GSE-1', 'busy', '%', { source: 'calculated', trend: true, digits: 0 }), pt('GSE-1', 'standsused', '', { source: 'calculated', trend: true, digits: 0 }), pt('GSE-1', 'avgdelay', 'min', { source: 'calculated', trend: true, digits: 0 }),
  ],
  alarms: [
    { code: 'TR_INCURSION', prio: 1, system: 'traffic' }, { code: 'TR_DEBRIS', prio: 1, system: 'traffic' }, { code: 'TR_BIRDS', prio: 2, system: 'traffic' }, { code: 'TR_DISABLED', prio: 1, system: 'traffic' },
    { code: 'TR_NO_LANDING', prio: 2, system: 'traffic', delay: 20 }, { code: 'TR_HOLDING', prio: 3, system: 'traffic', delay: 60 }, { code: 'TR_TWY_BLOCKED', prio: 2, system: 'traffic' },
    { code: 'ST_SHORTAGE', prio: 3, system: 'stands', delay: 300 },
  ],
  faults: [
    { type: 'rwy_debris', system: 'traffic', kinds: ['runway'], alarm: 'TR_DEBRIS' }, { type: 'rwy_birds', system: 'traffic', kinds: ['runway'], alarm: 'TR_BIRDS' }, { type: 'rwy_incursion', system: 'traffic', kinds: ['runway'], alarm: 'TR_INCURSION' }, { type: 'rwy_disabled', system: 'traffic', kinds: ['runway'], alarm: 'TR_DISABLED' },
    { type: 'twy_blocked', system: 'traffic', kinds: ['taxiway'], alarm: 'TR_TWY_BLOCKED' },
  ],
};
