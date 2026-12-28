import type { AssetDef } from '@/engine/types';
import { pt, type Pack } from './define';
import { CHECKIN_X, laneX, LEVELS, SECURITY_LANES, STANDS, gatePos } from './site';

export type GroupId = 'CK-1' | 'CK-2' | 'CK-3' | 'CK-4' | 'KSK-1' | 'SEC-W' | 'SEC-E' | 'TRF-1' | 'PPD-1' | 'PPA-1' | 'CUS-1';
export type Pool = 'agents' | 'security' | 'border' | 'customs';
/** People on duty. A lane needs five officers, a desk needs one person. */
export const STAFF: Record<Pool, number> = { agents: 42, security: 60, border: 12, customs: 4 };
/**
 * A service point: one queue in front of several positions.
 * `desks` positions need staff. `auto` positions are machines behind them in the same row.
 */
export interface GroupDef { id: GroupId; desks: number; auto: number; staff: number; pool?: Pool; server: (i: number) => string; queue: (i: number) => string; area: number; min: number }
export const GROUPS: GroupDef[] = [
  ...[0, 1, 2, 3].map((k): GroupDef => ({ id: `CK-${k + 1}` as GroupId, desks: 12, auto: 0, staff: 1, pool: 'agents', server: (i) => `C${k}.${[2, 8, 3, 9, 1, 7, 4, 10, 0, 6, 5, 11][i]}`, queue: (i) => `c${k}.${i}`, area: 300, min: 2 })),
  { id: 'KSK-1', desks: 0, auto: 12, staff: 0, server: (i) => `k${i}`, queue: (i) => `k${i % 12}`, area: 200, min: 0 },
  { id: 'SEC-W', desks: 5, auto: 0, staff: 5, pool: 'security', server: (i) => `S${4 - i}`, queue: (i) => `QW.${i}`, area: 370, min: 1 },
  { id: 'SEC-E', desks: 5, auto: 0, staff: 5, pool: 'security', server: (i) => `S${5 + i}`, queue: (i) => `QE.${i}`, area: 370, min: 1 },
  { id: 'TRF-1', desks: 2, auto: 0, staff: 5, pool: 'security', server: (i) => `t${i}`, queue: (i) => `T.${i}`, area: 200, min: 1 },
  { id: 'PPD-1', desks: 6, auto: 8, staff: 1, pool: 'border', server: (i) => `p${i < 6 ? 4 + i : [3, 10, 2, 11, 1, 12, 0, 13][i - 6]}`, queue: (i) => `q.${i}`, area: 330, min: 1 },
  { id: 'PPA-1', desks: 6, auto: 8, staff: 1, pool: 'border', server: (i) => `j${i < 6 ? 4 + i : [3, 10, 2, 11, 1, 12, 0, 13][i - 6]}`, queue: (i) => `i.${i}`, area: 1100, min: 1 },
  { id: 'CUS-1', desks: 4, auto: 0, staff: 1, pool: 'customs', server: (i) => `U${i}`, queue: () => 'U1', area: 100, min: 2 },
];
export const GROUP = new Map(GROUPS.map((g) => [g.id, g]));
/** Equipment that makes each security lane work. Lane 1 is in the west. */
export const laneId = (i: number) => `SEC-L${String(i + 1).padStart(2, '0')}`;

const L1 = LEVELS.L1;
const at = (id: string, kind: string, tag: string, system: AssetDef['system'], pos: [number, number, number], size: [number, number, number], level: AssetDef['level'], feed: string, kw: number, controller = 'DCS-1'): AssetDef => ({ id, kind, tag, system, pos, size, level, feed, kw, controller });
const groupPoints = (id: string) => [pt(id, 'queue', '', { source: 'calculated', trend: true, digits: 0 }), pt(id, 'wait', 'min', { source: 'calculated', trend: true }), pt(id, 'open', '', { digits: 0 }), pt(id, 'use', '%', { source: 'calculated', trend: true, digits: 0 }), pt(id, 'density', 'm²', { source: 'calculated', tech: 2 }), pt(id, 'served', '/h', { source: 'calculated', digits: 0 })];

