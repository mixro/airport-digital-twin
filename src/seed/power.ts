import type { AssetDef, LoadClass } from '@/engine/types';
import { pt, type Pack } from './define';

type P3 = [number, number, number];
/** Supply boards. Their IDs stay the same in every phase; the electrical model decides if they are alive. */
export interface BoardDef { id: string; tag: string; pos: P3; level: AssetDef['level']; from: string; cls: LoadClass; order: number; gridOnly?: boolean }
/** `gridOnly` boards stay off while the generators run: chillers and stand power are too large.
 * `order` is the step in which the board returns when the generators run. */
export const BOARDS: BoardDef[] = [
  { id: 'LV-AF', tag: 'airfield', pos: [-470, 0, 640], level: 'EXT', from: 'TX-AF', cls: 'short', order: 1 },
  { id: 'LV-TW', tag: 'control tower', pos: [-420, 0, 652], level: 'EXT', from: 'TX-AF', cls: 'short', order: 1 },
  { id: 'LV-T-E', tag: 'terminal essential', pos: [-120, -6, 660], level: 'B1', from: 'LM-1', cls: 'essential', order: 2 },
  { id: 'LV-PA-E', tag: 'pier A essential', pos: [-150, 0, 580], level: 'L0', from: 'LM-1', cls: 'essential', order: 3 },
  { id: 'LV-PB-E', tag: 'pier B essential', pos: [150, 0, 580], level: 'L0', from: 'LM-1', cls: 'essential', order: 3 },
  { id: 'LV-EC-E', tag: 'energy centre essential', pos: [312, 0, 690], level: 'EXT', from: 'TX-E1', cls: 'essential', order: 4 },
  { id: 'LV-FU', tag: 'fuel farm', pos: [-1000, 0, 440], level: 'EXT', from: 'TX-FU', cls: 'essential', order: 5 },
  { id: 'LV-BH', tag: 'baggage hall', pos: [60, -6, 660], level: 'B1', from: 'LM-1', cls: 'essential', order: 6 },
  { id: 'LV-CG', tag: 'cargo', pos: [640, 0, 490], level: 'EXT', from: 'TX-CG', cls: 'essential', order: 7 },
  { id: 'LV-T-N', tag: 'terminal normal', pos: [-112, -6, 660], level: 'B1', from: 'LM-2', cls: 'normal', order: 8 },
  { id: 'LV-PA-N', tag: 'pier A normal', pos: [-150, 0, 574], level: 'L0', from: 'LM-2', cls: 'normal', order: 9, gridOnly: true },
  { id: 'LV-PB-N', tag: 'pier B normal', pos: [150, 0, 574], level: 'L0', from: 'LM-2', cls: 'normal', order: 10, gridOnly: true },
  { id: 'LV-EC-N', tag: 'energy centre normal', pos: [326, 0, 690], level: 'EXT', from: 'TX-E2', cls: 'normal', order: 11, gridOnly: true },
];
export interface UpsDef { id: string; tag: string; pos: P3; level: AssetDef['level']; from: string; kw: number }
export const UPSS: UpsDef[] = [
  { id: 'UPS-T', tag: 'terminal', pos: [-100, -6, 672], level: 'B1', from: 'LV-T-E', kw: 200 },
  { id: 'UPS-TW', tag: 'control tower', pos: [-416, 0, 648], level: 'EXT', from: 'LV-TW', kw: 60 },
  { id: 'UPS-AF', tag: 'airfield', pos: [-470, 0, 648], level: 'EXT', from: 'LV-AF', kw: 160 },
];
/** Generators: electrical power that one set may carry for a long time. */
export const GENS = [{ id: 'GEN-1', kw: 2000 }, { id: 'GEN-2', kw: 2000 }, { id: 'GEN-3', kw: 2000 }];

