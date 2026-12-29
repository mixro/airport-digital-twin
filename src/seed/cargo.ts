import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';

/** Work times in seconds. One lot is one truck with up to four units (containers or pallets). */
export const CARGO = { docks: 6, lot: 4, unload: 900, scan: 180, build: 2400, move: 240, freighter: 24, belly: 4, cut: 2700, coolMax: 8, rack: 160 };
export const DOCKS = Array.from({ length: CARGO.docks }, (_, i) => `CD-${i + 1}`), SCANS = ['CGX-1', 'CGX-2'], BUILDS = Array.from({ length: 6 }, (_, i) => `BUP-${i + 1}`);
const a = (id: string, kind: string, tag: string, pos: [number, number, number], size: [number, number, number], r: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag, system: 'cargo', pos, size, level: 'EXT', feed: 'LV-CG', ...r });
export const cargoPack: Pack = {
  assets: [
    ...DOCKS.map((id, i) => a(id, 'truckdock', String(i + 1), [656.5 + i * 42, 0, 497], [8, 5, 5], { kw: 4 })),
    ...SCANS.map((id, i) => a(id, 'cargoscan', String(i + 1), [690 + i * 70, 0, 484], [9, 3.4, 4], { kw: 18, up: [DOCKS[i * 3]!] })),
    ...BUILDS.map((id, i) => a(id, 'buildup', String(i + 1), [642 + i * 27, 0, 468], [7, 0.6, 5], { kw: 5, up: [SCANS[i % 2]!] })),
    a('CST-1', 'coldstore', '', [842, 0, 468], [56, 7, 40], { kw: 70, up: ['CGX-2'] }), a('RACK-1', 'cargorack', '', [722, 0, 446], [170, 11, 6], { up: BUILDS }), a('ETV-1', 'etv', '', [722, 0, 438], [7, 11, 4], { kw: 45, up: ['RACK-1'] }),
  ],
  points: [
    pt('BLD-CG', 'trucks', '', { digits: 0, trend: true }), pt('BLD-CG', 'export', '', { digits: 0, trend: true, source: 'calculated' }), pt('BLD-CG', 'import', '', { digits: 0, trend: true, source: 'calculated' }), pt('BLD-CG', 'cgleft', '', { digits: 0, source: 'calculated' }),
    ...SCANS.map((id) => pt(id, 'cgqueue', '', { digits: 0, trend: true })), pt('CST-1', 'temp', '°C', { trend: true }), pt('CST-1', 'units', '', { digits: 0 }), pt('RACK-1', 'used', '%', { digits: 0, trend: true }),
  ],
  alarms: [{ code: 'CG_SCAN', prio: 3, system: 'cargo' }, { code: 'CG_COLD', prio: 2, system: 'cargo', delay: 60 }, { code: 'CG_ETV', prio: 3, system: 'cargo' }, { code: 'CG_DOCK', prio: 4, system: 'cargo' }, { code: 'CG_CUT', prio: 3, system: 'cargo' }],
  faults: [{ type: 'cargo_scan', system: 'cargo', kinds: ['cargoscan'], alarm: 'CG_SCAN' }, { type: 'cold_fail', system: 'cargo', kinds: ['coldstore'], alarm: 'CG_COLD' }, { type: 'etv_fail', system: 'cargo', kinds: ['etv'], alarm: 'CG_ETV' }, { type: 'dock_block', system: 'cargo', kinds: ['truckdock'], alarm: 'CG_DOCK' }],
};
