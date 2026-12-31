import * as THREE from 'three';
import type { CargoState } from '@/engine/systems/cargo';
import { BUILDS, CARGO, DOCKS, SCANS } from '@/seed/cargo';
import { REGISTRY } from '@/seed/registry';
import { Batch } from './batch';
import { floodlit } from './flood';
import { lorryModel } from './models/vehicles';
import { Fleet, painted } from './models/shape';
import { ease, Slots, turn } from './smooth';
import type { Frame, SceneLayer } from './world';

const pos = (id: string) => REGISTRY.assets.get(id)!.pos;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
const put = (x: number, y: number, z: number, ry = 0, sy = 1) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, 0)), S.set(1, sy, 1));
const COLS = 40, ROWS = 4, X0 = 639, DX = 4.25, DY = 2.7, steel = '#9fa9ad', dark = '#343f45', yellow = '#e0b033';
const PAINT = ['#d9e2e6', '#5f8fa3', '#b98a4a', '#8fa57e', '#a0647a'].map((c) => new THREE.Color(c)), WHITE = new THREE.Color('#eef1f2'), COOL = new THREE.Color('#dff3fb');

function fixed(): Batch {
  const b = new Batch(); b.box(620.5, 0, 432.5, 879.5, 0.1, 499.5, '#a9aba6').box(640, 0.1, 490, 874, 0.12, 490.3, yellow).box(640, 0.1, 456.5, 812, 0.12, 456.8, yellow);
  for (const id of DOCKS) { const [x] = pos(id); b.box(x - 2.2, 0.1, 494, x + 2.2, 0.9, 499.4, '#59656b').box(x - 2.6, 0.9, 499, x - 2.1, 5, 500.6, dark).box(x + 2.1, 0.9, 499, x + 2.6, 5, 500.6, dark).box(x - 2.6, 4.7, 499, x + 2.6, 5.3, 500.6, dark); }
  // Scanners: a tunnel on a roller way
  for (const id of SCANS) { const [x, , z] = pos(id); b.box(x - 9, 0.1, z - 1.2, x + 9, 0.6, z + 1.2, '#4b5358'); for (let k = -17; k < 18; k++) b.box(x + k * 0.5 - 0.1, 0.6, z - 1.1, x + k * 0.5 + 0.1, 0.68, z + 1.1, steel); b.box(x - 3, 0.6, z - 2, x + 3, 3.4, z - 1.3, '#d5dcde').box(x - 3, 0.6, z + 1.3, x + 3, 3.4, z + 2, '#d5dcde').box(x - 3, 3, z - 2, x + 3, 3.5, z + 2, '#5b7f8f').box(x + 3.6, 0.1, z + 2.2, x + 5, 1.2, z + 3, dark); }
  for (const id of BUILDS) { const [x, , z] = pos(id); b.box(x - 3.5, 0.1, z - 2.5, x + 3.5, 0.45, z + 2.5, '#6c787d').box(x - 3.5, 0.45, z - 2.5, x + 3.5, 0.5, z - 2.3, yellow).box(x + 3.8, 0.1, z - 0.4, x + 4.3, 1.4, z + 0.4, dark); }
  // Rack: posts and beams
  for (let c = 0; c <= COLS; c += 1) for (const z of [443.8, 447.8]) b.box(X0 - DX / 2 + c * DX - 0.08, 0.1, z - 0.08, X0 - DX / 2 + c * DX + 0.08, ROWS * DY + 0.4, z + 0.08, '#3f6f9a');
  for (let r = 0; r <= ROWS; r++) for (const z of [443.8, 447.8]) b.box(X0 - DX / 2, 0.1 + r * DY - 0.06, z - 0.07, X0 - DX / 2 + COLS * DX, 0.22 + r * DY, z + 0.07, '#d9803a');
  b.box(636, 0.1, 438.6, 812, 0.18, 438.9, steel).box(636, 0.1, 437.1, 812, 0.18, 437.4, steel);
  // Cold store: insulated walls, open at the top so that the units can be seen
  { const [x, , z] = pos('CST-1'), w = '#e8f0f2'; b.box(x - 28, 0.1, z - 20, x + 28, 0.16, z + 20, '#cfe0e6').box(x - 28, 0.1, z - 20, x + 28, 5, z - 19.6, w).box(x - 28, 0.1, z + 19.6, x - 6, 5, z + 20, w).box(x + 2, 0.1, z + 19.6, x + 28, 5, z + 20, w).box(x - 28, 0.1, z - 20, x - 27.6, 5, z + 20, w).box(x + 27.6, 0.1, z - 20, x + 28, 5, z + 20, w); for (const d of [-14, 14]) b.box(x + d - 3, 3.6, z - 19.5, x + d + 3, 4.7, z - 18.2, '#9fc2cf'); }
  return b;
}
/** Trucks, docks, scanners, build-up, cold store and the high rack of the cargo terminal. */
export function cargoLayer(): SceneLayer {
  const group = new THREE.Group(), std = (o: THREE.MeshStandardMaterialParameters = {}) => floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, ...o }), 2), hall = new THREE.Group(), base = fixed().mesh(std({ emissive: '#ffffff', emissiveIntensity: 0.03 }), { cast: false });
  const box = new Fleet(new Batch().box(-1.5, 0, -1.2, 1.5, 0.12, 1.2, '#8b9499').box(-1.45, 0.12, -1.15, 1.45, 2.1, 1.15, '#ffffff').box(-1.47, 0.9, -1.17, 1.47, 0.98, 1.17, '#9aa5aa').geometry(), std(), 260);
  const etv = new THREE.Mesh(new Batch().box(-2.4, 0, -1.2, -2, ROWS * DY + 0.6, 1.2, yellow).box(2, 0, -1.2, 2.4, ROWS * DY + 0.6, 1.2, yellow).box(-2.4, ROWS * DY + 0.5, -1.2, 2.4, ROWS * DY + 0.9, 1.2, yellow).box(-2.6, 0, -1.4, 2.6, 0.4, 1.4, dark).geometry(), std()), cage = new THREE.Mesh(new Batch().box(-2, 0, -1.3, 2, 0.25, 1.3, '#c0c8cb').geometry(), std());
  const beam = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 2.1, 2.4), new THREE.MeshBasicMaterial({ color: '#59e0c0', transparent: true, opacity: 0.5, depthWrite: false }), 2), trucks = new Fleet(lorryModel(), painted(std()), 20, true);
  hall.add(base, box.mesh, etv, cage, beam); group.add(hall, trucks.mesh); beam.frustumCulled = false; let ex = 722, ey = 0, pic = 0, was = -1;
  const rigs = new Map<number, { x: number; z: number; yaw: number; v: number; n: number }>(), crates = new Map<string, { x: number; y: number; z: number; v: number; n: number }>(), rack = new Slots(), cold = new Slots();
  return {
    group,
    update(f: Frame) {
      const s = f.snap.mods.cargo as CargoState | undefined; if (!s || f.view === 'under') { group.visible = false; return; } group.visible = true; const L = Object.values(s.l), t = f.t;
      trucks.begin(); let yard = 0;
      const v = Math.max(1, f.snap.speed), old = f.t < was || f.t - was > 5 * v; was = f.t; if (old) { rigs.clear(); crates.clear(); }
      /** A truck drives along the yard road, then backs into its place. When its work is done it leaves on the same way. */
      const truck = (i: number, x: number, z: number, ry: number, out = false) => {
        let q = rigs.get(i); if (!q) rigs.set(i, q = { x, z, yaw: ry, v: 0, n: 0 }); q.n = pic;
        const dx = x - q.x, side = Math.abs(dx) > 0.05, lane = z > 535 ? 535 : 530, tz = side && Math.min(q.z, z) < lane - 0.1 && q.z < 536 ? (Math.abs(dx) > 3 ? lane : q.z) : z, dz = tz - q.z, first = side && (Math.abs(dz) < 0.05 || q.z > 536), d = first ? Math.abs(dx) : Math.abs(dz);
        q.v += (Math.min(9, Math.sqrt(2 * 1.2 * d) + 0.15) - q.v) * ease(f.dt * v, 1.5); const m = Math.min(d, q.v * v * f.dt); if (first) q.x += Math.sign(dx) * m; else q.z += Math.sign(dz) * m;
        const aim = first && d > 1 ? (dx > 0 ? 0 : Math.PI) : !first && d > 1 && (out || q.z > 531) ? (dz > 0 ? -Math.PI / 2 : Math.PI / 2) : ry; q.yaw += turn(q.yaw, aim) * ease(f.dt * v, 1.6); put(q.x, 0, q.z, q.yaw); trucks.put(M, PAINT[i % 5]!, WHITE);
      };
      pic++;
      for (const l of L) { if (l.s === 'dock' && l.at) truck(l.i, pos(l.at)[0], 509.6, -Math.PI / 2); else if (l.s === 'yard' && yard < 8) truck(l.i, 660 + 24 * yard++, 526, Math.PI); else if (l.s === 'road' && l.t1 - t < 50) truck(l.i, 747.5, 535 + (l.t1 - t) * 8.5, Math.PI / 2); }
      for (const [i, q] of rigs) if (q.n !== pic) { if (q.z > 940 || q.n < pic - 60 * 600) rigs.delete(i); else { const n = q.n; truck(i, 747.5, 960, -Math.PI / 2, true); q.n = n; } }
      trucks.end();
      hall.visible = f.view === 'xray' || f.view === 'walk' || (f.view === 'inside' && f.level === 'L0'); if (!hall.visible) { crates.clear(); return; }
      box.begin(); rack.begin(); cold.begin(); let key = '';
      /** Units go to a new place with a speed that fits a fork lift. */
      const unit = (x: number, y: number, z: number, i: number, cool: boolean, h = 1) => {
        let q = crates.get(key); if (!q) crates.set(key, q = { x, y, z, v: 0, n: 0 }); q.n = pic; const d = Math.hypot(x - q.x, y - q.y, z - q.z);
        if (d > 0.002) { q.v += (Math.min(4, Math.sqrt(2 * 0.9 * d) + 0.1) - q.v) * ease(f.dt * v, 2); const u = Math.min(1, (q.v * v * f.dt) / d); q.x += (x - q.x) * u; q.y += (y - q.y) * u; q.z += (z - q.z) * u; } else q.v = 0;
        box.color(box.put(put(q.x, q.y, q.z, 0, h)), cool ? COOL : PAINT[i % 5]!); };
      let wait = 0, scanq = 0, back = 0; const cells = COLS * ROWS;
      for (const l of L) for (let k = 0; k < l.n; k++) {
        key = `${l.i}/${k}`;
        if (l.s === 'store' && l.cool) { const c = cold.of(key) % 72; unit(817 + (c % 8) * 6, 0.16, 452 + Math.floor(c / 8) * 4, l.i, true); }
        else if (l.s === 'store') { const c = (rack.of(key) * 37) % cells; unit(X0 + (c % COLS) * DX, 0.22 + Math.floor(c / COLS) * DY, 445.8, l.i, false); }
        else if (l.s === 'dock' && l.at) unit(pos(l.at)[0], 0.1, 491.5 - k * 2.6, l.i, l.cool);
        else if (l.s === 'scanq') { unit(660 + (scanq % 4) * 3.6, 0.1, 481 + Math.floor(scanq / 4) * 3, l.i, l.cool); scanq++; }
        else if (l.s === 'scan' && l.at) { const [x, , z] = pos(l.at), go = Math.min(1, Math.max(0, 1 - (l.t1 - t) / (CARGO.scan * l.n))); unit(x - 7.5 + k * 4 + go * 3, 0.68, z, l.i, l.cool); }
        else if (l.s === 'buildq') { unit(645 + (wait % 36) * 4.2, 0.1, 476 - Math.floor(wait / 36) * 3, l.i, l.cool); wait++; }
        else if (l.s === 'build' && l.at && k < 2) { const [x, , z] = pos(l.at); unit(x - 1.7 + k * 3.4, 0.5, z, l.i, l.cool, Math.min(1, Math.max(0.15, 1.15 - (l.t1 - t) / CARGO.build))); }
        else if (l.s === 'ramp') { unit(648 + (back % 30) * 4.4, 0.1, 434.6, l.i, l.cool); back++; }
      }
      box.end(); rack.end(); cold.end(); for (const [k, q] of crates) if (q.n !== pic) crates.delete(k);
      // The lifting machine drives to a cell when units go to or from the aircraft.
      const jobs = L.filter((l) => l.s === 'ramp'), ok = f.snap.supply['ETV-1']?.on !== false && !f.snap.faults.some((x) => x.active && x.type === 'etv_fail'), goal = jobs.length ? Math.floor(t / 35) : -1, r = (n: number) => { const v = Math.sin(n * 78.2) * 4375.5; return v - Math.floor(v); };
      if (ok) { const k = Math.min(1, f.dt * Math.min(8, f.snap.speed) * 0.35), tx = goal < 0 ? 722 : X0 + Math.floor(r(goal) * COLS) * DX, ty = goal < 0 ? 0 : Math.floor(r(goal + 0.5) * ROWS) * DY; ex += (tx - ex) * k; ey += (ty - ey) * k; }
      etv.position.set(ex, 0.18, 440.6); cage.position.set(ex, 0.4 + ey, 440.6);
      SCANS.forEach((id, i) => { const [x, , z] = pos(id), on = L.some((l) => l.at === id); beam.setMatrixAt(i, on ? put(x + Math.sin(t * 0.8) * 1.5, 1.7, z) : M.makeScale(0, 0, 0)); beam.setColorAt(i, C.set('#59e0c0')); }); beam.instanceMatrix.needsUpdate = true;
    },
  };
}
