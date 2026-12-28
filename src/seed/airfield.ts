import { APPROACH_LIGHTS, RUNWAY, TAXI_EDGES, TAXI_NODE, ENTRIES, type XZ } from './site';

/** Series circuits. Two interleaved circuits carry each important group. */
export interface Circuit { id: string; group: string; end?: '09' | '27'; changeover: 1 | 15; crit: boolean; lamps: number }
export const CIRCUITS: Circuit[] = [
  { id: 'RE-1', group: 'edge', changeover: 15, crit: true, lamps: 0 }, { id: 'RE-2', group: 'edge', changeover: 15, crit: true, lamps: 0 },
  { id: 'TH-1', group: 'threshold', changeover: 1, crit: true, lamps: 0 }, { id: 'TH-2', group: 'threshold', changeover: 1, crit: true, lamps: 0 },
  { id: 'CL-1', group: 'centre', changeover: 1, crit: true, lamps: 0 }, { id: 'CL-2', group: 'centre', changeover: 1, crit: true, lamps: 0 },
  { id: 'TZ-1', group: 'touchdown', end: '09', changeover: 1, crit: true, lamps: 0 }, { id: 'TZ-2', group: 'touchdown', end: '09', changeover: 1, crit: true, lamps: 0 },
  { id: 'AI-1', group: 'appinner', end: '09', changeover: 1, crit: true, lamps: 0 }, { id: 'AI-2', group: 'appinner', end: '09', changeover: 1, crit: true, lamps: 0 },
  { id: 'AO-1', group: 'appouter', end: '09', changeover: 15, crit: true, lamps: 0 },
  { id: 'AW-1', group: 'app27', end: '27', changeover: 15, crit: false, lamps: 0 }, { id: 'AW-2', group: 'app27', end: '27', changeover: 15, crit: false, lamps: 0 },
  { id: 'TC-1', group: 'taxicentre', changeover: 15, crit: false, lamps: 0 }, { id: 'TC-2', group: 'taxicentre', changeover: 15, crit: false, lamps: 0 },
  { id: 'TE-1', group: 'taxiedge', changeover: 15, crit: false, lamps: 0 }, { id: 'SB-1', group: 'stopbar', changeover: 1, crit: true, lamps: 0 },
  { id: 'PP-1', group: 'papi', end: '09', changeover: 15, crit: false, lamps: 0 }, { id: 'PP-2', group: 'papi', end: '27', changeover: 15, crit: false, lamps: 0 },
];
export type LampColor = 'w' | 'y' | 'r' | 'g' | 'b' | 'p'; // p = PAPI, red or white by angle
export interface Lamp { x: number; z: number; y: number; c: LampColor; circuit: number; dir: number; angle?: number; bar?: string } // dir: 0 = all around, 1 = seen from the west, -1 = seen from the east
const index = new Map(CIRCUITS.map((c, i) => [c.id, i]));

