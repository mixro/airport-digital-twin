import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';

/** Supply boards. Their IDs stay the same in every phase; the electrical model decides if they are alive. */
export interface BoardDef { id: string; tag: string; pos: [number, number, number]; level: AssetDef['level'] }
export const BOARDS: BoardDef[] = [
  { id: 'LV-T-E', tag: 'terminal essential', pos: [-120, -6, 660], level: 'B1' },
  { id: 'LV-T-N', tag: 'terminal normal', pos: [-112, -6, 660], level: 'B1' },
  { id: 'LV-PA-E', tag: 'pier A essential', pos: [-150, 0, 580], level: 'L0' },
  { id: 'LV-PA-N', tag: 'pier A normal', pos: [-150, 0, 574], level: 'L0' },
  { id: 'LV-PB-E', tag: 'pier B essential', pos: [150, 0, 580], level: 'L0' },
  { id: 'LV-PB-N', tag: 'pier B normal', pos: [150, 0, 574], level: 'L0' },
  { id: 'LV-BH', tag: 'baggage hall', pos: [60, -6, 660], level: 'B1' },
  { id: 'LV-AF', tag: 'airfield', pos: [-470, 0, 640], level: 'EXT' },
  { id: 'LV-TW', tag: 'control tower', pos: [-420, 0, 652], level: 'EXT' },
  { id: 'LV-FU', tag: 'fuel farm', pos: [-1000, 0, 440], level: 'EXT' },
  { id: 'LV-CG', tag: 'cargo', pos: [640, 0, 490], level: 'EXT' },
  { id: 'LV-EC-E', tag: 'energy centre essential', pos: [250, 0, 690], level: 'EXT' },
  { id: 'LV-EC-N', tag: 'energy centre normal', pos: [262, 0, 690], level: 'EXT' },
  { id: 'UPS-T', tag: 'terminal', pos: [-100, -6, 672], level: 'B1' },
  { id: 'UPS-TW', tag: 'control tower', pos: [-416, 0, 648], level: 'EXT' },
  { id: 'UPS-AF', tag: 'airfield', pos: [-470, 0, 648], level: 'EXT' },
];

export const corePack: Pack = {
  assets: [
    ...BOARDS.map((b): AssetDef => ({ id: b.id, kind: b.id.startsWith('UPS') ? 'ups' : 'board', tag: b.tag, system: 'electrical', pos: b.pos, size: [4, 2.2, 1], level: b.level })),
    { id: 'WX-1', kind: 'wxstation', tag: 'midfield', system: 'weather', pos: [-1450, 0, -110], size: [6, 10, 6], level: 'EXT', feed: 'UPS-AF', kw: 1, controller: 'AWOS-1' },
  ],
  points: [
    pt('WX-1', 'temp', '°C', { trend: true }), pt('WX-1', 'rh', '%', { digits: 0, tech: 2 }), pt('WX-1', 'wind', 'kt', { trend: true, digits: 0 }),
    pt('WX-1', 'winddir', '°', { digits: 0 }), pt('WX-1', 'vis', 'm', { trend: true, digits: 0 }), pt('WX-1', 'ceiling', 'ft', { digits: 0 }),
    pt('WX-1', 'rain', 'mm/h', { trend: true }), pt('WX-1', 'qnh', 'hPa', { digits: 0, tech: 2 }),
  ],
  alarms: [
    { code: 'WX_LIGHTNING', prio: 2, system: 'weather', delay: 10 },
    { code: 'WX_LOW_VIS', prio: 3, system: 'weather', delay: 30 },
    { code: 'WX_WIND', prio: 3, system: 'weather', delay: 30 },
    { code: 'EL_BOARD_DEAD', prio: 2, system: 'electrical', delay: 1 },
  ],
  faults: [
    { type: 'board_trip', system: 'electrical', kinds: ['board', 'ups'], alarm: 'EL_BOARD_DEAD' },
    { type: 'sensor_stuck', system: 'weather', kinds: ['wxstation'] },
  ],
};
