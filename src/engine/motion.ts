import { GSE, RAPID, ROAD_EDGES, ROAD_NODES, RUNWAY, STAND, STAND_ROAD, TAXI_EDGES, TAXI_NODE, type XZ } from '@/seed/site';
import { TYPES } from '@/seed/fleet';

/**
 * Movement = a path and a speed profile. The path is described by a short text and built by the same function in the
 * engine and in the 3D scene. The speed profile is a list of knots: [time, distance, speed, acceleration].
 */
export type Knot = [t: number, s: number, v: number, a: number];
export interface Mover { p: string; s: number; v: number; k: Knot[]; prev?: { p: string; k: Knot[] } }
export interface Path {
  x: Float64Array; y: Float64Array; z: Float64Array; s: Float64Array;
  v: Float64Array; // highest speed on the segment that starts here
  lim: Float64Array; // highest speed at this point, so that all later limits can be met
  b: Float64Array; // braking on the segment
  acc: Float64Array;
  len: number;
  mark: Record<string, number>;
}
export const NM = 1852;
export const FINAL = 12 * NM;
const TAN3 = Math.tan((3 * Math.PI) / 180);
export const other = (rw: Runway): Runway => (rw === '09' ? '27' : '09');
export type Runway = '09' | '27';
/** Direction of movement along x: runway 09 heads east. */
export const dirOf = (rw: Runway) => (rw === '09' ? 1 : -1);

class Builder {
  pts: { x: number; y: number; z: number; v: number; b: number; acc: number }[] = [];
  marks: [string, number][] = [];
  to(x: number, y: number, z: number, v: number, b = 1, acc = 0.6) {
    const l = this.pts[this.pts.length - 1];
    if (l && Math.hypot(l.x - x, l.y - y, l.z - z) < 0.05) { l.v = Math.min(l.v, v); return this; }
    this.pts.push({ x, y, z, v, b, acc }); return this;
  }
  mark(n: string) { this.marks.push([n, this.pts.length - 1]); return this; }
  /** Adds a line with rounded corners. Each point may have a name. */
  line(p: { x: number; z: number; n?: string }[], v: number, vc: number, r: number, b: number, acc: number) {
    for (let i = 0; i < p.length; i++) {
      const c = p[i]!, a = i === 0 ? this.pts[this.pts.length - 1] : p[i - 1], d = p[i + 1];
      if (!a || !d) { this.to(c.x, 0, c.z, v, b, acc); if (c.n) this.mark(c.n); continue; }
      const l1 = Math.hypot(c.x - a.x, c.z - a.z), l2 = Math.hypot(d.x - c.x, d.z - c.z);
      if (l1 < 0.1 || l2 < 0.1) { this.to(c.x, 0, c.z, v, b, acc); if (c.n) this.mark(c.n); continue; }
      const u1 = [(c.x - a.x) / l1, (c.z - a.z) / l1] as const, u2 = [(d.x - c.x) / l2, (d.z - c.z) / l2] as const, cos = u1[0] * u2[0] + u1[1] * u2[1];
      if (cos > 0.999) { this.to(c.x, 0, c.z, v, b, acc); if (c.n) this.mark(c.n); continue; }
      const q = Math.min(r, l1 * 0.48, l2 * 0.48), n = 8, slow = cos > 0.8 ? v : vc;
      this.to(c.x - u1[0] * q, 0, c.z - u1[1] * q, slow, b, acc);
      for (let k = 1; k <= n; k++) {
        const t = k / n, m = 1 - t;
        this.to(m * m * (c.x - u1[0] * q) + 2 * m * t * c.x + t * t * (c.x + u2[0] * q), 0, m * m * (c.z - u1[1] * q) + 2 * m * t * c.z + t * t * (c.z + u2[1] * q), k === n ? v : slow, b, acc);
        if (k === n / 2 && c.n) this.mark(c.n);
      }
    }
    return this;
  }
  done(vEnd = 0): Path {
    const n = this.pts.length, f = () => new Float64Array(n), P: Path = { x: f(), y: f(), z: f(), s: f(), v: f(), lim: f(), b: f(), acc: f(), len: 0, mark: {} };
    this.pts.forEach((q, i) => { P.x[i] = q.x; P.y[i] = q.y; P.z[i] = q.z; P.v[i] = q.v; P.b[i] = q.b; P.acc[i] = q.acc; if (i) P.s[i] = P.s[i - 1]! + Math.hypot(q.x - P.x[i - 1]!, q.y - P.y[i - 1]!, q.z - P.z[i - 1]!); });
    P.len = P.s[n - 1]!;
    P.lim[n - 1] = vEnd;
    for (let i = n - 2; i >= 0; i--) P.lim[i] = Math.min(P.v[i]!, i ? P.v[i - 1]! : Infinity, Math.sqrt(P.lim[i + 1]! ** 2 + 2 * P.b[i]! * (P.s[i + 1]! - P.s[i]!)));
    for (const [k, i] of this.marks) P.mark[k] = P.s[i]!;
    return P;
  }
}