export interface NodeDef { id: string; kind: 'gridfeed' | 'maintrafo' | 'mvboard' | 'ringstation' | 'cable' | 'lvtrafo' | 'lvmain'; tag: string; pos: P3; size: P3; level: AssetDef['level']; kva?: number }
export const NODES: NodeDef[] = [
  { id: 'GF-1', kind: 'gridfeed', tag: '1', pos: [249, 0, 612], size: [6, 5, 5], level: 'EXT' }, { id: 'GF-2', kind: 'gridfeed', tag: '2', pos: [266, 0, 612], size: [6, 5, 5], level: 'EXT' },
  { id: 'TR-1', kind: 'maintrafo', tag: '1', pos: [249.5, 0, 628], size: [9, 6, 12], level: 'EXT', kva: 10000 }, { id: 'TR-2', kind: 'maintrafo', tag: '2', pos: [266.5, 0, 628], size: [9, 6, 12], level: 'EXT', kva: 10000 },
  { id: 'MV-A', kind: 'mvboard', tag: 'A', pos: [248, 0, 650], size: [14, 2.4, 1.6], level: 'EXT' }, { id: 'MV-B', kind: 'mvboard', tag: 'B', pos: [268, 0, 650], size: [14, 2.4, 1.6], level: 'EXT' }, { id: 'MV-G', kind: 'mvboard', tag: 'G (generators)', pos: [258, 0, 664], size: [14, 2.4, 1.6], level: 'EXT' },
  { id: 'SS-T', kind: 'ringstation', tag: 'terminal', pos: [-140, -6, 662], size: [8, 2.4, 2], level: 'B1' }, { id: 'SS-AF', kind: 'ringstation', tag: 'airfield', pos: [-485, 0, 654], size: [6, 2.4, 2], level: 'EXT' },
  { id: 'SS-FU', kind: 'ringstation', tag: 'fuel farm', pos: [-1010, 0, 432], size: [6, 2.6, 3], level: 'EXT' }, { id: 'SS-CG', kind: 'ringstation', tag: 'cargo', pos: [628, 0, 494], size: [6, 2.6, 3], level: 'EXT' },
  ...([[1, [40, -1, 712], [396, 1, 1]], [2, [-310, -1, 700], [340, 1, 1]], [3, [-745, -1, 540], [520, 1, 1]], [4, [-190, -1, 940], [1640, 1, 1]], [5, [450, -1, 600], [360, 1, 1]]] as [number, P3, P3][]).map(([n, pos, size]): NodeDef => ({ id: `RC-${n}`, kind: 'cable', tag: String(n), pos, size, level: 'UG' })),
  { id: 'TX-T1', kind: 'lvtrafo', tag: 'terminal 1', pos: [-152, -6, 666], size: [3, 2.6, 2], level: 'B1', kva: 4000 }, { id: 'TX-T2', kind: 'lvtrafo', tag: 'terminal 2', pos: [-152, -6, 672], size: [3, 2.6, 2], level: 'B1', kva: 4000 },
  { id: 'TX-AF', kind: 'lvtrafo', tag: 'airfield', pos: [-492, 0, 654], size: [3, 2.6, 2], level: 'EXT', kva: 1000 }, { id: 'TX-FU', kind: 'lvtrafo', tag: 'fuel farm', pos: [-1010, 0, 438], size: [3, 2.6, 2], level: 'EXT', kva: 1000 }, { id: 'TX-CG', kind: 'lvtrafo', tag: 'cargo', pos: [628, 0, 488], size: [3, 2.6, 2], level: 'EXT', kva: 1600 },
  { id: 'TX-E1', kind: 'lvtrafo', tag: 'energy centre 1', pos: [300, 0, 690], size: [3, 2.6, 2], level: 'EXT', kva: 2500 }, { id: 'TX-E2', kind: 'lvtrafo', tag: 'energy centre 2', pos: [300, 0, 684], size: [3, 2.6, 2], level: 'EXT', kva: 5000 },
  { id: 'LM-1', kind: 'lvmain', tag: '1', pos: [-140, -6, 668], size: [8, 2.3, 1], level: 'B1' }, { id: 'LM-2', kind: 'lvmain', tag: '2', pos: [-140, -6, 673], size: [8, 2.3, 1], level: 'B1' },
];
/** `prot` = breaker with protection: it opens by itself on a fault. Other switches can open and close by hand or by automation. */
export interface SwitchDef { id: string; a: string; b: string; closed: boolean; prot: boolean; kind: 'breaker' | 'coupler' | 'ringswitch' }
const q = (id: string, a: string, b: string, closed = true, kind: SwitchDef['kind'] = 'breaker'): SwitchDef => ({ id, a, b, closed, prot: kind !== 'ringswitch', kind });
export const SWITCHES: SwitchDef[] = [
  q('Q-F1', 'GF-1', 'TR-1'), q('Q-F2', 'GF-2', 'TR-2'), q('Q-M1', 'TR-1', 'MV-A'), q('Q-M2', 'TR-2', 'MV-B'), q('Q-BC', 'MV-A', 'MV-B', false, 'coupler'),
  q('Q-G1', 'GEN-1', 'MV-G', false), q('Q-G2', 'GEN-2', 'MV-G', false), q('Q-G3', 'GEN-3', 'MV-G', false), q('Q-GA', 'MV-G', 'MV-A', false), q('Q-GB', 'MV-G', 'MV-B', false),
  q('Q-R1', 'MV-A', 'RC-1'), q('S-1B', 'RC-1', 'SS-T', true, 'ringswitch'), q('S-2A', 'SS-T', 'RC-2', false, 'ringswitch'), q('S-2B', 'RC-2', 'SS-AF', true, 'ringswitch'), q('S-3A', 'SS-AF', 'RC-3', true, 'ringswitch'), q('S-3B', 'RC-3', 'SS-FU', true, 'ringswitch'),
  q('S-4A', 'SS-FU', 'RC-4', true, 'ringswitch'), q('S-4B', 'RC-4', 'SS-CG', true, 'ringswitch'), q('S-5A', 'SS-CG', 'RC-5', true, 'ringswitch'), q('Q-R5', 'MV-B', 'RC-5'),
  q('Q-T1', 'SS-T', 'TX-T1'), q('Q-T2', 'SS-T', 'TX-T2'), q('Q-AF', 'SS-AF', 'TX-AF'), q('Q-FU', 'SS-FU', 'TX-FU'), q('Q-CG', 'SS-CG', 'TX-CG'), q('Q-E1', 'MV-A', 'TX-E1'), q('Q-E2', 'MV-B', 'TX-E2'),
  q('K-1', 'TX-T1', 'LM-1'), q('K-2', 'TX-T2', 'LM-2'), q('K-LC', 'LM-1', 'LM-2', false, 'coupler'),
];
export const SWITCH = new Map(SWITCHES.map((s) => [s.id, s]));

