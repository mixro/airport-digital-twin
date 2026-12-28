// Geometry of the airport in metres. x = east, z = south, y = up. The origin is the middle of the runway.
// Everything that draws or moves uses this file, so the drawings, the 3D scene and the engine always agree.

export type XZ = [number, number];
export const RUNWAY = { length: 3600, width: 45, half: 1800, shoulder: 7.5, strip: 140, stripEnd: 60, resa: 240, hold: 95 };
export const APPROACH_LIGHTS = 900;
export const GLIDE = (3 * Math.PI) / 180;
export const TAXI_W = 23;
export const LEVELS = { B1: -6, L0: 0, L1: 6, L2: 12, RF: 18 } as const;
export type Level = keyof typeof LEVELS;

export type StandSize = 'C' | 'E';
export interface Stand {
  id: string; size: StandSize; contact: boolean; cargo?: boolean;
  nose: XZ; // nose position
  heading: XZ; // direction of the parked nose
  lane: 'W' | 'C' | 'E' | 'B';
  gate?: string;
  pier?: 'A' | 'B';
}
const W = 72.5, N = 40.5;
export const STANDS: Stand[] = [];
for (let i = 0; i < 3; i++) STANDS.push({ id: `A${i + 1}`, size: 'E', contact: true, nose: [-126, 335 + W * (i + 0.5)], heading: [-1, 0], lane: 'C', gate: `A${i + 1}`, pier: 'A' });
for (let i = 0; i < 4; i++) STANDS.push({ id: `A${i + 4}`, size: 'C', contact: true, nose: [-174, 335 + N * (i + 0.5)], heading: [1, 0], lane: 'W', gate: `A${i + 4}`, pier: 'A' });
for (let i = 0; i < 3; i++) STANDS.push({ id: `B${i + 1}`, size: 'E', contact: true, nose: [126, 335 + W * (i + 0.5)], heading: [1, 0], lane: 'C', gate: `B${i + 1}`, pier: 'B' });
for (let i = 0; i < 4; i++) STANDS.push({ id: `B${i + 4}`, size: 'C', contact: true, nose: [174, 335 + N * (i + 0.5)], heading: [-1, 0], lane: 'E', gate: `B${i + 4}`, pier: 'B' });
for (let i = 0; i < 5; i++) STANDS.push({ id: `R${i + 1}`, size: 'C', contact: false, nose: [-362, 335 + N * (i + 0.5)], heading: [-1, 0], lane: 'W', gate: `A${20 + i}`, pier: 'A' });
for (let i = 0; i < 2; i++) STANDS.push({ id: `R${i + 6}`, size: 'E', contact: false, nose: [392, 335 + W * (i + 0.5)], heading: [1, 0], lane: 'E', gate: `B${20 + i}`, pier: 'B' });
for (let i = 0; i < 3; i++) STANDS.push({ id: `R${i + 8}`, size: 'C', contact: false, nose: [392, 480 + N * (i + 0.5)], heading: [1, 0], lane: 'E', gate: `B${22 + i}`, pier: 'B' });
for (let i = 0; i < 3; i++) STANDS.push({ id: `C${i + 1}`, size: 'E', contact: false, cargo: true, nose: [640 + W * (i + 0.5), 416], heading: [0, 1], lane: 'B' });
export const STAND = new Map(STANDS.map((s) => [s.id, s]));

