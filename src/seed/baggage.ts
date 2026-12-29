import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { CAROUSELS, CHECKIN_X } from './site';

type P3 = [number, number, number];
export type ZoneKind = 'collector' | 'trunk' | 'xray' | 'review' | 'inspect' | 'sorter' | 'coding' | 'store' | 'makeup' | 'transferin' | 'carousel';
/** One belt zone: `time` in seconds from end to end, `cap` bags fit on it, `gap` seconds between two bags. */
export interface ZoneDef { id: string; kind: ZoneKind; time: number; cap: number; gap: number; path: P3[]; loop?: boolean }
const Y = -5; // height of the belts in the baggage hall
const rect = (x0: number, z0: number, x1: number, z1: number, y: number): P3[] => [[x0, y, z1], [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
export const MAKEUPS = 8;
export const makeupX = (i: number) => 28 + i * 13;
export const ZONES: ZoneDef[] = [
  ...CHECKIN_X.map((x, i): ZoneDef => ({ id: `CB-${i + 1}`, kind: 'collector', time: 70, cap: 45, gap: 2, path: i < 2 ? [[x, 6.6, 671], [x, 6.6, 653.5], [x, -1.6, 652.5], [x, -1.6, 648 - i * 2], [-52, -1.6, 648 - i * 2], [-52, Y, 640]] : [[x, 6.6, 671], [x, 6.6, 653.5], [x, -1.6, 652.5], [x, -1.6, 653 + i * 2], [-52, -1.6, 653 + i * 2], [-52, Y, 652]] })),
  { id: 'TL-1', kind: 'trunk', time: 30, cap: 30, gap: 2, path: [[-52, Y, 640], [-32, Y, 640]] }, { id: 'TL-2', kind: 'trunk', time: 30, cap: 30, gap: 2, path: [[-52, Y, 652], [-32, Y, 652]] },
  { id: 'XR-1', kind: 'xray', time: 28, cap: 12, gap: 2.4, path: [[-32, Y, 640], [-14, Y, 640]] }, { id: 'XR-2', kind: 'xray', time: 28, cap: 12, gap: 2.4, path: [[-32, Y, 652], [-14, Y, 652]] },
  { id: 'OPR-1', kind: 'review', time: 45, cap: 26, gap: 3, path: [[-14, Y, 640], [-12, Y, 628], [8, Y, 628], [14, Y, 634]] },
  { id: 'INS-1', kind: 'inspect', time: 220, cap: 16, gap: 14, path: [[8, Y, 628], [8, Y, 616], [-10, Y, 616], [-10, Y, 610], [12, Y, 610], [14, Y, 630]] },
  { id: 'SRT-1', kind: 'sorter', time: 95, cap: 130, gap: 1.8, path: rect(18, 628, 128, 646, Y + 0.6), loop: true }, { id: 'SRT-2', kind: 'sorter', time: 95, cap: 130, gap: 1.8, path: rect(18, 629, 128, 645, Y + 2.4), loop: true },
  { id: 'MES-1', kind: 'coding', time: 55, cap: 14, gap: 9, path: [[18, Y, 646], [10, Y, 650], [10, Y, 660], [18, Y, 650]] },
  { id: 'EBS-1', kind: 'store', time: 40, cap: 600, gap: 1.5, path: [[30, Y, 647], [30, Y, 654], [128, Y, 654], [128, Y, 647]] },
  ...Array.from({ length: MAKEUPS }, (_, i): ZoneDef => ({ id: `MU-${i + 1}`, kind: 'makeup', time: 26, cap: 40, gap: 2.4, path: [[makeupX(i), Y, 628], [makeupX(i), Y, 608]] })),
  { id: 'TX-1', kind: 'transferin', time: 50, cap: 45, gap: 2, path: [[-56, Y, 610], [-56, Y, 652], [-52, Y, 652]] },
  ...CAROUSELS.map((x, i): ZoneDef => ({ id: `CAR-${i + 1}`, kind: 'carousel', time: 40, cap: 110, gap: 1.7, path: [[x, Y, 610], [x, Y, 640], [x, 0.6, 645]] })),
];
export const ZONE = new Map(ZONES.map((z) => [z.id, z]));
/** Loop of a carousel in the reclaim hall. */
export const carouselLoop = (i: number): P3[] => rect(CAROUSELS[i]! - 4, 631.3, CAROUSELS[i]! + 4, 652.8, 0.55);
const mid = (z: ZoneDef): P3 => { if (z.kind === 'carousel') return [z.path[0]![0], 0, 642]; if (z.kind === 'store') return [80, -6, 664]; const p = z.path, a = z.kind === 'collector' ? p[4]! : p[0]!, b = z.kind === 'collector' ? p[3]! : p[Math.min(2, p.length - 1)]!; return [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 0.9, (a[2] + b[2]) / 2]; };
const SIZE: Record<ZoneKind, P3> = { collector: [24, 1.6, 2], trunk: [20, 1.6, 2], xray: [8, 2.6, 2.6], review: [20, 1.6, 2], inspect: [18, 2.4, 6], sorter: [110, 1.4, 18], coding: [3, 1.8, 10], store: [100, 5, 18], makeup: [2, 1.6, 20], transferin: [2, 1.6, 40], carousel: [9.6, 0.6, 23] };

export const bagPack: Pack = {
  assets: [
    ...ZONES.map((z): AssetDef => ({ id: z.id, kind: `bag${z.kind}`, tag: z.id.split('-')[1]!, system: 'baggage', pos: mid(z), size: SIZE[z.kind], level: z.kind === 'carousel' ? 'L0' : 'B1', feed: 'LV-BH', kw: z.kind === 'sorter' ? 90 : z.kind === 'xray' ? 25 : z.kind === 'store' ? 45 : 12, controller: 'BHS-PLC-1' })),
    { id: 'BHS-1', kind: 'bagsystem', tag: '', system: 'baggage', pos: [0, -6, 676], size: [8, 2.2, 1], level: 'B1', feed: 'UPS-T', kw: 3, controller: 'BHS-PLC-1' },
  ],
  points: [
    ...ZONES.map((z) => pt(z.id, 'bags', '', { digits: 0, trend: true })), ...ZONES.map((z) => pt(z.id, 'running', '', { type: 'DI' })),
    ...ZONES.filter((z) => z.kind === 'sorter').map((z) => pt(z.id, 'speed', '%', { digits: 0 })),
    pt('BHS-1', 'inside', '', { source: 'calculated', trend: true, digits: 0 }), pt('BHS-1', 'rate', '/h', { source: 'calculated', trend: true, digits: 0 }), pt('BHS-1', 'time', 'min', { source: 'calculated', trend: true }), pt('BHS-1', 'leftbags', '', { source: 'calculated', trend: true, digits: 0 }), pt('BHS-1', 'noread', '%', { source: 'calculated', tech: 2 }), pt('BHS-1', 'mismatch', '', { source: 'calculated', digits: 0 }),
  ],
  alarms: [
    { code: 'BG_JAM', prio: 2, system: 'baggage', delay: 4 }, { code: 'BG_STOP', prio: 3, system: 'baggage', delay: 5 }, { code: 'BG_FULL', prio: 2, system: 'baggage', delay: 60, hold: 600 }, { code: 'BG_XRAY', prio: 2, system: 'baggage', delay: 5 }, { code: 'BG_NOREAD', prio: 3, system: 'baggage', delay: 60 }, { code: 'BG_LATE', prio: 3, system: 'baggage', delay: 60 },
  ],
  faults: [
    { type: 'bag_jam', system: 'baggage', kinds: ['bagcollector', 'bagtrunk', 'bagsorter', 'bagmakeup', 'bagtransferin', 'bagcarousel'], alarm: 'BG_JAM' }, { type: 'motor_trip', system: 'baggage', kinds: ['bagcollector', 'bagtrunk', 'bagsorter', 'bagmakeup', 'bagtransferin', 'bagcarousel'], alarm: 'BG_STOP' },
    { type: 'xray_down', system: 'baggage', kinds: ['bagxray'], alarm: 'BG_XRAY' }, { type: 'reader_dirty', system: 'baggage', kinds: ['bagsystem'], alarm: 'BG_NOREAD' },
  ],
};
/** Number on the tag of a bag. */
export const bagTag = (i: number) => `MR ${String(100000 + i).slice(-6)}`;
