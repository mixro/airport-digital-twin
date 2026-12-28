// Places and walking routes inside the terminal. The engine takes the walking time from here and
// the 3D scene draws people on the same lines.
import { CAROUSELS, CHECKIN_X, COUNTERS_PER_SIDE, laneX, LEVELS, passportX, STAND, gatePos } from '@/seed/site';

export type P3 = [number, number, number];
interface Node { x: number; y: number; z: number; to: string[] }
const N: Record<string, Node> = {};
const node = (id: string, x: number, z: number, l: keyof typeof LEVELS) => { N[id] = { x, y: LEVELS[l], z, to: [] }; };
const link = (...ids: string[]) => { for (let i = 1; i < ids.length; i++) { N[ids[i - 1]!]!.to.push(ids[i]!); N[ids[i]!]!.to.push(ids[i - 1]!); } };

// L1, landside
for (const x of [-120, -40, 40, 120]) { node(`K${x}`, x, 687, 'L1'); node(`D${x}`, x, 681, 'L1'); }
for (const x of [-140, -100, -80, -60, -20, 0, 20, 60, 80, 100, 140]) node(`H${x}`, x, 675.5, 'L1');
for (const x of [-120, -40, 40, 120]) { node(`H${x}`, x, 675.5, 'L1'); link(`K${x}`, `D${x}`, `H${x}`); }
{ const xs = [-140, -120, -100, -80, -60, -40, -20, 0, 20, 40, 60, 80, 100, 120, 140]; for (let i = 1; i < xs.length; i++) link(`H${xs[i - 1]}`, `H${xs[i]}`); }
for (const s of [-1, 1]) {
  const k = s < 0 ? 'W' : 'E';
  node(`SQ${k}`, s * 13, 672, 'L1'); link('H0', `SQ${k}`); link(`H${s * 20}`, `SQ${k}`);
  node(`SX${k}`, s * 30, 633.5, 'L1'); // after security
  node(`BY${k}`, s * 58.5, 632, 'L1'); node(`BZ${k}`, s * 58.5, 617, 'L1'); link(`SX${k}`, `BY${k}`, `BZ${k}`); // domestic way past passport control
  node(`SH${k}`, s * 78, 622, 'L1'); node(`SI${k}`, s * 118, 622, 'L1'); node(`LU${k}`, s * 80, 645, 'L1');
  node(`A${k}1`, s * 50, 616, 'L1'); node(`A${k}2`, s * 78, 616, 'L1'); node(`A${k}3`, s * 118, 616, 'L1'); node(`A${k}4`, s * 150, 616, 'L1');
  link(`BZ${k}`, `A${k}1`, `A${k}2`, `A${k}3`, `A${k}4`); link(`BZ${k}`, `A${k}2`); link(`A${k}2`, `SH${k}`, `SI${k}`, `A${k}3`); link(`SH${k}`, `LU${k}`);
  // Pier
  let last = `A${k}4`;
  for (const z of [596, 565, 530, 495, 460, 425, 390, 355]) { node(`P${k}${z}`, s * 150, z, 'L1'); link(last, `P${k}${z}`); last = `P${k}${z}`; }
  // Down to arrivals
  node(`ET${k}`, s * 145, 614.5, 'L1'); node(`EB${k}`, s * 145, 602, 'L0'); link(`A${k}4`, `ET${k}`); N[`ET${k}`]!.to.push(`EB${k}`);
  node(`BD${k}`, s * 150, 588, 'L0'); node(`BL${k}`, s * 150, 575, 'L0'); link(`BD${k}`, `BL${k}`); link(`BD${k}`, `EB${k}`); // bus gates
  node(`IQ${k}`, s * 82, 604, 'L0'); link(`EB${k}`, `IQ${k}`);
  node(`IB${k}`, s * 90, 612, 'L0'); node(`IX${k}`, s * 90, 619, 'L0'); link(`IQ${k}`, `IB${k}`, `IX${k}`);
  node(`RC${k}1`, s * 90, 626, 'L0'); node(`RC${k}0`, s * 30, 626, 'L0'); node(`RC${k}2`, s * 145, 626, 'L0'); link(`IX${k}`, `RC${k}1`, `RC${k}0`); link(`RC${k}1`, `RC${k}2`);
  node(`IY${k}`, s * 30, 619, 'L0'); link(`IY${k}`, `RC${k}0`);
  for (const x of [30, 90]) { node(`RV${s * x}`, s * x, 656, 'L0'); link(`RC${k}${x === 30 ? 0 : 1}`, `RV${s * x}`); }
  link(`RV${s * 90}`, `RV${s * 30}`);
  node(`CG${k}`, s * 42, 660, 'L0'); node(`CH${k}`, s * 42, 671, 'L0'); link(`RV${s * 30}`, `CG${k}`, `CH${k}`);
  node(`XD${k}`, s * 20, 675, 'L0'); node(`X${k}`, s * 20, 690, 'L0'); link(`CH${k}`, `XD${k}`, `X${k}`);
  // Lift between bus gates and the gate level
  node(`GL${k}`, s * 150, 590, 'L1'); link(`P${k}596`, `GL${k}`); link(`GL${k}`, `BD${k}`);
}
for (const s of [-1, 1]) { const k = s < 0 ? 'W' : 'E'; node(`UB${k}`, s * 90, 678.6, 'L0'); node(`UT${k}`, s * 90, 665.4, 'L1'); link(`CH${k}`, `UB${k}`); N[`UB${k}`]!.to.push(`UT${k}`); link(`UT${k}`, `H${s * 100}`); } // escalators from arrivals up to check-in
link('AW1', 'AE1'); link('RCW0', 'RCE0'); link('XDW', 'XDE');
node('T0', 0, 616, 'L1'); link('AW1', 'T0', 'AE1');
node('LL', -80, 645, 'L2'); link('LUW', 'LL');
export const NODES = N;