const TAXI_V = 10.3, TURN_V = 5.2, LANE_V = 6.5;
const nodes = (list: string[]) => list.map((n) => { const q = TAXI_NODE.get(n)!; return { x: q.x, z: q.z, n }; });

/** Arrival: final approach, landing, exit and taxi to the stand. The path is the track of the nose. */
function arrival(rw: Runway, exit: string, route: string[], type: string, wet: boolean): Path {
  const T = TYPES[type]!, d = dirOf(rw), thr = -d * RUNWAY.half, B = new Builder(), h = (dist: number) => 15 + dist * TAN3;
  B.to(thr - d * FINAL, h(FINAL), 0, 92, 0.35, 0.3).mark('fix');
  B.to(thr - d * 5.5 * NM, h(5.5 * NM), 0, 92, 0.35, 0.3);
  B.to(thr - d * 4 * NM, h(4 * NM), 0, T.vapp, 0.35, 0.3);
  B.to(thr - d * 400, h(400), 0, T.vapp, 0.8, 0.3);
  B.to(thr, 15, 0, T.vapp, 0.8, 0.3).mark('thr');
  B.to(thr + d * 170, 6.5, 0, T.vapp, 0.8, 0.3); B.to(thr + d * 300, 1.6, 0, T.vapp, 0.8, 0.3);
  B.to(thr + d * 400, 0, 0, T.vapp, wet ? T.brake * 0.68 : T.brake, 0.6).mark('td');
  const x = RAPID.find((q) => q.n === exit)!, s = Math.sign(x.to - x.x);
  B.line([{ x: x.x, z: 0, n: 'exit' }, { x: x.x + s * 40, z: 6 }, { x: x.x + s * 172, z: 100, n: 'clear' }, ...nodes(route)], 17, TURN_V, 40, wet ? 0.7 : 0.9, 0.5);
  return limitTaxi(B, route).done();
}
/** Reduces the speed on taxiways, lanes and stands after the exit. */
function limitTaxi(B: Builder, route: string[]): Builder {
  const first = B.marks.find(([n]) => n === route[0])?.[1] ?? 0, stand = B.marks.find(([n]) => n.startsWith('S'))?.[1] ?? 1e9;
  const lane = B.marks.find(([n]) => /^[WCE]\d/.test(n))?.[1] ?? 1e9;
  B.pts.forEach((p, i) => { if (i >= first) p.v = Math.min(p.v, i > lane + 4 && stand < 1e9 ? 3.4 : i >= lane - 4 ? LANE_V : TAXI_V); });
  return B;
}
const PUSH_V = 1.35;
/** Pushback: the nose moves backwards from the stand and the tail turns into the lane. */
function push(stand: string, rw: Runway, type: string): Path {
  const S = STAND.get(stand)!, T = TYPES[type]!, B = new Builder(), laneX = S.lane === 'B' ? S.nose[0] : { W: -265, C: 0, E: 265 }[S.lane];
  B.to(S.nose[0], 0, S.nose[1], PUSH_V, 0.25, 0.25);
  // Cargo stands push onto taxiway B with the tail away from the runway in use, all others push away from B.
  const c: XZ = S.lane === 'B' ? [laneX, 280] : [laneX, S.nose[1]], away: XZ = S.lane === 'B' ? [laneX + (rw === '09' ? 1 : -1) * 120, 280] : [laneX, S.nose[1] + 120];
  B.line([{ x: c[0], z: c[1], n: 'corner' }, { x: away[0], z: away[1] }], PUSH_V, PUSH_V, 24, 0.25, 0.25);
  const P = B.done(0), end = P.mark.corner! + 5;
  P.mark.end = end; P.mark.tail = end + T.len;
  return P;
}
/** Departure: taxi out, line up, take off and climb. */
function departure(stand: string, route: string[], rw: Runway, type: string): Path {
  const T = TYPES[type]!, d = dirOf(rw), start = at(getPath(`P|${stand}|${rw}|${type}`), getPath(`P|${stand}|${rw}|${type}`).mark.end!), B = new Builder();
  B.to(start.x, 0, start.z, 4, 0.8, 0.4);
  const list = nodes(route), last = list[list.length - 1]!; // the last node lies on the runway
  B.line(list.slice(0, -1), TAXI_V, TURN_V, 34, 0.8, 0.5);
  limitTaxi(B, ['none']);
  const lane = B.marks.find(([n]) => n.startsWith('B'))?.[1] ?? 0; B.pts.forEach((p, i) => { if (i < lane) p.v = Math.min(p.v, LANE_V); });
  B.line([{ x: last.x, z: 0 }, { x: last.x + d * 70, z: 0, n: 'lineup' }], 5, 4, 30, 0.8, 0.5);
  const x0 = last.x + d * 70, L = T.roll;
  B.pts[B.pts.length - 1]!.v = T.vr; B.pts[B.pts.length - 1]!.acc = T.acc;
  B.to(x0 + d * L, 0, 0, 125, 1, 0.9).mark('air');
  const g = [[120, 4], [240, 16], [400, 42], [1200, 150], [4000, 520], [9000, 1100], [16000, 1800]] as const;
  for (const [dx, h] of g) B.to(x0 + d * (L + dx), h, 0, 125, 1, 0.7);
  B.mark('end');
  return B.done(125);
}
/** Go-around: climb along the runway, turn left or right over open land and go back to the start of the final. */
function goaround(rw: Runway, s0: number): Path {
  const d = dirOf(rw), thr = -d * RUNWAY.half, B = new Builder(), v = 100, A = getPath(`A|${rw}|${rw === '09' ? 'X1' : 'X3'}|${rw === '09' ? 'A412' : 'A-412'}|N180|0`), p = at(A, s0);
  B.to(p.x, p.y, 0, 72, 1, 0.7);
  const dist = (x: number) => Math.min(900, p.y + Math.max(0, (x - p.x) * d) * 0.075);
  for (const x of [600, 1500, 3000, 6000, 9000]) B.to(p.x + d * x, dist(p.x + d * x), 0, v, 1, 0.7);
  const e = p.x + d * 9000, R = 2400;
  for (let k = 1; k <= 12; k++) { const a = (Math.PI * k) / 12; B.to(e + d * R * Math.sin(a), 900, -R + R * Math.cos(a), v, 1, 0.7); }
  const f = thr - d * (FINAL + 3000);
  for (let k = 0; k <= 12; k++) { const a = (Math.PI * k) / 12; B.to(f - d * R * Math.sin(a), 900 + (k / 12) * 280, -R - R * Math.cos(a), v, 1, 0.7); }
  B.to(thr - d * FINAL, 15 + FINAL * TAN3, 0, 92, 1, 0.7).mark('end');
  return B.done(92);
}

