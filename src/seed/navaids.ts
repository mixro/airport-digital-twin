import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { RUNWAY } from './site';

const H = RUNWAY.half;
export type RunwayEnd = '09' | '27';
/** Every transmitter pair has a monitor. RVR = runway visual range. */
export const NAV: { id: string; kind: string; tag: string; pos: [number, number, number]; size: [number, number, number]; kw: number; rw?: RunwayEnd; pair?: boolean }[] = [
  { id: 'LOC-09', kind: 'localizer', tag: '09', pos: [H + 300, 0, 0], size: [2, 3.5, 32], kw: 2, rw: '09', pair: true }, { id: 'GP-09', kind: 'glidepath', tag: '09', pos: [-H + 300, 0, -122], size: [3, 14, 3], kw: 1.5, rw: '09', pair: true },
  { id: 'LOC-27', kind: 'localizer', tag: '27', pos: [-H - 960, 0, 0], size: [2, 3.5, 32], kw: 2, rw: '27', pair: true }, { id: 'GP-27', kind: 'glidepath', tag: '27', pos: [H - 300, 0, -122], size: [3, 14, 3], kw: 1.5, rw: '27', pair: true },
  { id: 'DME-1', kind: 'dme', tag: '', pos: [-H + 306, 0, -128], size: [2, 8, 2], kw: 1 }, { id: 'SMR-1', kind: 'surfaceradar', tag: '', pos: [-420, 49, 652], size: [3, 2, 3], kw: 4 }, { id: 'MLAT-1', kind: 'mlat', tag: '', pos: [-428, 0, 644], size: [1.4, 2, 1], kw: 1 },
  { id: 'RVR-1', kind: 'rvr', tag: 'touchdown', pos: [-H + 330, 0, 116], size: [3, 3, 1], kw: 0.4 }, { id: 'RVR-2', kind: 'rvr', tag: 'midpoint', pos: [60, 0, 116], size: [3, 3, 1], kw: 0.4 }, { id: 'RVR-3', kind: 'rvr', tag: 'stop end', pos: [H - 330, 0, 116], size: [3, 3, 1], kw: 0.4 },
];
export const NAVID = new Map(NAV.map((n) => [n.id, n]));
export const navPack: Pack = {
  assets: NAV.map((n): AssetDef => ({ id: n.id, kind: n.kind, tag: n.tag, system: 'navaids', pos: n.pos, size: n.size, level: 'EXT', feed: n.id === 'SMR-1' || n.id === 'MLAT-1' ? 'UPS-TW' : 'UPS-AF', kw: n.kw, controller: 'RMM-1' })),
  points: [
    ...NAV.filter((n) => n.pair).flatMap((n) => [pt(n.id, 'signal', '%', { digits: 0, trend: true }), pt(n.id, 'deviation', 'µA', { digits: 1, trend: true, tech: 2 }), pt(n.id, 'tx', '', { digits: 0 })]),
    ...NAV.filter((n) => n.kind === 'rvr').map((n) => pt(n.id, 'range', 'm', { digits: 0, trend: true })), ...['DME-1', 'SMR-1', 'MLAT-1'].map((id) => pt(id, 'signal', '%', { digits: 0 })),
  ],
  alarms: [
    { code: 'NV_CHANGE', prio: 3, system: 'navaids' }, { code: 'NV_OFF', prio: 2, system: 'navaids', delay: 3 }, { code: 'NV_CAT', prio: 2, system: 'navaids', delay: 5 },
  ],
  faults: [
    { type: 'tx_fail', system: 'navaids', kinds: ['localizer', 'glidepath'], alarm: 'NV_CHANGE' }, { type: 'signal_drift', system: 'navaids', kinds: ['localizer', 'glidepath'], alarm: 'NV_OFF' }, { type: 'nav_fail', system: 'navaids', kinds: ['dme', 'surfaceradar', 'mlat', 'rvr'], alarm: 'NV_OFF' },
  ],
};
