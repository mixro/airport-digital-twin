import * as THREE from 'three';
import { Batch } from './batch';
import { floodlit } from './flood';
import { noiseTexture } from './textures';
import { APRONS, CARPARK, ENTRIES, GSE, POND, RAPID, ROAD_EDGES, ROAD_NODES, RUNWAY, STANDS, TAXI_EDGES, TAXI_NODE, TAXI_W, type XZ } from '@/seed/site';
import { makeRng } from '@/engine/rng';

/**
 * All ground layers lie in one plane. Grass writes the depth; pavement and paint are drawn after it without a depth test.
 * So markings can never flicker, at any distance.
 */
const layer = (mat: THREE.MeshStandardMaterial) => { mat.depthTest = false; mat.depthWrite = false; return floodlit(mat); };
export interface Ground { group: THREE.Group; mats: THREE.MeshStandardMaterial[]; wet(v: number): void; ghost(opacity: number): void }

const DIGIT: Record<string, [number, number, number, number][]> = {
  '0': [[0, 0, 3, 1], [0, 8, 3, 9], [0, 0, 0.9, 9], [2.1, 0, 3, 9]], '9': [[0, 0, 3, 1], [0, 4, 3, 5], [0, 4, 0.9, 9], [2.1, 0, 3, 9], [0, 8, 3, 9]],
  '2': [[0, 0, 3, 1], [0, 4, 3, 5], [0, 8, 3, 9], [2.1, 4, 3, 9], [0, 0, 0.9, 5]], '7': [[0, 8, 3, 9], [2.1, 0, 3, 9]],
};
export function edgePath(a: string, b: string, curve?: XZ[]): XZ[] { const p = TAXI_NODE.get(a)!, q = TAXI_NODE.get(b)!; return [[p.x, p.z], ...(curve ?? []), [q.x, q.z]]; }