// Roads for vehicles
const roadNext = new Map<string, [string, number][]>();
for (const [a, b] of ROAD_EDGES) {
  const p = ROAD_NODES[a]!, q = ROAD_NODES[b]!, front = (n: string) => n.startsWith('F') && n !== 'FF';
  const l = Math.hypot(p[0] - q[0], p[1] - q[1]) * (front(a) && front(b) ? 30 : 1); // the front road crosses the taxi lanes: vehicles avoid it
  for (const [m, n] of [[a, b], [b, a]] as const) roadNext.set(m, [...(roadNext.get(m) ?? []), [n, l]]);
}
export function shortest(next: (n: string) => [string, number][], from: string, to: string): string[] | null {
  const dist = new Map([[from, 0]]), prev = new Map<string, string>(), open = new Set([from]);
  while (open.size) {
    let u = '', du = Infinity;
    for (const n of open) { const q = dist.get(n)!; if (q < du) { du = q; u = n; } }
    open.delete(u);
    if (u === to) { const out = [u]; while (prev.has(out[0]!)) out.unshift(prev.get(out[0]!)!); return out; }
    for (const [n, l] of next(u)) { const nd = du + l; if (nd < (dist.get(n) ?? Infinity)) { dist.set(n, nd); prev.set(n, u); open.add(n); } }
  }
  return null;
}
/** Extra places on the road network that other systems add: fire station, fuel farm, bus stops. */
export const PLACES: Record<string, { node: string; x: number; z: number }> = {};
for (let i = 0; i < 60; i++) PLACES[`G${i}`] = { node: 'GSE', x: GSE.x0 + 6 + (i % 20) * 6.6, z: GSE.z0 + 6 + Math.floor(i / 20) * 14 };
for (const [n, x] of [['BSA', -169], ['BSB', 169]] as const) for (let i = 0; i < 6; i++) PLACES[`${n}${i}`] = { node: `K${x}`, x: x + (x < 0 ? -1 : 1) * 1.5, z: 552 + i * 7 - 6 };
/** Service positions around a parked aircraft: metres behind the nose and to the left (-) or right (+) of the centreline, for a narrow-body. */
export const SPOTS: Record<string, [number, number]> = {
  tug: [-7, 0], gpu: [3, 6], stairs: [7, -6], bus: [4, -13], bus2: [15, -15], loader: [13, 7], loader2: [27, 7], dolly: [14, 13], dolly2: [29, 13], catering: [9, 7.5], catering2: [32, -7], cleaning: [34, -11], water: [33, 6], toilet: [36, -5], fuel: [19, 15], rescue: [20, 26],
};
function place(id: string): { node: string; x: number; z: number; via?: XZ[] } {
  const p = PLACES[id];
  if (p) return p;
  const [st, spot] = id.split(':') as [string, string], S = STAND.get(st)!, k = S.size === 'E' ? 1.62 : 1, [lon, lat] = SPOTS[spot]!, [hx, hz] = S.heading, W = S.size === 'E' ? 33 : 18.5;
  const f = (a: number, b: number): XZ => [S.nose[0] - hx * a - hz * b, S.nose[1] - hz * a + hx * b];
  const [x, z] = f(lon * k, lat * k), side = lat === 0 ? 1 : Math.sign(lat);
  return { node: STAND_ROAD[st]!, x, z, via: lon < 0 ? [] : [f(-3, side * W), f(Math.max(4, lon * k - 5), side * W)] };
}
function vehicle(from: string, to: string): Path {
  const a = place(from), b = place(to), B = new Builder(), route = shortest((n) => roadNext.get(n) ?? [], a.node, b.node)!;
  const pts: XZ[] = [[a.x, a.z], ...[...(a.via ?? [])].reverse()], road: XZ[] = route.map((n) => ROAD_NODES[n]!);
  // Keep right: move the road part 2 m to the side.
  for (let i = 0; i < road.length; i++) {
    const p = road[Math.max(0, i - 1)]!, q = road[Math.min(road.length - 1, i + 1)]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    pts.push([road[i]![0] - ((q[1] - p[1]) / l) * 2, road[i]![1] + ((q[0] - p[0]) / l) * 2]);
  }
  pts.push(...(b.via ?? []), [b.x, b.z]);
  B.to(pts[0]![0], 0, pts[0]![1], 3, 1, 1);
  B.line(pts.slice(1).map(([x, z]) => ({ x, z })), 7, 3, 7, 1.2, 1);
  return B.done();
}