const nodeOf = new Map(NODES.map((n) => [n.id, n]));
/** Breakers stand in small groups next to the board that they belong to. */
function place(s: SwitchDef, i: number): { pos: P3; level: AssetDef['level'] } {
  const near = nodeOf.get(['SS-T', 'SS-AF', 'SS-FU', 'SS-CG'].find((k) => s.a === k || s.b === k) ?? (s.id.startsWith('K') ? 'LM-1' : s.id.startsWith('Q-G') ? 'MV-G' : s.id === 'Q-F1' || s.id === 'Q-F2' ? s.a : s.b === 'MV-B' || s.a === 'MV-B' ? 'MV-B' : 'MV-A'))!;
  return { pos: [near.pos[0] - 5 + (i % 6) * 2, near.pos[1], near.pos[2] + (near.kind === 'gridfeed' ? 7 : 3)], level: near.level };
}
const node = (id: string, kind: string, tag: string, pos: P3, size: P3, level: AssetDef['level'], x: Partial<AssetDef> = {}): AssetDef => ({ id, kind, tag, system: 'electrical', pos, size, level, controller: 'PMS-1', ...x });
/** The normal way of the power, from every node to the next one towards the grid. */
const NORMAL_UP: Record<string, string> = { 'TR-1': 'GF-1', 'TR-2': 'GF-2', 'MV-A': 'TR-1', 'MV-B': 'TR-2', 'RC-1': 'MV-A', 'SS-T': 'RC-1', 'RC-5': 'MV-B', 'SS-CG': 'RC-5', 'RC-4': 'SS-CG', 'SS-FU': 'RC-4', 'RC-3': 'SS-FU', 'SS-AF': 'RC-3', 'RC-2': 'SS-AF', 'TX-T1': 'SS-T', 'TX-T2': 'SS-T', 'TX-AF': 'SS-AF', 'TX-FU': 'SS-FU', 'TX-CG': 'SS-CG', 'TX-E1': 'MV-A', 'TX-E2': 'MV-B', 'LM-1': 'TX-T1', 'LM-2': 'TX-T2' };
const kw = (id: string) => pt(id, 'kw', 'kW', { digits: 0, trend: true });