export function buildGround(): Ground {
  const group = new THREE.Group();
  const grassT = noiseTexture('grass', 61), asphaltT = noiseTexture('asphalt', 26), concreteT = noiseTexture('concrete', 30);
  const grass = floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, map: grassT, roughness: 1 }));
  const asphalt = layer(new THREE.MeshStandardMaterial({ vertexColors: true, map: asphaltT, roughness: 0.92 }));
  const concrete = layer(new THREE.MeshStandardMaterial({ vertexColors: true, map: concreteT, roughness: 0.88 }));
  const paint = layer(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));

  // Grass with slow colour changes
  const S = 24000, seg = 96, g = new THREE.PlaneGeometry(S, S, seg, seg).rotateX(-Math.PI / 2);
  const pos = g.getAttribute('position') as THREE.BufferAttribute, col = new Float32Array(pos.count * 3), uv = g.getAttribute('uv') as THREE.BufferAttribute, r = makeRng(3, 'grass');
  const A = new THREE.Color('#6f8454'), B = new THREE.Color('#8d9563'), C = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    // Put more vertices near the airport.
    const x = Math.sign(pos.getX(i)) * (Math.abs(pos.getX(i)) / (S / 2)) ** 2 * (S / 2), z = Math.sign(pos.getZ(i)) * (Math.abs(pos.getZ(i)) / (S / 2)) ** 2 * (S / 2);
    pos.setXYZ(i, x, 0, z); uv.setXY(i, x, z);
    C.lerpColors(A, B, 0.5 + 0.5 * Math.sin(x / 310 + Math.sin(z / 230) * 1.4) * Math.cos(z / 270) * 0.8 + r.range(-0.22, 0.22));
    col.set([C.r, C.g, C.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const field = new THREE.Mesh(g, grass); field.renderOrder = -10; field.receiveShadow = true; group.add(field);

  const as = new Batch(), co = new Batch(), pa = new Batch();
  const H = RUNWAY.half, w = RUNWAY.width / 2;
  const TW = '#6d7479', RW = '#51585d', SH = '#5f666a', WH = '#f1f1ea', YE = '#e2b11a';
  // Safety areas, shoulders, runway
  as.rect(-H - 60, -w - 7.5, H + 60, w + 7.5, SH);
  for (const s of [-1, 1]) as.rect(s * (H + 60), -45, s * (H + 300), 45, '#8a8a5e');
  as.rect(-H, -w, H, w, RW);
  for (const s of [-1, 1]) as.rect(s * (H - 250), -5, s * (H - 850), 5, '#434a4e'); // rubber
  for (const e of TAXI_EDGES) {
    if (e.name.startsWith('Stand') || e.name.startsWith('Lane')) continue;
    as.ribbon(edgePath(e.a, e.b, e.curve), TAXI_W + 12, SH);
  }
  for (const e of TAXI_EDGES) { if (!e.name.startsWith('Stand') && !e.name.startsWith('Lane')) as.ribbon(edgePath(e.a, e.b, e.curve), TAXI_W, TW); }
  as.rect(-H, -w, H, w, RW); for (const s of [-1, 1]) as.rect(s * (H - 250), -4, s * (H - 850), 4, '#454c50');
  for (const [x0, z0, x1, z1] of APRONS) co.rect(x0, z0, x1, z1, '#b9bdbd');
  for (const x of [-265, 0, 265]) co.rect(x - 24, 286, x + 24, 330, '#b9bdbd');
  // Landside
  const RD = '#596064';
  as.rect(CARPARK.x0, CARPARK.z0, CARPARK.x1, CARPARK.z1, '#666d71');
  as.rect(-200, 690, 200, 712, RD); as.ribbon([[-200, 701], [-230, 740], [-230, 930], [0, 955], [230, 930], [230, 740], [200, 701]], 12, RD); as.ribbon([[-1600, 960], [1600, 960]], 15, RD); as.ribbon([[750, 960], [750, 505]], 11, RD); as.ribbon([[290, 700], [290, 955]], 8, RD);
  for (const s of [-1, 1]) as.ribbon([[s * 230, 744], [s * 256, 716], [s * 262, 697]], 10, RD); as.rect(-146, 712, -92, 719.4, RD); as.rect(84, 712, 156, 719.4, RD); as.rect(-6, 712, 7, 760, RD);
  as.ribbon([[-700, 640], [-700, 905]], 8, RD); as.ribbon([[-420, 670], [-420, 955]], 7, RD); as.ribbon([[-930, 540], [-930, 905], [-420, 905]], 8, RD); as.rect(640, 500, 860, 530, RD);
  as.ribbon([[0, -205], [0, -20]], 14, TW); as.ribbon([[-1500, -205], [1500, -205]], 6, RD);
  for (const [a, b] of ROAD_EDGES) { const p = ROAD_NODES[a]!, q = ROAD_NODES[b]!; as.ribbon([p, q], 8, '#71787c'); }
  as.rect(GSE.x0, GSE.z0, GSE.x1, GSE.z1, '#83898c');

  // Runway markings
  for (let x = -H + 160; x < H - 160; x += 50) pa.rect(x, -0.45, x + 30, 0.45, WH);
  for (const z of [-1, 1]) pa.rect(-H, z * (w - 0.45) - 0.45, H, z * (w - 0.45) + 0.45, WH);
  for (const s of [-1, 1]) {
    const X = (d: number) => s * (H - d);
    for (let k = 0; k < 6; k++) for (const z of [-1, 1]) pa.rect(X(6), z * (2.7 + k * 3.4), X(36), z * (2.7 + k * 3.4 + 1.8), WH);
    for (const [d, n] of [[150, 3], [300, 3], [450, 2], [600, 2], [750, 1], [900, 1]] as const) if (d !== 450 || s) for (let k = 0; k < n; k++) for (const z of [-1, 1]) pa.rect(X(d), z * (9 + k * 3.3), X(d + 22.5), z * (9 + k * 3.3 + 1.8), WH);
    for (const z of [-1, 1]) pa.rect(X(400), z * 9, X(460), z * 17, WH);
    // Number: read by a pilot who lands from this side
    const text = s < 0 ? '09' : '27';
    [...text].forEach((ch, i) => { for (const [a, b, c, d] of DIGIT[ch]!) { const lat = (v: number) => -5.2 + i * 6.2 + v * 1.35; pa.rect(X(48 + b), -s * lat(a), X(48 + d), -s * lat(c), WH); } });
  }
  // Taxiway lines
  for (const e of TAXI_EDGES) {
    const p = edgePath(e.a, e.b, e.curve);
    if (e.name.startsWith('Stand')) {
      const stand = STANDS.find((s) => `S${s.id}` === e.b)!, W = stand.size === 'E' ? 36 : 20, L = stand.size === 'E' ? 80 : 50, [hx, hz] = stand.heading, [nx, nz] = stand.nose;
      pa.ribbon(p, 0.35, YE, 0, false);
      const c = (d: number, l: number): XZ => [nx - hx * d - hz * l, nz - hz * d + hx * l];
      for (const s of [-1, 1]) pa.ribbon([c(-6, s * W), c(L, s * W)], 0.25, '#c8402f', 0, false);
      pa.ribbon([c(-1, -3), c(-1, 3)], 0.4, YE, 0, false);
    } else pa.ribbon(p, 0.5, YE, 0, false);
  }
  // Holding positions: two solid and two broken lines
  const holds: { x: number; z: number; ux: number; uz: number }[] = [...ENTRIES.map((e) => ({ x: e.x, z: RUNWAY.hold, ux: 0, uz: 1 })), ...RAPID.map((q) => { const s = Math.sign(q.to - q.x); return { x: q.x + s * 172, z: 100, ux: s * 0.86, uz: 0.5 }; })];
  for (const h of holds) for (let k = 0; k < 4; k++) {
    const d = k * 0.75, P = (l: number, e: number): XZ => [h.x + h.ux * (d + e) - h.uz * l, h.z + h.uz * (d + e) + h.ux * l];
    if (k > 1) pa.ribbon([P(-11.5, 0), P(11.5, 0)], 0.35, YE, 0, false); else for (let l = -11; l < 11; l += 1.8) pa.ribbon([P(l, 0), P(l + 0.9, 0)], 0.35, YE, 0, false);
  }
  // Roads and parking bays
  for (const [a, b] of ROAD_EDGES) { const p = ROAD_NODES[a]!, q = ROAD_NODES[b]!, l = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let d = 0; d + 3 < l; d += 9) { const f = (v: number): XZ => [p[0] + ((q[0] - p[0]) * v) / l, p[1] + ((q[1] - p[1]) * v) / l]; pa.ribbon([f(d), f(d + 3)], 0.2, WH, 0, false); } }
  for (let z = CARPARK.z0 + 8; z < CARPARK.z1 - 6; z += 16) for (let x = CARPARK.x0 + 6; x < CARPARK.x1 - 4; x += 2.7) pa.rect(x, z, x + 0.12, z + 10, '#d8d8d2');
  for (let x = -190; x < 190; x += 8) pa.rect(x, 701, x + 4, 701.2, WH);
  // Red border of the fire station exit and passenger crossings at the kerb
  for (let k = 0; k < 9; k++) for (const x of [-90, 0, 90]) pa.rect(x - 5 + k * 1.2, 690, x - 4.4 + k * 1.2, 712, WH);

  const add = (b: Batch, m: THREE.Material, order: number) => { const x = b.mesh(m, { cast: false, order }); group.add(x); };
  add(as, asphalt, -9); add(co, concrete, -8); add(pa, paint, -7);
  // Pond
  const water = layer(new THREE.MeshStandardMaterial({ color: '#3f6675', roughness: 0.12, metalness: 0.1 })) as THREE.MeshStandardMaterial;
  const pm = new THREE.Mesh(new Batch().rect(POND.x0, POND.z0, POND.x1, POND.z1, '#fff').geometry(), water); pm.renderOrder = -6; pm.receiveShadow = true; group.add(pm);
  const mats = [grass, asphalt, concrete, paint, water];
  return {
    group, mats,
    wet(v) { asphalt.roughness = 0.92 - 0.72 * v; concrete.roughness = 0.88 - 0.66 * v; const k = 1 - 0.38 * v; asphalt.color.setScalar(k); concrete.color.setScalar(k); grass.color.setScalar(1 - 0.18 * v); },
    ghost(o) { const on = o < 1; for (const m of mats) { m.transparent = on; m.opacity = o; m.depthTest = m === grass || on; m.needsUpdate = true; } grass.depthWrite = !on; },
  };
}