// Rescue vehicles drive from the fire station over the runway and the taxiways. All ways meet at a hub north of the runway.
const HUB: XZ = [0, -72];
export const HALL_X = { A: -150, B: 150 } as const;
/** Way from the hub to a place, and the last stop for vehicle number i. */
function rescueWay(to: string, i: number): XZ[] {
  const side = i % 2 ? 1 : -1, back = Math.floor(i / 2);
  if (to === 'ST') return [[0, -176], [-27 + i * 18, -188], [-27 + i * 18, -203]];
  if (to === 'STBY') return [[(i - 1.5) * 260, -72]];
  if (to.startsWith('R:')) { const x = Number(to.slice(2)), d = Math.sign(x) || 1; return [[d * 30, -20], [x - d * (34 + back * 16), side * 13]]; }
  if (to === 'FUEL') return [[0, 180], [0, 280], [-920, 280], [-920 + side * 9, 440 - back * 16]];
  if (to === 'HALL') return [[0, 180], [0, 280], [0, 560], [side * (12 + back * 14), 582]];
  if (to === 'PA' || to === 'PB') { const x = HALL_X[to[1] as 'A']; return [[0, 180], [0, 280], [x, 282], [x + side * 8, 316 - back * 15]]; }
  const S = STAND.get(to)!, k = S.size === 'E' ? 78 : 48, [hx, hz] = S.heading;
  if (S.lane === 'B') return [[0, 180], [0, 280], [S.nose[0] - 50, 280], [S.nose[0] - 30 + i * 14, 300]];
  const lx = { W: -265, C: 0, E: 265 }[S.lane], tail: XZ = [S.nose[0] - hx * (k + 6 + back * 9), S.nose[1] + side * 9 + hz];
  return [[0, 180], [0, 280], [lx, 280], [lx, S.nose[1] + side * 9], tail];
}
function rescuePath(i: number, from: string, to: string, fast: boolean): Path {
  const south = (p: string) => !['ST', 'STBY'].includes(p) && !p.startsWith('R:'), a = rescueWay(from, i).reverse(), b = rescueWay(to, i), B = new Builder(), v = fast ? 31 : 27;
  const pts: { x: number; z: number; n?: string }[] = a.map(([x, z]) => ({ x, z }));
  // The crew stops here and looks before it crosses the runway.
  if (south(from) && !south(to)) pts.push({ x: 0, z: 97, n: 'hold' }, { x: 0, z: -70, n: 'over' });
  else if (south(to) && !south(from)) pts.push({ x: HUB[0], z: HUB[1], n: 'hold' }, { x: 0, z: 70, n: 'over' });
  else if (!south(from)) pts.push({ x: HUB[0], z: HUB[1], n: to.startsWith('R:') ? 'hold' : 'over' });
  pts.push(...b.map(([x, z]) => ({ x, z })));
  B.to(pts[0]!.x, 0, pts[0]!.z, 8, 2.2, 1.7); B.line(pts.slice(1), v, 9, 24, 2.2, 1.7);
  return B.done();
}

