import type { AssetDef } from '@/engine/types';
import { BUILDINGS, LEVELS, ROOMS, STANDS, TANKS, TOWER, POND, SOLAR, CARPARK, GSE, RUNWAY } from './site';
import { CIRCUITS } from './airfield';
import { pt, type Pack } from './define';

const area = (id: string, kind: string, tag: string, system: AssetDef['system'], r: { x0: number; z0: number; x1: number; z1: number }, h = 1): AssetDef =>
  ({ id, kind, tag, system, pos: [(r.x0 + r.x1) / 2, 0, (r.z0 + r.z1) / 2], size: [r.x1 - r.x0, h, r.z1 - r.z0], level: 'EXT' });

/** Buildings, rooms, stands and other places. */
export const structuresPack: Pack = {
  assets: [
    ...BUILDINGS.map((b) => area(b.id, b.kind, b.tag, 'core', b, b.h)),
    { id: 'BLD-TW', kind: 'tower', tag: '', system: 'core', pos: [TOWER.x, 0, TOWER.z], size: [20, 50, 20], level: 'EXT' },
    ...ROOMS.map((r): AssetDef => ({ id: r.id, kind: 'room', tag: r.tag, system: 'core', pos: [(r.x0 + r.x1) / 2, LEVELS[r.level], (r.z0 + r.z1) / 2], size: [r.x1 - r.x0, 0.3, r.z1 - r.z0], level: r.level })),
    ...STANDS.map((s): AssetDef => {
      const L = s.size === 'E' ? 80 : 50, W = s.size === 'E' ? 70 : 39;
      return { id: `STAND-${s.id}`, kind: s.cargo ? 'cargostand' : s.contact ? 'stand' : 'remotestand', tag: s.id, system: 'stands', pos: [s.nose[0] - (s.heading[0] * L) / 2, 0, s.nose[1] - (s.heading[1] * L) / 2], size: s.heading[0] ? [L, 0.3, W] : [W, 0.3, L], level: 'EXT' };
    }),
    { id: 'RWY-1', kind: 'runway', tag: '09/27', system: 'traffic', pos: [0, 0, 0], size: [RUNWAY.length, 0.3, RUNWAY.width], level: 'EXT' },
    ...TANKS.map((k): AssetDef => ({ id: k.id, kind: 'fueltank', tag: k.id.slice(3), system: 'fuel', pos: [k.x, 0, k.z], size: [k.r * 2, k.h, k.r * 2], level: 'EXT', feed: 'LV-FU' })),
    area('POND-1', 'pond', '', 'water', POND), area('SOL-1', 'solar', '', 'energy', SOLAR, 2.5), area('CARPARK-1', 'carpark', '', 'cargo', CARPARK), area('GSE-1', 'gsepark', '', 'stands', GSE),
    ...CIRCUITS.map((c, i): AssetDef => ({ id: `CCR-${c.id}`, kind: 'ccr', tag: c.id, system: 'agl', pos: [-497 + (i % 10) * 4, 0, i < 10 ? 634 : 644], size: [2, 2, 1.2], level: 'EXT', feed: c.changeover === 1 ? 'UPS-AF' : 'LV-AF', kw: 8, controller: 'ALCMS-1' })),
  ],
  points: CIRCUITS.map((c) => pt(`CCR-${c.id}`, 'amps', 'A', { trend: true, digits: 1 })),
  alarms: [],
  faults: [{ type: 'ccr_fail', system: 'agl', kinds: ['ccr'] }],
};