export const paxPack: Pack = {
  assets: [
    ...CHECKIN_X.map((x, k) => at(`CK-${k + 1}`, 'checkin', String(k + 1), 'pax', [x, L1, 663], [9, 3.5, 19], 'L1', 'LV-T-E', 14)),
    at('KSK-1', 'kiosks', '', 'pax', [0, L1, 678.9], [184, 1.4, 0.8], 'L1', 'LV-T-N', 5),
    at('SEC-W', 'security', 'west', 'pax', [-30, L1, 653], [52, 0.2, 5], 'L1', 'LV-T-E', 1, 'SECMS-1'), at('SEC-E', 'security', 'east', 'pax', [30, L1, 653], [52, 0.2, 5], 'L1', 'LV-T-E', 1, 'SECMS-1'),
    ...Array.from({ length: SECURITY_LANES }, (_, i) => at(laneId(i), 'seclane', String(i + 1), 'pax', [laneX(i) - 0.6, L1, 641.5], [3.4, 2.2, 13], 'L1', 'LV-T-E', 9, 'SECMS-1')),
    at('TRF-1', 'transfer', '', 'pax', [0, L1, 603.8], [18, 2.4, 2], 'L1', 'LV-T-E', 12, 'SECMS-1'),
    at('PPD-1', 'passport', 'departures', 'pax', [0, L1, 625.5], [104, 1.4, 3], 'L1', 'LV-T-E', 6, 'BCS-1'), at('PPA-1', 'passport', 'arrivals', 'pax', [0, 0, 613.5], [148, 1.4, 3], 'L0', 'LV-T-E', 8, 'BCS-1'),
    at('CUS-1', 'customs', '', 'pax', [0, 0, 662.6], [66, 1, 1.4], 'L0', 'LV-T-E', 2, 'BCS-1'),
    at('FIDS-1', 'fids', '', 'pax', [0, L1 + 3.4, 676.5], [12, 2.2, 0.3], 'L1', 'LV-T-N', 6, 'AODB-1'), at('LNK-AODB', 'dblink', '', 'pax', [-90, -6, 666], [1, 2, 1], 'B1', 'UPS-T', 1, 'AODB-1'),
    ...STANDS.filter((s) => !s.cargo).map((s): AssetDef => { const g = gatePos(s); return at(`GATE-${s.id}`, 'gate', s.id, 'pax', s.contact ? [g[0] + (Math.sign(s.nose[0] - g[0]) || 1) * 6, L1, g[2]] : [g[0] + (s.pier === 'A' ? 13.7 : -13.7), 0, g[2]], s.contact ? [1.4, 1.2, 4] : [1, 1.2, 2], s.contact ? 'L1' : 'L0', `LV-P${s.pier}-E`, 2); }),
  ],
  points: [
    pt('BLD-T', 'people', '', { source: 'calculated', trend: true, digits: 0 }), pt('BLD-T', 'landside', '', { source: 'calculated', digits: 0 }), pt('BLD-T', 'airside', '', { source: 'calculated', digits: 0 }), pt('BLD-T', 'arrivals', '', { source: 'calculated', digits: 0 }),
    pt('BLD-T', 'missed', '', { source: 'calculated', trend: true, digits: 0 }), pt('BLD-T', 'atrisk', '', { source: 'calculated', trend: true, digits: 0 }), pt('BLD-T', 'comfort', '%', { source: 'calculated', trend: true, digits: 0 }),
    ...GROUPS.flatMap((g) => groupPoints(g.id)),
    ...STANDS.filter((s) => !s.cargo).map((s) => pt(`GATE-${s.id}`, 'waiting', '', { source: 'calculated', digits: 0 })),
    pt('FIDS-1', 'age', 's', { source: 'calculated', digits: 0 }), pt('LNK-AODB', 'link', '', { type: 'DI' }),
  ],
  alarms: [
    { code: 'PX_QUEUE', prio: 3, system: 'pax', delay: 120, hold: 600 }, { code: 'PX_CROWD', prio: 2, system: 'pax', delay: 60 }, { code: 'PX_RISK', prio: 2, system: 'pax', delay: 60 },
    { code: 'PX_LANE', prio: 3, system: 'pax', delay: 5 }, { code: 'PX_FIDS', prio: 2, system: 'pax', delay: 30 }, { code: 'PX_STAFF', prio: 3, system: 'pax' }, { code: 'PX_LINK', prio: 2, system: 'pax', delay: 5 },
  ],
  faults: [
    { type: 'lane_down', system: 'pax', kinds: ['seclane', 'transfer'], alarm: 'PX_LANE' }, { type: 'egates_down', system: 'pax', kinds: ['passport'], alarm: 'PX_LANE' },
    { type: 'staff_short', system: 'pax', kinds: ['security'], alarm: 'PX_STAFF', severity: true },
    { type: 'link_down', system: 'pax', kinds: ['dblink'], alarm: 'PX_LINK' }, { type: 'system_slow', system: 'pax', kinds: ['checkin'] },
  ],
};