export interface Building { id: string; kind: string; tag: string; x0: number; z0: number; x1: number; z1: number; h: number; style: 'glass' | 'metal' | 'brick' | 'concrete' }
export const BUILDINGS: Building[] = [
  { id: 'BLD-T', kind: 'terminal', tag: 'processor', x0: -165, z0: 600, x1: 165, z1: 682, h: 19, style: 'glass' },
  { id: 'BLD-PA', kind: 'pier', tag: 'A', x0: -165, z0: 335, x1: -135, z1: 600, h: 12.5, style: 'glass' },
  { id: 'BLD-PB', kind: 'pier', tag: 'B', x0: 135, z0: 335, x1: 165, z1: 600, h: 12.5, style: 'glass' },
  { id: 'BLD-EC', kind: 'energycentre', tag: '', x0: 235, z0: 640, x1: 345, z1: 700, h: 12, style: 'metal' },
  { id: 'BLD-CG', kind: 'cargoterminal', tag: '', x0: 620, z0: 432, x1: 880, z1: 500, h: 15, style: 'metal' },
  { id: 'BLD-HG', kind: 'hangar', tag: '', x0: 950, z0: 360, x1: 1090, z1: 470, h: 27, style: 'metal' },
  { id: 'BLD-FS', kind: 'firestation', tag: 'main', x0: -45, z0: -250, x1: 45, z1: -215, h: 9, style: 'brick' },
  { id: 'BLD-WW', kind: 'waterplant', tag: '', x0: -760, z0: 560, x1: -640, z1: 640, h: 7, style: 'concrete' },
  { id: 'BLD-AF', kind: 'aflsub', tag: '', x0: -500, z0: 630, x1: -455, z1: 660, h: 6, style: 'concrete' },
];
export const TOWER = { x: -420, z: 652, eye: 45, base: 6, cab: 10 };
export const TANKS: { id: string; x: number; z: number; r: number; h: number }[] = [
  { id: 'TK-1', x: -985, z: 480, r: 9, h: 12 }, { id: 'TK-2', x: -930, z: 480, r: 9, h: 12 }, { id: 'TK-3', x: -875, z: 480, r: 9, h: 12 },
];
export const POND = { x0: -1400, z0: 420, x1: -1180, z1: 540 };
export const SOLAR = { x0: 1250, z0: 420, x1: 1700, z1: 640 };
export const CARPARK = { x0: -165, z0: 760, x1: 165, z1: 900 };
export const GSE = { x0: -350, z0: 548, x1: -215, z1: 588 };
export const APRONS: [number, number, number, number][] = [[-405, 322, 435, 612], [615, 322, 880, 432], [945, 292, 1095, 360], [-60, -215, 60, -190]];

/** Taxi graph. Every edge is one segment that only one aircraft may hold. */
export interface TaxiNode { id: string; x: number; z: number; hold?: string }
export interface TaxiEdge { id: string; a: string; b: string; name: string; curve?: XZ[] }
export const TAXI_NODES: TaxiNode[] = [];
export const TAXI_EDGES: TaxiEdge[] = [];
const node = (id: string, x: number, z: number, hold?: string) => { TAXI_NODES.push({ id, x, z, ...(hold ? { hold } : {}) }); return id; };
const edge = (a: string, b: string, name: string, curve?: XZ[]) => { TAXI_EDGES.push({ id: `${a}~${b}`, a, b, name, ...(curve ? { curve } : {}) }); };
const chain = (ids: string[], name: string) => { for (let i = 1; i < ids.length; i++) edge(ids[i - 1]!, ids[i]!, name); };

export const A_X = [-1800, -1690, -1450, -1200, -960, -912, -700, -460, -412, -200, 0, 200, 412, 460, 700, 912, 960, 1150, 1420, 1690, 1800];
export const B_X = [-960, -700, -460, -265, 0, 265, 460, 676.25, 748.75, 821.25, 960, 1150];
chain(A_X.map((x) => node(`A${x}`, x, 180)), 'A');
chain(B_X.map((x) => node(`B${x}`, x, 280)), 'B');
for (const x of [-960, -460, 0, 460, 960, 1150]) edge(`A${x}`, `B${x}`, `L${[-960, -460, 0, 460, 960, 1150].indexOf(x) + 1}`);
/** Runway entries and right-angle exits. */
export const ENTRIES = [{ x: -1800, n: 'E1' }, { x: -1690, n: 'E2' }, { x: 1690, n: 'E3' }, { x: 1800, n: 'E4' }];
for (const e of ENTRIES) { node(`R${e.x}`, e.x, 0); node(`H${e.x}`, e.x, RUNWAY.hold, e.n); edge(`R${e.x}`, `H${e.x}`, e.n); edge(`H${e.x}`, `A${e.x}`, e.n); }
/** Rapid exits: `at` is the distance from the landing threshold. */
export const RAPID = [{ n: 'X1', x: 100, to: 412, dir: '09' }, { n: 'X2', x: 600, to: 912, dir: '09' }, { n: 'X3', x: -100, to: -412, dir: '27' }, { n: 'X4', x: -600, to: -912, dir: '27' }];
for (const r of RAPID) {
  const s = Math.sign(r.to - r.x);
  node(`R${r.x}`, r.x, 0); node(`H${r.x}`, r.x + s * 172, 100, r.n);
  edge(`R${r.x}`, `H${r.x}`, r.n, [[r.x + s * 40, 6]]); edge(`H${r.x}`, `A${r.to}`, r.n);
}
/** Stand lanes: nodes level with each stand, so pushbacks and arrivals reserve the right part. */
const LANE_X = { W: -265, C: 0, E: 265 } as const;
for (const l of ['W', 'C', 'E'] as const) {
  const zs = [...new Set(STANDS.filter((s) => s.lane === l).map((s) => s.nose[1]))].sort((a, b) => a - b);
  chain([`B${LANE_X[l]}`, ...zs.map((z) => node(`${l}${z}`, LANE_X[l], z))], `Lane ${l}`);
}
for (const s of STANDS) {
  node(`S${s.id}`, s.nose[0], s.nose[1]);
  const lane = s.lane === 'B' ? `B${s.nose[0]}` : `${s.lane}${s.nose[1]}`;
  edge(lane, `S${s.id}`, `Stand ${s.id}`);
}
export const TAXI_NODE = new Map(TAXI_NODES.map((n) => [n.id, n]));
export const TAXI_EDGE = new Map(TAXI_EDGES.map((e) => [e.id, e]));

