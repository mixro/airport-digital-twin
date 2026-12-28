import type { AircraftType } from '@/seed/fleet';
import { Shape } from './shape';

type V = [number, number, number];
/** Places on the aircraft in metres. The origin is on the ground between the main wheels; x = forward, z = right. */
export interface Anchors {
  base: number; // main wheels to nose
  cy: number; r: number;
  engines: { x: number; y: number; z: number; r: number; l: number; prop: boolean }[];
  tip: V; tail: V; top: V; belly: V;
  flaps: { x: number; y: number; z: number; len: number; w: number; sweep: number; di: number }[];
  spoilers: { x: number; y: number; z: number; len: number; w: number; sweep: number }[];
  gear: { x: number; z: number; r: number; n: number; h: number }[]; nose: { x: number; r: number; h: number };
  door: V; hold: V[]; name: { x: number; h: number };
}
const WHITE = '#eef1f2', GREY = '#aeb7bc', WING = '#c3cacd', DARK = '#1b2328', METAL = '#8f999e', WINDOW = '#2b3b46';

export function buildAircraft(T: AircraftType) {
  const s = new Shape(), prop = T.engines === 'prop', wide = T.size === 'E', r = T.radius, L = T.len, base = T.ng + T.wheelbase;
  const cy = prop ? 2.15 : wide ? 5.1 : 3.45, tailX = base - L, k = T.span / 35, X = (d: number) => base - d; // d = distance behind the nose
  // Fuselage: a round nose, a straight cabin and a tail that rises
  const nl = r * (wide ? 2.9 : 2.7), tl = r * (prop ? 6.2 : 6.4), rings: [number, number, number, number, number?][] = [];
  for (const u of [0, 0.04, 0.12, 0.25, 0.42, 0.65, 0.85, 1]) { const q = Math.sqrt(1 - (1 - u) ** 2.1); rings.push([X(u * nl), cy - r * 0.22 * (1 - u) ** 1.6, r * Math.max(0.02, q), r * Math.max(0.02, q)]); }
  const cabin = L - nl - tl; for (let i = 1; i < 6; i++) rings.push([X(nl + (cabin * i) / 6), cy, r, r]);
  for (const u of [0, 0.08, 0.16, 0.24, 0.31, 0.38, 0.45, 0.52, 0.59, 0.66, 0.73, 0.8, 0.87, 0.94, 1]) { const q = 1 - u ** 1.7 * 0.93; rings.push([X(L - tl + u * tl), cy + r * (1 - q) * 0.78, r * q, r * q * (1 - 0.15 * u), r * 1.15 * Math.min(1, u / 0.3, Math.max(0, (0.94 - u) / 0.42))]); }
  s.tube(rings as [number, number, number, number, number][], 0, 24, (x, up) => {
    if (x < tailX + tl * 0.62) return [WHITE, 1];
    if (x < tailX + tl * 0.76) return [WHITE, 2];
    return up < -0.62 ? [GREY, 0] : [WHITE, 0];
  });
  // Windows of the cockpit and the cabin
  const skin = (x: number, up: number, z: number, out = 1.012): V => { const q = Math.sqrt(1 - up * up); const f = x > X(nl) ? Math.sqrt(Math.max(0, 1 - (1 - (base - x) / nl) ** 2.1)) : 1, c = x > X(nl) ? cy - r * 0.22 * (1 - (base - x) / nl) ** 1.6 : cy; return [x, c + up * r * f * out, z * q * r * f * out]; };
  for (const z of [1, -1]) {
    const xs = [0.2, 0.36, 0.52, 0.66];
    for (let i = 0; i < 3; i++) { const a = X(nl * xs[i]! + 0.06), b = X(nl * xs[i + 1]! - 0.06), p: [V, V, V, V] = [skin(a, 0.42, z), skin(b, 0.42, z), skin(b, 0.74 - i * 0.03, z), skin(a, 0.76, z)]; s.quad(z > 0 ? [p[3], p[2], p[1], p[0]] : p, DARK, 0); }
    // Doors in the side
    for (const d of [nl + 0.8, L - tl - 1.2]) { const x = X(d), w = wide ? 0.6 : 0.45, p: [V, V, V, V] = [skin(x + w, -0.35, z), skin(x - w, -0.35, z), skin(x - w, 0.62, z), skin(x + w, 0.62, z)]; s.quad(z > 0 ? [p[3], p[2], p[1], p[0]] : p, '#cfd6d9'); }
    if (!T.cargo) { const step = wide ? 1.15 : 1; for (let d = nl + 2; d < L - tl - 2; d += step) { const x = X(d), p: [V, V, V, V] = [skin(x + 0.2, 0.18, z), skin(x - 0.2, 0.18, z), skin(x - 0.2, 0.36, z), skin(x + 0.2, 0.36, z)]; s.quad(z > 0 ? [p[3], p[2], p[1], p[0]] : p, WINDOW, 3); } }
    else { const p: [V, V, V, V] = [skin(X(nl + 5.6), -0.25, z), skin(X(nl + 2), -0.25, z), skin(X(nl + 2), 0.7, z), skin(X(nl + 5.6), 0.7, z)]; if (z < 0) s.quad([p[1], p[0], p[3], p[2]], '#d3dadd'); }
  }
  // Wings
  const half = T.span / 2, sweep = Math.tan(((prop ? 3 : wide ? 33 : 27) * Math.PI) / 180), rootC = prop ? 2.6 : wide ? 12.5 : 6.6, tipC = prop ? 1.5 : wide ? 2.6 : 1.7, wy = prop ? cy + r * 0.94 : cy - r * 0.55, di = prop ? 0.01 : 0.085, lex = prop ? 1.5 : wide ? 8.2 : 4.6;
  const le = (z: number) => lex - (Math.abs(z) - (prop ? 0 : r * 0.7)) * sweep, ch = (z: number) => rootC + (tipC - rootC) * (Math.abs(z) / half), hy = (z: number) => wy + Math.abs(z) * di;
  for (const z of [1, -1]) {
    const mid = half * 0.36;
    s.wing({ x: le(0), y: wy, z: 0, c: rootC, t: rootC * 0.13 }, { x: le(mid), y: hy(mid), z: z * mid, c: ch(mid) * (prop ? 1 : 0.86), t: ch(mid) * 0.11 }, WING);
    s.wing({ x: le(mid), y: hy(mid), z: z * mid, c: ch(mid) * (prop ? 1 : 0.86), t: ch(mid) * 0.11 }, { x: le(half), y: hy(half), z: z * half, c: tipC, t: 0.16 }, WING);
    if (!prop) s.wing({ x: le(half), y: hy(half), z: z * half, c: tipC, t: 0.12 }, { x: le(half) - (wide ? 2.4 : 1.6), y: hy(half) + (wide ? 2.6 : 2.2), z: z * (half + 0.35), c: tipC * 0.45, t: 0.06 }, WHITE, 1, true);
  }
  // Tail
  const fh = prop ? 4.4 : wide ? 9.4 : 6, fc = prop ? 3.2 : wide ? 8.4 : 5.4, fx = tailX + fc + (prop ? 1 : wide ? 3 : 1.6), fy = cy + r * 0.72;
  s.wing({ x: fx, y: fy, z: 0, c: fc, t: 0.5 * Math.min(1.6, k) }, { x: fx - fh * (prop ? 0.5 : 0.82), y: fy + fh, z: 0, c: fc * 0.42, t: 0.2 }, WHITE, 1, true);
  s.wing({ x: fx - fh * 0.32, y: fy + fh * 0.4, z: 0, c: fc * 0.32, t: 0.62 * Math.min(1.6, k) }, { x: fx - fh * 0.56, y: fy + fh * 0.7, z: 0, c: fc * 0.27, t: 0.44 }, WHITE, 2, true);
  const hs = (prop ? 8 : wide ? 20 : 12.6) / 2, hyy = prop ? fy + fh : cy + r * 0.45, hx = prop ? fx - fh * 0.5 + 0.2 : tailX + (wide ? 7.4 : 4.6), hc = prop ? 1.9 : wide ? 5.4 : 3.6;
  for (const z of [1, -1]) s.wing({ x: hx, y: hyy, z: 0, c: hc, t: 0.4 }, { x: hx - hs * (prop ? 0.12 : 0.62), y: hyy + (prop ? 0 : hs * 0.1), z: z * hs, c: hc * 0.42, t: 0.12 }, WING);
  // Engines
  const er = prop ? 0.62 : wide ? 1.75 : 1.12, el = prop ? 4.6 : wide ? 5.6 : 3.7, ez = prop ? 4.05 : wide ? half * 0.32 : 5.75, engines: Anchors['engines'] = [];
  for (const z of [1, -1]) {
    const x = prop ? le(ez) + 1.5 : le(ez) + el * 0.52, y = prop ? wy - 0.1 : hy(ez) - er - (wide ? 0.35 : 0.18);
    if (prop) s.tube([[x + 0.3, y, 0.05, 0.05], [x, y, 0.4, 0.34], [x - 0.6, y, er, er * 0.8], [x - 3.2, y, er * 0.9, er * 0.75], [x - el, y, 0.15, 0.15]], z * ez, 14, () => [WHITE, 0]);
    else {
      s.tube([[x, y, er * 0.86, er * 0.86], [x - 0.12, y, er * 0.95, er * 0.95], [x - el * 0.25, y, er, er], [x - el * 0.62, y, er * 0.94, er * 0.94]], z * ez, 20, (q) => (q > x - 0.12 ? [METAL, 0] : [WHITE, 1]));
      s.tube([[x - el * 0.62, y, er * 0.6, er * 0.6], [x - el * 0.98, y, er * 0.4, er * 0.4], [x - el * 1.12, y, 0.05, 0.05]], z * ez, 14, () => ['#5d666a', 0]);
      s.tube([[x - el * 0.1, y, er * 0.86, er * 0.86], [x - 0.02, y, er * 0.86, er * 0.86]], z * ez, 18, () => ['#20282c', 0]);
      s.box(x - el * 0.62, y + er * 0.8, z * ez, el * 0.8, hy(ez) - y - er * 0.7, 0.35, GREY);
    }
    engines.push({ x: prop ? x + 0.12 : x - el * 0.1, y, z: z * ez, r: prop ? 1.95 : er * 0.86, l: el, prop });
  }
  const fl = (z0: number, z1: number, w: number) => [1, -1].map((z) => { const m = (z0 + z1) / 2; return { x: le(m) - ch(m) * (prop || m < half * 0.36 ? 0.98 : 0.86), y: hy(m), z: z * m, len: z1 - z0, w, sweep: -z * Math.atan((le(z0) - ch(z0) * 0.9 - (le(z1) - ch(z1) * 0.9)) / (z1 - z0)), di: z * di }; });
  const flaps = prop ? fl(1.6, half * 0.62, 0.8) : [...fl(r * 0.95, half * 0.35, wide ? 2.2 : 1.3), ...fl(half * 0.38, half * 0.72, wide ? 1.7 : 1.05)];
  const spoilers = prop ? [] : [1, -1].map((z) => { const m = half * 0.42; return { x: le(m) - ch(m) * 0.55, y: hy(m) + ch(m) * 0.04, z: z * m, len: half * 0.34, w: wide ? 1.6 : 0.95, sweep: -z * Math.atan(sweep * 0.7) }; });
  const gr = prop ? 0.45 : wide ? 0.68 : 0.56, gz = prop ? 2.05 : wide ? 5.1 : 3.7;
  if (prop) for (const z of [1, -1]) s.box(-0.1, cy - r * 0.95, z * 1.35, 3.4, 0.9, 1.1, GREY);
  return {
    geo: s.build(),
    a: {
      base, cy, r, engines, tip: [le(half) - 0.3, hy(half), half + 0.1], tail: [tailX + 0.2, cy + r * 0.75, 0], top: [2, cy + r + 0.15, 0], belly: [1, cy - r - 0.15, 0], flaps, spoilers,
      gear: [1, -1].map((z) => ({ x: 0, z: z * gz, r: gr, n: wide ? 3 : 1, h: prop ? cy - r * 0.6 : hy(gz) })), nose: { x: T.wheelbase, r: gr * 0.72, h: cy - r * 0.7 },
      door: [X(nl + 0.8), cy - r * 0.35, -r], hold: T.cargo ? [[X(nl + 3.8), cy + r * 0.2, -r]] : [[X(13 * (wide ? 1.62 : 1)), cy - r * 0.62, r * 0.82], ...(wide ? [[X(27 * 1.62), cy - r * 0.62, r * 0.82] as V] : [])], name: { x: X(nl + (wide ? 13 : prop ? 4.5 : 7.5)), h: r * 0.52 },
    } satisfies Anchors as Anchors,
  };
}