export const powerPack: Pack = {
  assets: [
    ...NODES.map((n) => node(n.id, n.kind, n.tag, n.pos, n.size, n.level, NORMAL_UP[n.id] ? { feed: NORMAL_UP[n.id]! } : {})),
    ...GENS.map((g, i) => node(g.id, 'generator', String(i + 1), [250 + i * 9, 0, 682], [4, 3.4, 10], 'EXT')),
    ...SWITCHES.map((s, i) => { const p = place(s, i); return node(s.id, s.kind, s.id, p.pos, [1.2, 2, 0.8], p.level); }),
    ...BOARDS.map((b) => node(b.id, 'board', b.tag, b.pos, [4, 2.2, 1], b.level, { feed: b.from, loadClass: b.cls })),
    ...UPSS.map((u) => node(u.id, 'ups', u.tag, u.pos, [3, 2, 1], u.level, { feed: u.from, loadClass: 'nobreak' })),
    node('PMS-1', 'pms', '', [280, 0, 664], [2, 2.2, 1], 'EXT', { feed: 'UPS-T', kw: 1 }),
  ],
  points: [
    ...['MV-A', 'MV-B', 'MV-G'].flatMap((id) => [kw(id), pt(id, 'kv', 'kV', { digits: 2 }), pt(id, 'hz', 'Hz', { digits: 2, trend: id === 'MV-G' })]),
    ...NODES.filter((n) => n.kind === 'maintrafo' || n.kind === 'lvtrafo').flatMap((n) => [kw(n.id), pt(n.id, 'loadpct', '%', { digits: 0, source: 'calculated' })]),
    ...NODES.filter((n) => n.kind === 'gridfeed' || n.kind === 'ringstation' || n.kind === 'cable' || n.kind === 'lvmain').map((n) => kw(n.id)),
    ...BOARDS.map((b) => kw(b.id)),
    ...GENS.flatMap((g) => [kw(g.id), pt(g.id, 'rpm', 'rpm', { digits: 0 }), pt(g.id, 'hz', 'Hz', { digits: 2, tech: 2 }), pt(g.id, 'fuel', '%', { digits: 0 }), pt(g.id, 'hours', 'h', { digits: 1, tech: 2 })]),
    ...UPSS.flatMap((u) => [kw(u.id), pt(u.id, 'charge', '%', { digits: 0, trend: true }), pt(u.id, 'left', 'min', { digits: 0, source: 'calculated' })]),
  ],
  alarms: [
    { code: 'EL_GRID', prio: 1, system: 'electrical' }, { code: 'EL_BOARD_DEAD', prio: 2, system: 'electrical', delay: 1 }, { code: 'EL_TRIP', prio: 2, system: 'electrical' }, { code: 'EL_GEN_FAIL', prio: 1, system: 'electrical' },
    { code: 'EL_GEN_RUN', prio: 3, system: 'electrical' }, { code: 'EL_BATTERY', prio: 3, system: 'electrical', delay: 20 }, { code: 'EL_BATTERY_LOW', prio: 1, system: 'electrical' }, { code: 'EL_OVERLOAD', prio: 2, system: 'electrical', delay: 10 },
    { code: 'EL_UPS_FAULT', prio: 2, system: 'electrical' }, { code: 'EL_GEN_FUEL', prio: 2, system: 'electrical', delay: 10 },
  ],
  faults: [
    { type: 'grid_loss', system: 'electrical', kinds: ['gridfeed'], alarm: 'EL_GRID' }, { type: 'cable_fault', system: 'electrical', kinds: ['cable'], alarm: 'EL_TRIP' }, { type: 'trafo_fault', system: 'electrical', kinds: ['maintrafo', 'lvtrafo'], alarm: 'EL_TRIP' },
    { type: 'gen_start_fail', system: 'electrical', kinds: ['generator'], alarm: 'EL_GEN_FAIL' }, { type: 'coupler_stuck', system: 'electrical', kinds: ['coupler'] }, { type: 'board_trip', system: 'electrical', kinds: ['board'], alarm: 'EL_BOARD_DEAD' },
    { type: 'ups_fail', system: 'electrical', kinds: ['ups'], alarm: 'EL_UPS_FAULT' }, { type: 'battery_weak', system: 'electrical', kinds: ['ups'] },
  ],
};
/** Load of the building that has no model of its own, in kW: light, air, water and small machines. */
export const BASE_KW: Record<string, (c: { hour: number; temp: number; people: number; dark: number }) => number> = {
  'LV-T-E': (c) => 330 + c.dark * 60, 'LV-T-N': (c) => 520 + c.people * 0.11 + c.dark * 120, 'LV-PA-E': () => 70, 'LV-PB-E': () => 70, 'LV-PA-N': (c) => 120 + c.dark * 80, 'LV-PB-N': (c) => 120 + c.dark * 80,
  'LV-BH': () => 50, 'LV-AF': () => 45, 'LV-TW': () => 85, 'LV-FU': () => 110, 'LV-CG': (c) => 210 + (c.hour > 6 && c.hour < 22 ? 90 : 0), 'LV-EC-E': () => 380, 'LV-EC-N': (c) => 260 + Math.min(1, Math.max(0, (c.temp - 16) / 18)) * 2100 + c.people * 0.09,
};