const cache = new Map<string, Path>();
/** Systems of later phases can add their own path kinds. */
export const PATH_KINDS: Record<string, (a: string[]) => Path> = {
  A: ([rw, x, route, type, wet]) => arrival(rw as Runway, x!, route!.split(','), type!, wet === '1'),
  P: ([stand, rw, type]) => push(stand!, rw as Runway, type!),
  D: ([stand, route, rw, type]) => departure(stand!, route!.split(','), rw as Runway, type!),
  G: ([rw, s]) => goaround(rw as Runway, Number(s)),
  V: ([a, b]) => vehicle(a!, b!),
  F: ([i, a, b, fast]) => rescuePath(Number(i), a!, b!, fast === '1'),
};
export function getPath(spec: string): Path {
  let p = cache.get(spec);
  if (!p) {
    const [k, ...a] = spec.split('|');
    p = PATH_KINDS[k!]!(a);
    if (cache.size > 4000) cache.clear();
    cache.set(spec, p);
  }
  return p;
}
const seg = (P: Path, s: number) => { let lo = 0, hi = P.s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.s[m]! <= s) lo = m; else hi = m; } return lo; };
export function at(P: Path, s: number) {
  const q = Math.min(P.len, Math.max(0, s)), i = seg(P, q), l = P.s[i + 1]! - P.s[i]! || 1, f = (q - P.s[i]!) / l;
  return { x: P.x[i]! + (P.x[i + 1]! - P.x[i]!) * f, y: P.y[i]! + (P.y[i + 1]! - P.y[i]!) * f, z: P.z[i]! + (P.z[i + 1]! - P.z[i]!) * f };
}
/** Speed after one second so that v² = V² + 2·b·(distance left) still holds. */
const brakeTo = (v: number, V: number, b: number, d: number) => { const q = b * b - 4 * (b * v - 2 * b * d - V * V); return q <= 0 ? 0 : Math.max(0, (-b + Math.sqrt(q)) / 2); };