function build(): Lamp[] {
  const out: Lamp[] = [];
  const add = (x: number, z: number, c: LampColor, circuit: string, dir = 0, y = 0.4, extra: Partial<Lamp> = {}) => { const i = index.get(circuit)!; CIRCUITS[i]!.lamps++; out.push({ x, z, y, c, circuit: i, dir, ...extra }); };
  const H = RUNWAY.half, e = RUNWAY.width / 2 + 1.5;
  let n = 0;
  for (let x = -H + 60; x < H; x += 60, n++) for (const z of [-e, e]) {
    add(x, z, x > H - 600 ? 'y' : 'w', `RE-${(n % 2) + 1}`, 1); add(x, z, x < -H + 600 ? 'y' : 'w', `RE-${(n % 2) + 1}`, -1);
  }
  for (let i = 0; i < 16; i++) { const z = -e + (i * 2 * e) / 15, c = `TH-${(i % 2) + 1}`; add(-H, z, 'g', c, 1); add(-H, z, 'r', c, -1); add(H, z, 'g', c, -1); add(H, z, 'r', c, 1); }
  n = 0;
  for (let x = -H + 15; x < H; x += 15, n++) {
    const col = (left: number): LampColor => (left <= 300 ? 'r' : left <= 900 && n % 2 ? 'r' : 'w');
    add(x, 0, col(H - x), `CL-${(n % 2) + 1}`, 1, 0.05); add(x, 0, col(x + H), `CL-${(n % 2) + 1}`, -1, 0.05);
  }
  n = 0;
  for (let x = -H + 30; x <= -H + 900; x += 30, n++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) add(x, s * (9 + k * 1.5), 'w', `TZ-${(n % 2) + 1}`, 1, 0.05);
  // Runway 09: category II approach lights with red side rows in the inner 270 m.
  n = 0;
  for (let d = 30; d <= APPROACH_LIGHTS; d += 30, n++) {
    const c = d <= 300 ? `AI-${(n % 2) + 1}` : 'AO-1';
    for (let k = -2; k <= 2; k++) add(-H - d, k * 1.1, 'w', c, 1, 0.6);
    if (d <= 270) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) add(-H - d, s * (9 + k * 1.5), 'r', c, 1, 0.6);
    if (d === 150) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) add(-H - d, s * (3.6 + k * 1.4), 'w', c, 1, 0.6);
    if (d === 300) for (const s of [-1, 1]) for (let k = 0; k < 8; k++) add(-H - d, s * (3.6 + k * 1.6), 'w', c, 1, 0.6);
  }
  n = 0;
  for (let d = 30; d <= APPROACH_LIGHTS; d += 30, n++) {
    const c = `AW-${(n % 2) + 1}`;
    for (let k = -2; k <= 2; k++) add(H + d, k * 1.1, 'w', c, -1, 0.6);
    if (d === 300) for (const s of [-1, 1]) for (let k = 0; k < 8; k++) add(H + d, s * (3.6 + k * 1.6), 'w', c, -1, 0.6);
  }
  // PAPI on the left side as the pilot sees it: four units with 20 minutes of arc between them.
  for (let k = 0; k < 4; k++) {
    add(-H + 400, -(e + 15 + k * 9), 'p', 'PP-1', 1, 0.8, { angle: 2.5 + k / 3 }); add(H - 400, e + 15 + k * 9, 'p', 'PP-2', -1, 0.8, { angle: 2.5 + k / 3 });
  }
  // Taxiways
  n = 0;
  for (const t of TAXI_EDGES) {
    if (t.name.startsWith('Stand')) continue;
    const a = TAXI_NODE.get(t.a)!, b = TAXI_NODE.get(t.b)!;
    const pts: XZ[] = [[a.x, a.z], ...(t.curve ?? []), [b.x, b.z]];
    for (let i = 1; i < pts.length; i++) {
      const [p, q] = [pts[i - 1]!, pts[i]!], len = Math.hypot(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / len, uz = (q[1] - p[1]) / len;
      for (let d = 15; d < len; d += 30, n++) { if (Math.abs(p[1] + uz * d) < 25) continue; add(p[0] + ux * d, p[1] + uz * d, 'g', `TC-${(n % 2) + 1}`, 0, 0.05); }
      if (!t.name.startsWith('Lane')) for (let d = 30; d < len - 15; d += 60) for (const s of [-1, 1]) {
        const x = p[0] + ux * d - uz * s * 13, z = p[1] + uz * d + ux * s * 13;
        if (Math.abs(z) > 30) add(x, z, 'b', 'TE-1', 0, 0.35);
      }
    }
  }
  for (const h of ENTRIES) for (let k = -4; k <= 4; k++) add(h.x + k * 2.6, RUNWAY.hold, 'r', 'SB-1', 0, 0.05, { bar: h.n });
  return out;
}
export const LAMPS: Lamp[] = build();