const near = (ids: string[], x: number, z: number, n = 2) => ids.slice().sort((a, b) => Math.hypot(N[a]!.x - x, N[a]!.z - z) - Math.hypot(N[b]!.x - x, N[b]!.z - z)).slice(0, n);
const H = Object.keys(N).filter((k) => k[0] === 'H'), PW = Object.keys(N).filter((k) => /^PW\d/.test(k)), PE = Object.keys(N).filter((k) => /^PE\d/.test(k));
const frac = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
/** A place on a snake queue: `per` people in a row. */
const snake = (i: number, per: number, rows: number) => { const n = Math.min(i, per * rows - 1), r = Math.floor(n / per), c = n % per; return [r % 2 ? per - 1 - c : c, r] as const; };

interface Place { p: P3; via: string[] }
/** Turns the name of a place into a position and the route points next to it. */
function place(k: string): Place {
  const L1 = LEVELS.L1, dot = k.indexOf('.'), n = dot < 0 ? 0 : Number(k.slice(dot + 1)), a = dot < 0 ? k.slice(1) : k.slice(1, dot);
  switch (k[0]) {
    case 'K': { const x = CHECKIN_X[Number(a)]!; return { p: [x + (frac(n, 1) - 0.5) * 26, L1, 688 + frac(n, 2) * 2], via: [`K${x}`] }; }
    case 'C': { const cx = CHECKIN_X[Number(a)]!, s = n < COUNTERS_PER_SIDE ? -1 : 1; return { p: [cx + s * 4.3, L1, 656 + (n % COUNTERS_PER_SIDE) * 2.8], via: [`H${cx + s * 20}`] }; }
    case 'c': { const cx = CHECKIN_X[Number(a)]!, s = n % 2 ? 1 : -1, [c, r] = snake(n >> 1, 11, 8); return { p: [cx + s * (6.6 + r * 1.4), L1, 656.5 + c * 1.35], via: [`H${cx + s * 20}`] }; }
    case 'k': { const i = Number(a), x = -88 + i * 16; return { p: [x, L1, 677.6], via: near(H, x, 677) }; }
    case 'Q': { const s = a === 'W' ? -1 : 1, [c, r] = snake(n, 18, 14); return { p: [s * (2.2 + c * 1.12), L1, 652.2 + r * 1.35], via: [`SQ${a}`] }; }
    case 'S': { const i = Number(a), x = laneX(i); return { p: [x + 0.1, L1, 641], via: [x < 0 ? 'SXW' : 'SXE'] }; }
    case 'q': { const [c, r] = snake(n, 92, 3); return { p: [(c % 2 ? -1 : 1) * ((c >> 1) * 1.14 + 0.6), L1, 628.4 + r * 1.3], via: ['SXW', 'SXE'] }; }
    case 'p': { const x = passportX(Number(a)) + 1.3; return { p: [x, L1, 625.4], via: [x < 0 ? 'AW1' : 'AE1'] }; }
    case 'M': { const s = a === 'W' ? -1 : 1, x = s * (64 + frac(n, 3) * 96), z = 620.5 + frac(n, 4) * 11; return { p: [x, L1, z], via: near([`SH${a}`, `SI${a}`], x, z) }; }
    case 'L': return { p: [-157 + frac(n, 5) * 92, LEVELS.L2, 608 + frac(n, 6) * 26], via: ['LL'] };
    case 'G': { const s = STAND.get(a)!, g = gatePos(s), w = s.pier === 'A' ? 'W' : 'E'; if (!s.contact) return { p: [g[0] - 11 + frac(n, 7) * 22, 0, 546 + frac(n, 8) * 36], via: [`BL${w}`] }; const z = g[2] + (frac(n, 8) - 0.5) * 27; return { p: [g[0] + (frac(n, 7) - 0.5) * 9, L1, z], via: near(w === 'W' ? PW : PE, g[0], g[2]) }; }
    case 'D': { const s = STAND.get(a)!, w = s.pier === 'A' ? 'W' : 'E', px = w === 'W' ? -150 : 150; if (!s.contact) return { p: [px + (w === 'W' ? 15 : -15), 0, 584], via: [`BD${w}`, `BL${w}`] }; const o = Math.sign(s.nose[0] - px) || 1, z = s.nose[1] - s.heading[0] * (s.size === 'E' ? 13 : 9); return { p: [px + o * 15, L1, z], via: near(w === 'W' ? PW : PE, px, z) }; }
    case 'i': { const [c, r] = snake(n, 130, 6); return { p: [(c % 2 ? -1 : 1) * ((c >> 1) * 1.14 + 0.6), 0, 610.2 - r * 1.4], via: ['IQW', 'IQE'] }; }
    case 'j': { const x = -70 + Number(a) * 11; return { p: [x, 0, 613.6], via: [x < -50 ? 'IXW' : x < 0 ? 'IYW' : x < 50 ? 'IYE' : 'IXE'] }; }
    case 'R': { const x = CAROUSELS[Number(a)]!, s = n % 2 ? 1 : -1, w = x < 0 ? 'W' : 'E'; return { p: [x + s * (5.6 + frac(n, 9) * 3.4), 0, 633 + frac(n, 10) * 18], via: x === 0 ? ['RCW0', 'RCE0', 'RVW', 'RVE'].filter((q) => N[q]) : Math.abs(x) > 100 ? [`RC${w}1`, `RC${w}2`] : [`RC${w}0`, `RC${w}1`] }; }
    case 'U': { const x = -30 + Number(a) * 20; return { p: [x, 0, 660.6], via: [x < 0 ? 'CGW' : 'CGE'] }; }
    case 'X': return { p: [a === 'W' ? -20 : 20, 0, 691], via: [`X${a}`] };
    case 'T': { const [c, r] = snake(n, 30, 5); return { p: [(c % 2 ? -1 : 1) * ((c >> 1) * 1.2 + 0.6), L1, 607 + r * 1.4], via: ['T0'] }; }
    case 't': return { p: [a === '0' ? -7 : 7, L1, 604.6], via: ['T0'] };
    default: throw new Error(`Unknown place ${k}`);
  }
}
const places = new Map<string, Place>();
const placeOf = (k: string) => { let p = places.get(k); if (!p) { if (places.size > 20_000) places.clear(); places.set(k, (p = place(k))); } return p; };
export const placePos = (k: string): P3 => placeOf(k).p;

