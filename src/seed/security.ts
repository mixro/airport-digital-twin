import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { laneId } from './passengers';
import { SECURITY_LANES } from './site';

/** Areas with different rights. The picture on the page uses the same order. */
export const SEC_ZONES: { id: string; tag: string; kind: 'public' | 'airside' | 'restricted'; pos: [number, number, number]; size: [number, number, number]; level: AssetDef['level'] }[] = [
  { id: 'SZ-L', tag: 'public halls', kind: 'public', pos: [0, 6, 666], size: [330, 0.2, 32], level: 'L1' }, { id: 'SZ-S', tag: 'shops and gates', kind: 'airside', pos: [0, 6, 612], size: [330, 0.2, 24], level: 'L1' },
  { id: 'SZ-B', tag: 'baggage and plant', kind: 'restricted', pos: [0, -6, 642], size: [320, 0.2, 76], level: 'B1' }, { id: 'SZ-R', tag: 'apron and airfield', kind: 'restricted', pos: [0, 0, 460], size: [840, 0.2, 280], level: 'EXT' },
];
type P3 = [number, number, number];
const D = (n: number, tag: string, zone: string, pos: P3, level: AssetDef['level'], feed: string) => ({ id: `DR-${n}`, tag, zone, pos, level, feed });
export const DOORS = [
  D(1, 'staff entrance', 'SZ-S', [-60.5, 0, 668], 'L0', 'UPS-T'), D(2, 'baggage basement west', 'SZ-B', [-61, -6, 642], 'B1', 'UPS-T'), D(3, 'baggage basement east', 'SZ-B', [158, -6, 660], 'B1', 'UPS-T'), D(4, 'operations center', 'SZ-B', [-2, 12, 671], 'L2', 'UPS-T'), D(5, 'server room', 'SZ-B', [-66, -6, 657], 'B1', 'UPS-T'),
  D(6, 'pier A to the apron', 'SZ-R', [-134, 0, 590], 'L0', 'LV-PA-E'), D(7, 'pier B to the apron', 'SZ-R', [134, 0, 590], 'L0', 'LV-PB-E'), D(8, 'control tower', 'SZ-R', [-409, 0, 652], 'EXT', 'UPS-TW'), D(9, 'energy centre', 'SZ-R', [234, 0, 672], 'EXT', 'LV-EC-E'), D(10, 'cargo building', 'SZ-R', [619, 0, 466], 'EXT', 'LV-CG'),
];
export const FENCES = [[-1650, 930], [-1050, 930], [-560, 930], [520, 930], [1100, 930], [1700, 930], [1400, -420], [500, -420], [-500, -420], [-1400, -420]].map(([x, z], i) => ({ id: `FN-${i + 1}`, x: x!, z: z! }));
export const VGATES = [{ id: 'VG-1', tag: 'west', x: -420, z: 930 }, { id: 'VG-2', tag: 'east', x: 750, z: 930 }];
export type View = 'hall' | 'door' | 'fence' | 'road' | 'apron';
export const CAMERAS: { id: string; tag: string; view: View; at: string; pos: P3; level: AssetDef['level'] }[] = [
  { id: 'CAM-1', tag: 'check-in west', view: 'hall', at: 'CK-1', pos: [-100, 11, 681], level: 'L1' }, { id: 'CAM-2', tag: 'check-in east', view: 'hall', at: 'CK-4', pos: [100, 11, 681], level: 'L1' }, { id: 'CAM-3', tag: 'security west', view: 'hall', at: 'SEC-W', pos: [-30, 11, 659], level: 'L1' }, { id: 'CAM-4', tag: 'security east', view: 'hall', at: 'SEC-E', pos: [30, 11, 659], level: 'L1' },
  { id: 'CAM-5', tag: 'baggage door', view: 'door', at: 'DR-2', pos: [-58, -2, 646], level: 'B1' }, { id: 'CAM-6', tag: 'apron door pier A', view: 'door', at: 'DR-6', pos: [-133, 4, 586], level: 'L0' }, { id: 'CAM-7', tag: 'fence west', view: 'fence', at: 'FN-2', pos: [-1050, 6, 924], level: 'EXT' }, { id: 'CAM-8', tag: 'fence north', view: 'fence', at: 'FN-8', pos: [500, 6, -414], level: 'EXT' },
  { id: 'CAM-9', tag: 'gate west', view: 'road', at: 'VG-1', pos: [-409, 6, 937], level: 'EXT' }, { id: 'CAM-10', tag: 'gate east', view: 'road', at: 'VG-2', pos: [761, 6, 937], level: 'EXT' }, { id: 'CAM-11', tag: 'apron between the piers', view: 'apron', at: 'STAND-A2', pos: [-130, 13, 445], level: 'EXT' }, { id: 'CAM-12', tag: 'arrivals passport', view: 'hall', at: 'PPA-1', pos: [0, 4, 603], level: 'L0' },
];
export const PATROLS = [{ id: 'PT-1', tag: 'terminal', x: 20, z: 655, v: 1.9 }, { id: 'PT-2', tag: 'west car', x: -340, z: 600, v: 13 }, { id: 'PT-3', tag: 'east car', x: 420, z: 600, v: 13 }];
const a = (id: string, kind: string, tag: string, pos: P3, size: P3, level: AssetDef['level'], r: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag, system: 'security', pos, size, level, controller: 'ACS-1', ...r });
export const securityPack: Pack = {
  assets: [
    ...SEC_ZONES.map((z) => a(z.id, 'seczone', z.tag, z.pos, z.size, z.level)), ...DOORS.map((d) => a(d.id, 'secdoor', d.tag, d.pos, [1.3, 2.3, 0.2], d.level, { feed: d.feed, kw: 0.2, up: ['ACS-1'] })),
    ...FENCES.map((f, i) => a(f.id, 'fence', String(i + 1), [f.x, 0, f.z], [500, 2.6, 0.3], 'EXT', { feed: 'LV-AF', kw: 0.4 })), ...VGATES.map((g) => a(g.id, 'vehiclegate', g.tag, [g.x, 0, g.z], [14, 4, 8], 'EXT', { feed: 'LV-T-E', kw: 5 })),
    ...CAMERAS.map((c) => a(c.id, 'camera', c.tag, c.pos, [0.4, 0.4, 0.6], c.level, { feed: c.pos[0] < -200 && c.pos[2] > 0 && c.level === 'EXT' ? 'LV-AF' : c.level === 'EXT' ? 'LV-T-E' : 'UPS-T', kw: 0.1, controller: 'VMS-1' })),
    a('SCR-1', 'securitydesk', '', [22, 12, 655], [8, 1.2, 3], 'L2', { feed: 'UPS-T', kw: 3 }), a('ACS-1', 'accessserver', '', [-73, -6, 664], [0.8, 2.1, 1.1], 'B1', { feed: 'UPS-T', kw: 1 }), a('STF-1', 'staffcheck', '', [-64, 0, 670], [6, 2.4, 4], 'L0', { feed: 'LV-T-E', kw: 5 }),
  ],
  points: [
    ...DOORS.map((d) => pt(d.id, 'passes', '/h', { digits: 0, trend: d.id === 'DR-1', source: 'calculated' })), ...VGATES.flatMap((g) => [pt(g.id, 'vehicles', '', { digits: 0, trend: true }), pt(g.id, 'wait', 'min', { trend: true, source: 'calculated' })]), pt('STF-1', 'queue', '', { digits: 0, trend: true, source: 'calculated' }), pt('STF-1', 'wait', 'min', { source: 'calculated' }),
    pt('SCR-1', 'calls', '', { digits: 0, trend: true, source: 'calculated' }), pt('SCR-1', 'cameras', '', { digits: 0, source: 'calculated' }), ...Array.from({ length: SECURITY_LANES }, (_, i) => pt(laneId(i), 'trays', '', { digits: 0, trend: true })), ...Array.from({ length: SECURITY_LANES }, (_, i) => pt(laneId(i), 'health', '%', { digits: 0, source: 'calculated' })),
  ],
  alarms: [{ code: 'SE_DOOR', prio: 2, system: 'security' }, { code: 'SE_FENCE', prio: 2, system: 'security' }, { code: 'SE_ITEM', prio: 1, system: 'security' }, { code: 'SE_ZONE', prio: 1, system: 'security' }, { code: 'SE_CAMERA', prio: 3, system: 'security', delay: 5 }, { code: 'SE_SERVER', prio: 2, system: 'security', delay: 5 }, { code: 'SE_GATE', prio: 4, system: 'security', delay: 120 }, { code: 'SE_TRAYS', prio: 3, system: 'security', delay: 30 }],
  faults: [{ type: 'door_forced', system: 'security', kinds: ['secdoor'], alarm: 'SE_DOOR' }, { type: 'fence_touch', system: 'security', kinds: ['fence'], alarm: 'SE_FENCE' }, { type: 'lost_item', system: 'security', kinds: ['checkin'], alarm: 'SE_ITEM' }, { type: 'zone_breach', system: 'security', kinds: ['seczone'], alarm: 'SE_ZONE' }, { type: 'camera_loss', system: 'security', kinds: ['camera'], alarm: 'SE_CAMERA' }, { type: 'access_down', system: 'security', kinds: ['accessserver'], alarm: 'SE_SERVER' }, { type: 'tray_return', system: 'security', kinds: ['seclane'], alarm: 'SE_TRAYS' }],
};