/** Service roads for vehicles. */
export const ROAD_NODES: Record<string, XZ> = {};
export const ROAD_EDGES: [string, string][] = [];
const road = (pts: [string, number, number][]) => { pts.forEach(([id, x, z], i) => { ROAD_NODES[id] ??= [x, z]; if (i) ROAD_EDGES.push([pts[i - 1]![0], id]); }); };
export const ROAD_X = [-371, -169, -131, 131, 169, 401];
const zsFor = (x: number) => [...new Set(STANDS.filter((s) => !s.cargo && Math.abs(s.nose[0] - x) < 12).map((s) => s.nose[1]))].sort((a, b) => a - b);
for (const x of ROAD_X) road([[`F${x}`, x, 328], ...zsFor(x).map((z): [string, number, number] => [`P${x}/${z}`, x, z]), [`K${x}`, x, 594]]);
road(ROAD_X.map((x): [string, number, number] => [`F${x}`, x, 328]));
road([['K-371', -371, 594], ['GSE', -282, 594], ['K-169', -169, 594], ['K-131', -131, 594], ['BAG', 0, 594], ['K131', 131, 594], ['K169', 169, 594], ['K401', 401, 594]]);
road([['K401', 401, 594], ['CR1', 560, 594], ['CR2', 560, 424], ['C676', 676.25, 424], ['C748', 748.75, 424], ['C821', 821.25, 424], ['HG', 960, 424]]);
road([['K-371', -371, 594], ['WR1', -600, 600], ['FF', -930, 545]]);
export const STAND_ROAD: Record<string, string> = Object.fromEntries(STANDS.map((s) => [s.id, s.cargo ? `C${Math.floor(s.nose[0])}` : `P${ROAD_X.find((x) => Math.abs(x - s.nose[0]) < 12)}/${s.nose[1]}`]));