/** Moving walkways carry people faster along the middle of each pier. */
const pace = (a: P3, b: P3, out = '') => { const l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); return Math.abs(a[0]) === 150 && Math.abs(b[0]) === 150 && a[1] === 6 && Math.min(a[2], b[2]) >= 390 && !(out && out.includes(a[0] < 0 ? (b[2] < a[2] ? 'a' : 'b') : b[2] < a[2] ? 'c' : 'd')) ? l / 1.45 : l; };
/** An escalator that stands still: people take the lift at the end of the pier. */
const shut = (u: string, v: string, out: string) => (out.includes('1') && u === 'ETW' && v === 'EBW') || (out.includes('2') && u === 'ETE' && v === 'EBE');
const pos = (n: string): P3 => [N[n]!.x, N[n]!.y, N[n]!.z];
const trees = new Map<string, { d: Record<string, number>; from: Record<string, string> }>();
function tree(src: string, out: string) {
  const key = src + out;
  let t = trees.get(key);
  if (t) return t;
  const d: Record<string, number> = { [src]: 0 }, from: Record<string, string> = {}, open = new Set([src]);
  while (open.size) {
    let u = '', m = Infinity; for (const k of open) if (d[k]! < m) { m = d[k]!; u = k; }
    open.delete(u);
    for (const v of N[u]!.to) { if (out && shut(u, v, out)) continue; const c = m + pace(pos(u), pos(v), out); if (c < (d[v] ?? Infinity)) { d[v] = c; from[v] = u; open.add(v); } }
  }
  trees.set(key, (t = { d, from }));
  return t;
}
export interface Walk { p: P3[]; s: number[]; len: number }
const walks = new Map<string, Walk>();
const DIRECT = new Set(['Q>S', 'q>p', 'i>j', 'c>C', 'T>t', 'G>D', 'R>R', 'S>q', 'c>c', 'M>M', 'G>G', 'L>L']);
/** The way between two places, with the pace length at every corner. Divide by the walking speed to get seconds. `out` names the escalators and moving walks that stand still. */
export function walk(a: string, b: string, out = ''): Walk {
  const key = `${a}>${b}${out && `|${out}`}`;
  let w = walks.get(key);
  if (w) return w;
  const A = placeOf(a), B = placeOf(b), p: P3[] = [A.p];
  const same = a[0] === 'G' && b[0] === 'G' ? a.split('.')[0] === b.split('.')[0] : true;
  if (!(DIRECT.has(`${a[0]}>${b[0]}`) && same && A.p[1] === B.p[1])) {
    let best = Infinity, x = '', y = '';
    for (const u of A.via) for (const v of B.via) { const c = pace(A.p, pos(u), out) + (tree(u, out).d[v] ?? Infinity) + pace(pos(v), B.p, out); if (c < best) { best = c; x = u; y = v; } }
    if (best === Infinity) throw new Error(`No way ${key}`);
    const mid: P3[] = []; for (let n: string | undefined = y; n; n = n === x ? undefined : tree(x, out).from[n]) mid.push(pos(n));
    p.push(...mid.reverse());
  }
  p.push(B.p);
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1]! + pace(p[i - 1]!, p[i]!, out));
  if (walks.size > 40_000) walks.clear();
  walks.set(key, (w = { p, s, len: s[s.length - 1]! }));
  return w;
}
/** Position on the way after the share `u` (0 to 1) of the time. */
export function walkAt(w: Walk, u: number, out: { x: number; y: number; z: number; yaw: number }) {
  const d = Math.min(1, Math.max(0, u)) * w.len; let i = 1; while (i < w.s.length - 1 && w.s[i]! < d) i++;
  const a = w.p[i - 1]!, b = w.p[i]!, l = w.s[i]! - w.s[i - 1]! || 1, f = Math.min(1, (d - w.s[i - 1]!) / l);
  out.x = a[0] + (b[0] - a[0]) * f; out.y = a[1] + (b[1] - a[1]) * f; out.z = a[2] + (b[2] - a[2]) * f; out.yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
  return out;
}
/** Does this way go down to arrivals by lift, because the escalator stands still? */
export const usesLift = (a: string, b: string, out: string) => { const w = walk(a, b, out), v = walk(a, b); return w.len > v.len + 1 && w.p.some((p) => p[1] === 0) && w.p[0]![1] > 3; };
