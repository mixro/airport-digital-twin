import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';

/** Area switches: each one has two fibre links, one to each core switch. */
export const AREAS: { id: string; tag: string; pos: [number, number, number]; level: AssetDef['level']; feed: string }[] = [
  { id: 'SW-T', tag: 'terminal', pos: [-74, 6, 653], level: 'L1', feed: 'UPS-T' }, { id: 'SW-PA', tag: 'pier A', pos: [-163.5, 0, 596], level: 'L0', feed: 'LV-PA-E' }, { id: 'SW-PB', tag: 'pier B', pos: [163.5, 0, 596], level: 'L0', feed: 'LV-PB-E' }, { id: 'SW-BH', tag: 'baggage', pos: [-8, -6, 676], level: 'B1', feed: 'UPS-T' },
  { id: 'SW-AF', tag: 'airfield', pos: [-464, 0, 656], level: 'EXT', feed: 'UPS-AF' }, { id: 'SW-TW', tag: 'control tower', pos: [-412, 0, 648], level: 'EXT', feed: 'UPS-TW' }, { id: 'SW-EC', tag: 'energy centre', pos: [284, 0, 664], level: 'EXT', feed: 'LV-EC-E' }, { id: 'SW-FU', tag: 'fuel and water', pos: [-998, 0, 446], level: 'EXT', feed: 'LV-FU' }, { id: 'SW-CG', tag: 'cargo', pos: [636, 0, 494], level: 'EXT', feed: 'LV-CG' },
];
export const CORES = ['SW-C1', 'SW-C2'], HOSTS = ['SRV-1', 'SRV-2'];
/** Programs that run on the servers. When one server stops, the other one takes over. */
export const APPS = [{ id: 'AODB-1', tag: 'airport database' }, { id: 'FDS-1', tag: 'flight screens' }, { id: 'DCS-1', tag: 'check-in and boarding' }, { id: 'BMSG-1', tag: 'baggage messages' }];
/** Way of one flight update: which program or area must work for each receiver. */
export const HOPS: { k: string; app?: string; area?: string; s: number }[] = [
  { k: 'aodb', app: 'AODB-1', s: 1 }, { k: 'screens', app: 'FDS-1', area: 'SW-T', s: 4 }, { k: 'gate', app: 'FDS-1', area: 'pier', s: 5 }, { k: 'checkin', app: 'DCS-1', area: 'SW-T', s: 3 }, { k: 'bags', app: 'BMSG-1', area: 'SW-BH', s: 6 }, { k: 'stands', area: 'SW-T', s: 3 }, { k: 'tower', area: 'SW-TW', s: 4 }, { k: 'voice', area: 'SW-T', s: 9 }, { k: 'phones', app: 'FDS-1', s: 12 },
];
/** The area switch that carries the readings of an asset. */
export function areaOf(a: AssetDef): string {
  const [x, y, z] = a.pos;
  if (a.system === 'agl' || a.system === 'navaids' || a.system === 'weather' || a.system === 'traffic') return 'SW-AF';
  if (a.system === 'baggage') return 'SW-BH'; if (x < -600) return 'SW-FU'; if (x < -400) return 'SW-AF'; if (x > 600) return 'SW-CG'; if (x > 230 && z > 600) return 'SW-EC';
  if (z < 600 && z > 300 && Math.abs(x) > 60) return x < 0 ? 'SW-PA' : 'SW-PB'; void y; return z < 300 ? 'SW-AF' : 'SW-T';
}
const B = -6, a = (id: string, kind: string, tag: string, pos: [number, number, number], r: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag, system: 'it', pos, size: [0.8, 2.1, 1.1], level: 'B1', controller: 'NMS-1', ...r });
export const itPack: Pack = {
  assets: [
    a('SRV-1', 'server', '1', [-94, B, 660], { feed: 'UPS-T', kw: 18, size: [2.4, 2.1, 1.1] }), a('SRV-2', 'server', '2', [-89, B, 660], { feed: 'UPS-T', kw: 18, size: [2.4, 2.1, 1.1] }), a('SAN-1', 'storage', '', [-85, B, 660], { feed: 'UPS-T', kw: 9 }),
    a('SW-C1', 'coreswitch', '1', [-82, B, 660], { feed: 'UPS-T', kw: 3 }), a('SW-C2', 'coreswitch', '2', [-82, B, 664], { feed: 'UPS-T', kw: 3 }),
    ...AREAS.map((s) => a(s.id, 'areaswitch', s.tag, s.pos, { level: s.level, feed: s.feed, kw: 1, up: ['SW-C1', 'SW-C2'], size: [0.7, 1.8, 0.5] })),
    ...APPS.map((s, i) => a(s.id, 'program', s.tag, [-94 + i * 1.6, B, 664], { up: ['SRV-1', 'SRV-2', 'SAN-1'], size: [0.5, 1.6, 0.5] })),
    a('NTP-1', 'timeserver', '', [-79, B, 660], { feed: 'UPS-T', kw: 0.3 }), a('WLC-1', 'wifi', '', [-79, B, 664], { feed: 'UPS-T', kw: 4, up: ['SW-T'] }), a('TEL-1', 'telephone', '', [-76, B, 660], { feed: 'UPS-T', kw: 2 }),
    a('RAD-1', 'radio', 'main', [-428, 0, 655], { level: 'EXT', feed: 'UPS-TW', kw: 2 }), a('RAD-2', 'radio', 'reserve', [-428, 0, 648], { level: 'EXT', feed: 'UPS-TW', kw: 1 }),
  ],
  points: [
    ...HOSTS.flatMap((h) => [pt(h, 'cpu', '%', { digits: 0, trend: true }), pt(h, 'inlet', '°C', { trend: true })]), ...[...CORES, ...AREAS.map((x) => x.id)].flatMap((s) => [pt(s, 'traffic', 'Mbit/s', { digits: 0, trend: true }), pt(s, 'paths', '', { digits: 0 })]),
    ...APPS.map((p) => pt(p.id, 'answer', 'ms', { digits: 0, trend: true })), pt('NTP-1', 'offset', 's', { digits: 1, trend: true }), pt('WLC-1', 'users', '', { digits: 0, trend: true, source: 'calculated' }), pt('RAD-1', 'airtime', '%', { digits: 0, trend: true }), pt('AODB-1', 'updates', '/h', { digits: 0, source: 'calculated' }),
  ],
  alarms: [{ code: 'IT_SERVER', prio: 2, system: 'it' }, { code: 'IT_APP', prio: 1, system: 'it', delay: 5 }, { code: 'IT_CORE', prio: 2, system: 'it' }, { code: 'IT_AREA', prio: 2, system: 'it', delay: 3 }, { code: 'IT_PATH', prio: 3, system: 'it', delay: 5 }, { code: 'IT_TIME', prio: 3, system: 'it', delay: 10 }, { code: 'IT_DEVICE', prio: 3, system: 'it', delay: 5 }, { code: 'IT_RADIO', prio: 2, system: 'it' }],
  faults: [{ type: 'server_fail', system: 'it', kinds: ['server', 'storage'], alarm: 'IT_SERVER' }, { type: 'program_fail', system: 'it', kinds: ['program'], alarm: 'IT_APP' }, { type: 'switch_fail', system: 'it', kinds: ['coreswitch', 'areaswitch'], alarm: 'IT_AREA' }, { type: 'fibre_cut', system: 'it', kinds: ['areaswitch'], alarm: 'IT_PATH' }, { type: 'device_fail', system: 'it', kinds: ['timeserver', 'wifi', 'telephone', 'radio'], alarm: 'IT_DEVICE' }],
};