/** Rooms of the terminal: used for search, labels, walking and passenger zones. */
export interface Room { id: string; tag: string; level: Level; x0: number; z0: number; x1: number; z1: number; tone: 'hall' | 'air' | 'staff' | 'plant' | 'bag' }
export const ROOMS: Room[] = [
  { id: 'RM-CHK', tag: 'checkin', level: 'L1', x0: -165, z0: 650, x1: 165, z1: 682, tone: 'hall' },
  { id: 'RM-SEC', tag: 'security', level: 'L1', x0: -60, z0: 632, x1: 60, z1: 650, tone: 'staff' },
  { id: 'RM-PPD', tag: 'passportdep', level: 'L1', x0: -60, z0: 619, x1: 60, z1: 632, tone: 'staff' },
  { id: 'RM-AIR', tag: 'airside', level: 'L1', x0: -165, z0: 600, x1: 165, z1: 619, tone: 'air' },
  { id: 'RM-RTW', tag: 'shopswest', level: 'L1', x0: -165, z0: 619, x1: -60, z1: 650, tone: 'air' },
  { id: 'RM-RTE', tag: 'shopseast', level: 'L1', x0: 60, z0: 619, x1: 165, z1: 650, tone: 'air' },
  { id: 'RM-GA', tag: 'gatesA', level: 'L1', x0: -165, z0: 335, x1: -135, z1: 600, tone: 'air' },
  { id: 'RM-GB', tag: 'gatesB', level: 'L1', x0: 135, z0: 335, x1: 165, z1: 600, tone: 'air' },
  { id: 'RM-IMM', tag: 'immigration', level: 'L0', x0: -165, z0: 600, x1: 165, z1: 622, tone: 'staff' },
  { id: 'RM-RCL', tag: 'reclaim', level: 'L0', x0: -165, z0: 622, x1: 165, z1: 660, tone: 'air' },
  { id: 'RM-CUS', tag: 'customs', level: 'L0', x0: -60, z0: 660, x1: 60, z1: 667, tone: 'staff' },
  { id: 'RM-ARR', tag: 'arrivals', level: 'L0', x0: -165, z0: 667, x1: 165, z1: 682, tone: 'hall' },
  { id: 'RM-BGA', tag: 'busA', level: 'L0', x0: -165, z0: 540, x1: -135, z1: 586, tone: 'air' },
  { id: 'RM-BGB', tag: 'busB', level: 'L0', x0: 135, z0: 540, x1: 165, z1: 586, tone: 'air' },
  { id: 'RM-AOC', tag: 'aocc', level: 'L2', x0: -50, z0: 640, x1: 0, z1: 670, tone: 'staff' },
  { id: 'RM-SCR', tag: 'securityroom', level: 'L2', x0: 4, z0: 640, x1: 40, z1: 670, tone: 'staff' },
  { id: 'RM-LNG', tag: 'lounge', level: 'L2', x0: -165, z0: 604, x1: -60, z1: 640, tone: 'air' },
  { id: 'RM-OFF', tag: 'offices', level: 'L2', x0: 60, z0: 604, x1: 165, z1: 678, tone: 'staff' },
  { id: 'RM-BAG', tag: 'bagbasement', level: 'B1', x0: -60, z0: 604, x1: 160, z1: 680, tone: 'bag' },
  { id: 'RM-PLT', tag: 'plant', level: 'B1', x0: -160, z0: 604, x1: -64, z1: 654, tone: 'plant' },
  { id: 'RM-SRV', tag: 'server', level: 'B1', x0: -160, z0: 656, x1: -64, z1: 680, tone: 'plant' },
];
export const CHECKIN_X = [-120, -40, 40, 120];
export const COUNTERS_PER_SIDE = 6;
export const SECURITY_LANES = 10;
export const laneX = (i: number) => -54 + i * 12; // ten lanes, 12 m apart
export const PASSPORT_DEP = 14;
export const passportX = (i: number) => -52 + i * 8;
export const PASSPORT_ARR = 14;
export const CAROUSELS = [-120, -60, 0, 60, 120];
export const LIFTS: { id: string; x: number; z: number }[] = [{ id: 'LF-1', x: -80, z: 648 }, { id: 'LF-2', x: -76, z: 648 }, { id: 'LF-3', x: 80, z: 648 }, { id: 'LF-4', x: 76, z: 648 }, { id: 'LF-5', x: -150, z: 594 }, { id: 'LF-6', x: 150, z: 594 }];
export const ESCALATORS: { id: string; x: number; z: number; from: Level; to: Level }[] = [
  { id: 'ES-1', x: -90, z: 672, from: 'L0', to: 'L1' }, { id: 'ES-2', x: -87, z: 672, from: 'L0', to: 'L1' }, { id: 'ES-3', x: 90, z: 672, from: 'L0', to: 'L1' }, { id: 'ES-4', x: 87, z: 672, from: 'L0', to: 'L1' },
  { id: 'ES-5', x: -145, z: 608, from: 'L1', to: 'L0' }, { id: 'ES-6', x: 145, z: 608, from: 'L1', to: 'L0' },
];
export const WALKS: { id: string; x: number; z0: number; z1: number }[] = [{ id: 'MW-1', x: -147, z0: 400, z1: 580 }, { id: 'MW-2', x: -144.5, z0: 400, z1: 580 }, { id: 'MW-3', x: 147, z0: 400, z1: 580 }, { id: 'MW-4', x: 144.5, z0: 400, z1: 580 }];
/** Gate lounge centre on L1 (contact) or bus gate on L0 (remote). */
export function gatePos(s: Stand): [number, number, number] {
  const px = s.pier === 'A' ? -150 : 150;
  if (!s.contact) return [px, LEVELS.L0, 545 + (Number(s.id.slice(1)) % 5) * 8];
  return [px + (Math.sign(s.nose[0] - px) || 1) * 7, LEVELS.L1, s.nose[1]];
}