export function startMover(t: number, p: string, s = 0, v = 0, prev?: Mover): Mover {
  return { p, s, v, k: [[t, s, v, 0]], ...(prev ? { prev: { p: prev.p, k: prev.k.slice(-30) } } : {}) };
}
/** Moves one second along the path. `stop` is the distance where the object must stand still. `t` is the time before the step. */
export function stepMover(m: Mover, t: number, stop: number, slow = 1): void {
  const P = getPath(m.p), i = seg(P, m.s);
  let v = Math.min(m.v + P.acc[i]!, Math.max(P.v[i]! * slow, m.v - P.b[i]! * 1.6));
  for (let j = i + 1; j < P.s.length && P.s[j - 1]! - m.s < 4 + 1.5 * m.v; j++) if (P.lim[j]! < 200) v = Math.min(v, Math.max(brakeTo(m.v, P.lim[j]!, P.b[j - 1]!, P.s[j]! - m.s), P.lim[j]!));
  if (stop < P.len + 1) {
    const d = stop - m.s, b = P.b[seg(P, Math.max(0, stop))]!;
    v = Math.min(v, d <= 0 ? Math.max(0, m.v - b * 2) : brakeTo(m.v, 0, b, d));
    if (d < 0.7 && m.v < 0.8) v = 0;
  }
  v = Math.max(0, v);
  if (v < 0.02) v = 0;
  const a = v - m.v, last = m.k[m.k.length - 1]!;
  if (Math.abs(a - last[3]) > 1e-4 || (m.k.length === 1 && a !== 0)) { if (last[0] === t) last[3] = a; else { m.k.push([t, m.s, m.v, a]); if (m.k.length > 90) m.k.splice(0, 30); } }
  m.s = Math.min(P.len, m.s + (m.v + v) / 2);
  if (v === 0 && m.v > 0 && Math.abs(stop - m.s) < 0.7) m.s = stop;
  m.v = v;
}
export function atRest(m: Mover, stop: number) { return m.v < 0.05 && stop - m.s < 2; }

export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; v: number; a: number; s: number }
/** Mean place on the path around `s`. The corners of a path are short straight pieces. The mean makes one round curve of them. */
function softAt(P: Path, s: number, w: number) {
  const q = Math.min(P.len, Math.max(0, s)), r = Math.min(w, q, P.len - q); if (r < 0.01) return at(P, s);
  const o = { x: 0, y: 0, z: 0 }; for (let i = -3; i <= 3; i++) { const p = at(P, q + (r * i) / 4), k = (4 - Math.abs(i)) / 16; o.x += p.x * k; o.y += p.y * k; o.z += p.z * k; }
  return o;
}
/** `round` is for pictures only: it makes the corners rounder. Position at any time inside the profile. `base` is the distance between the front and the rear reference point. */
export function poseAt(m: Pick<Mover, 'p' | 'k' | 'prev'>, t: number, base: number, back = false, round = 0): Pose {
  let p = m.p, k = m.k;
  if (m.prev && k.length && t < k[0]![0]) { p = m.prev.p; k = m.prev.k; back = p.startsWith('P|'); }
  let i = k.length - 1;
  while (i > 0 && k[i]![0] > t) i--;
  const [t0, s0, v0, a] = k[i]!, dt = Math.max(0, Math.min(t - t0, i + 1 < k.length ? k[i + 1]![0] - t0 : Infinity)), P = getPath(p);
  const s = s0 + v0 * dt + (a * dt * dt) / 2, w = round ? round + Math.min(25, at(P, s).y) : 0, f = w ? softAt(P, s, w) : at(P, s), r = w ? softAt(P, back ? s + base : s - base, w) : at(P, back ? s + base : s - base);
  let dx = f.x - r.x, dy = f.y - r.y, dz = f.z - r.z;
  if (!back && s < base) { const q = at(P, s + 2); dx = q.x - f.x; dz = q.z - f.z; dy = 0; if (P.s.length > 1 && s > 0.5) { const o = at(P, 0), w = s / base; const ex = at(P, 1); dx = dx * w + (ex.x - o.x) * 2 * (1 - w); dz = dz * w + (ex.z - o.z) * 2 * (1 - w); } }
  const h = Math.hypot(dx, dz) || 1;
  return { ...f, yaw: Math.atan2(-dz, dx), pitch: Math.atan2(dy, h), v: v0 + a * dt, a, s };
}

// Taxi routes
const taxiNext = new Map<string, [string, number, string][]>();
for (const e of TAXI_EDGES) {
  const a = TAXI_NODE.get(e.a)!, b = TAXI_NODE.get(e.b)!, l = Math.hypot(a.x - b.x, a.z - b.z);
  taxiNext.set(e.a, [...(taxiNext.get(e.a) ?? []), [e.b, l, e.id]]); taxiNext.set(e.b, [...(taxiNext.get(e.b) ?? []), [e.a, l, e.id]]);
}
export const edgeBetween = (a: string, b: string) => taxiNext.get(a)!.find(([n]) => n === b)![2];
export const EDGE_NAME = new Map(TAXI_EDGES.map((e) => [e.id, e.name]));
/** Taxiways carry traffic in one direction for each runway in use. Going the other way costs six times more. */
export function taxiRoute(from: string, to: string, rw: Runway, arr: boolean, closed: Set<string>, via?: string): string[] | null {
  if (via) { const p = taxiRoute(from, via, rw, arr, closed), q = taxiRoute(via, to, rw, arr, closed); return p && q && new Set([...p, ...q]).size === p.length + q.length - 1 ? [...p, ...q.slice(1)] : null; }
  const d = -dirOf(rw);
  return shortest((n) => {
    const a = TAXI_NODE.get(n)!;
    return (taxiNext.get(n) ?? []).filter(([m, , e]) => !closed.has(e) && (m === to || !/^[RS]/.test(m)) && !(arr && m.startsWith('H'))).map(([m, l, e]): [string, number] => {
      const b = TAXI_NODE.get(m)!, name = EDGE_NAME.get(e)!;
      let k = 1;
      if (name === 'A' || name === 'B') k = Math.sign(b.x - a.x) === d ? 1 : 6;
      else if (name.startsWith('L')) { const depSide = rw === '09' ? a.x < -400 : a.x > 400, up = b.z < a.z; k = up === depSide ? 1 : 6; }
      return [m, l * k];
    });
  }, from, to);
}
