import * as THREE from 'three';
import type { LandsideState } from '@/engine/systems/landside';
import type { MaintState } from '@/engine/systems/maint';
import { LAND } from '@/seed/landside';
import { REGISTRY } from '@/seed/registry';
import { LEVELS, type Level } from '@/seed/site';
import { Batch } from './batch';
import { floodlit } from './flood';
import { carModel, coachModel, vanModel } from './models/vehicles';
import { Fleet, painted } from './models/shape';
import { Glows } from './traffic';
import { ease, turn } from './smooth';
import type { Frame, SceneLayer } from './world';

type P3 = [number, number, number];
/** The way of a car through the landside. All cars drive the ring in one direction. */
class Track {
  private at: number[] = [0]; readonly len: number;
  constructor(private p: P3[]) { for (let i = 1; i < p.length; i++) this.at.push(this.at[i - 1]! + Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![2] - p[i - 1]![2])); this.len = this.at[this.at.length - 1]!; }
  /** Distance of the point that is nearest to a place. */
  where(x: number, z: number) { let best = 0, bd = Infinity; for (let s = 0; s < this.len; s += 1) { const p = this.pose(s), d = Math.hypot(p[0] - x, p[2] - z); if (d < bd) { bd = d; best = s; } } return best; }
  pose(s: number): [number, number, number, number, number] {
    let i = 1; while (i < this.at.length - 1 && this.at[i]! < s) i++;
    const a = this.p[i - 1]!, b = this.p[i]!, l = this.at[i]! - this.at[i - 1]!, k = Math.min(1, Math.max(0, (s - this.at[i - 1]!) / l)), n = this.p[i + 1], head = (u: P3, v: P3) => Math.atan2(-(v[2] - u[2]), v[0] - u[0]);
    let yaw = head(a, b); if (n && l * (1 - k) < 7) { let d = head(b, n) - yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); yaw += d * 0.5 * (1 - (l * (1 - k)) / 7); }
    // The second half of the turn comes after the corner.
    const m = this.p[i - 2]; let rise = Math.atan2(b[1] - a[1], l); if (m && l * k < 7) { const u = 0.5 * (1 - (l * k) / 7); yaw -= turn(head(m, a), head(a, b)) * u; rise += (Math.atan2(a[1] - m[1], this.at[i - 1]! - this.at[i - 2]!) - rise) * u; } if (n && l * (1 - k) < 7) rise += (Math.atan2(n[1] - b[1], this.at[i + 1]! - this.at[i]!) - rise) * 0.5 * (1 - (l * (1 - k)) / 7);
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, yaw, rise];
  }
}
const IN: P3[] = [[-1300, 0, 963], [-30, 0, 963], [25, 0, 951], [225, 0, 928], [227, 0, 742]], OUT: P3[] = [[-227, 0, 742], [-227, 0, 928], [-25, 0, 951], [30, 0, 957], [1300, 0, 957]];
const DECK = new Track([...IN, [254, 0, 716], [264, 0.4, 698], [190, 6, 698], [-190, 6, 698], [-264, 0.4, 698], [-254, 0, 716], ...OUT]), GROUND = new Track([...IN, [203, 0, 708], [190, 0, 706], [-190, 0, 706], [-203, 0, 708], ...OUT]);
/** Place of the bus stop on the lower road. */
const STOP = GROUND.where(-114, 706);
const SLOTS = 150, PAINT = ['#f0f0ee', '#c9ced1', '#8a9196', '#33393d', '#7c2f2a', '#2f4f78', '#b9b4a5', '#ffffff'].map((c) => new THREE.Color(c)), TAXI = new THREE.Color('#e8b32a'), COACH = new THREE.Color('#2f7d8f');
const h01 = (n: number) => { const v = Math.sin(n * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
const put = (x: number, y: number, z: number, ry = 0, rz = 0) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, rz, 'YXZ')), ONE);

function fixed(): Batch {
  const b = new Batch(), steel = '#aab4b8', dark = '#343f45', roof = '#2f6f86';
  // Bus stop and taxi shelter: posts, roof, seats, sign
  for (const [x0, x1, sign] of [[-139, -101, '#2f7d8f'], [92, 150, '#e8b32a']] as const) { b.box(x0, 2.9, 719.5, x1, 3.1, 723, roof); for (let x = x0 + 0.5; x <= x1; x += 9.2) b.box(x, 0, 722.4, x + 0.15, 2.9, 722.55, steel); b.box(x0 + 1, 0.45, 721.6, x1 - 1, 0.55, 722.2, '#c79a5b').cyl(x0 - 1.5, 0, 719, 0.07, 3.4, steel, 0.07, 8).box(x0 - 2.2, 2.6, 718.96, x0 - 0.8, 3.5, 719.04, sign); }
  // Barrier of the car park
  b.box(-1.2, 0, 756, 1.2, 0.2, 760, '#c9cbc4').box(-0.4, 0.2, 756.6, 0.4, 1.3, 757.4, '#e0a92f').box(-0.3, 0.2, 758.6, 0.3, 1.5, 759.4, dark);
  // Kerb of the departures deck
  b.box(-160, 6, 689.4, 160, 6.16, 691.2, '#d9d6cc').box(-190, 6, 703.4, 190, 7, 703.8, '#c3c6c4');
  // Workshop and part store
  { const [x, , z] = REGISTRY.assets.get('WSH-1')!.pos; b.box(x - 13, 0, z - 6, x + 13, 4.6, z + 6, '#8f9a8f').box(x - 13.4, 4.6, z - 6.4, x + 13.4, 5, z + 6.4, '#66716c'); for (const d of [-8, 0, 8]) b.box(x + d - 2.6, 0, z + 6, x + d + 2.6, 3.8, z + 6.12, '#d9dcd6').box(x + d - 2.6, 1.9, z + 6.1, x + d + 2.6, 2, z + 6.16, '#8b9894'); }
  { const [x, , z] = REGISTRY.assets.get('PRT-1')!.pos; b.box(x - 8, 0, z - 6, x + 8, 4.6, z + 6, '#a3917a').box(x - 8.4, 4.6, z - 6.4, x + 8.4, 5, z + 6.4, '#7a6c5b').box(x - 3, 0, z + 6, x + 3, 3.4, z + 6.12, '#d9dcd6'); }
  return b;
}
/** Access road, drop-off, taxis, buses, car park barrier and the technicians. */
export function landsideLayer(): SceneLayer {
  const group = new THREE.Group(), std = () => floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.25 })), paint = painted(std()), still = fixed().mesh(std());
  const cars = new Fleet(carModel(), paint, 260, true), buses = new Fleet(coachModel(), paint, 14, true), vans = new Fleet(vanModel(), paint, 8, true), lamps = new Glows(700, true);
  const man = new Fleet(new Batch().cyl(0, 0, 0, 0.18, 0.85, '#26323c', 0.2, 10).cyl(0, 0.85, 0, 0.27, 0.62, '#f08a24', 0.24, 12).add(new THREE.SphereGeometry(0.14, 12, 10), '#a9785a', 0, 1.62, 0).cyl(0, 1.68, 0, 0.16, 0.1, '#f4f4ee', 0.14, 12).cyl(1, 0, 0.8, 0.16, 0.6, '#ff7a2e', 0.03, 10).cyl(-0.9, 0, 0.9, 0.16, 0.6, '#ff7a2e', 0.03, 10).box(0.5, 0, -0.4, 1, 0.3, -0.1, '#b8382f').geometry(), std(), 8);
  const arm = new THREE.Mesh(new Batch().box(0, 0, -0.06, 6, 0.12, 0.06, '#f2f2ee').box(1, -0.005, -0.065, 2, 0.125, 0.065, '#c2332a').box(3, -0.005, -0.065, 4, 0.125, 0.065, '#c2332a').box(5, -0.005, -0.065, 6, 0.125, 0.065, '#c2332a').geometry(), std()); arm.position.set(0.3, 1.1, 757);
  group.add(still, cars.mesh, buses.mesh, vans.mesh, man.mesh, arm, lamps.points);
  let run = 0, last = -1, next = -1, came = -1e9; const lap = new Array<number>(SLOTS).fill(-1), on = new Array<boolean>(SLOTS).fill(false);
  return {
    group,
    update(f: Frame) {
      const s = f.snap.mods.landside as LandsideState | undefined, mt = f.snap.mods.maint as MaintState | undefined, seen = f.view !== 'under'; group.visible = seen; if (!s || !seen) return;
      const step = last < 0 || Math.abs(f.t - last) > 30 ? 0 : Math.max(0, f.t - last), night = f.day < 0.35, v = Math.max(1.2, (s.speed / 3.6) * 0.75); last = f.t; run += step * v;
      cars.begin(); buses.begin(); vans.begin(); man.begin(); lamps.begin();
      const light = (x: number, y: number, z: number, yaw: number, front: number, back: number) => { if (!night) return; const c = Math.cos(yaw), n = -Math.sin(yaw); for (const q of [-0.6, 0.6]) { lamps.put(null, x + c * front - n * q, y + 0.7, z + n * front + c * q, 1, 0.94, 0.8, 0.9, 1.3); lamps.put(null, x - c * back - n * q, y + 0.8, z - n * back + c * q, 1, 0.12, 0.08, 0.8, 0.8); } };
      // The number of cars on the road follows the flow and the speed.
      const share = Math.min(1, (s.rate / 3600 / v) * (DECK.len / SLOTS) * 0.8);
      for (let i = 0; i < SLOTS; i++) {
        const tr = i % 2 ? DECK : GROUND, d = run + ((i + h01(i) * 0.5) / SLOTS) * tr.len, n = Math.floor(d / tr.len), first = lap[i]! < 0; if (n !== lap[i]) { lap[i] = n; on[i] = h01(i * 7 + n * 31) < share; if (first && h01(i * 3) < share) on[i] = true; } if (!on[i]) continue;
        const [x, y, z, yaw, rz] = tr.pose(d % tr.len); put(x, y, z, yaw, rz);
        if (i % 24 === 0) buses.put(M, COACH, PAINT[7]!); else cars.put(M, h01(i + n) < 0.25 ? TAXI : PAINT[(i * 5 + n) % 8]!, PAINT[7]!); light(x, y, z, yaw, i % 24 ? 2.1 : 5.8, i % 24 ? 2.1 : 5.6);
      }
      // Cars that stop at the terminal, taxis in the rank, cars at the barrier
      for (let i = 0; i < Math.min(LAND.bays, s.kerb.length); i++) { const b = Math.floor(h01(i * 11) * 3) * 0.2; put(-150 + ((i * 17) % LAND.bays) * 6.9 + b, 6, 692.8, Math.PI); cars.put(M, PAINT[(i * 3) % 8]!, PAINT[7]!); }
      for (let i = 0; i < Math.min(20, s.taxi.n); i++) { put(148 - (i % 10) * 6, 0, 714.4 + Math.floor(i / 10) * 2.8, Math.PI); cars.put(M, TAXI, PAINT[7]!); }
      for (let i = 0; i < Math.min(8, s.pq); i++) { put(3, 0, 753 - i * 6, -Math.PI / 2); cars.put(M, PAINT[(i * 3 + 1) % 8]!, PAINT[7]!); }
      const bad = f.snap.faults.some((x) => x.active && x.type === 'barrier_fail') || f.snap.supply['PBG-1']?.on === false; arm.rotation.z += ((!bad && (f.t % 40) < 14 ? 1.35 : 0) - arm.rotation.z) * ease(f.dt * Math.max(1, f.snap.speed), 2);
      if (s.bus.next !== next) { came = next >= 0 && s.bus.next > next && s.bus.next - next < 3 * LAND.busEvery ? next : s.bus.next - LAND.busEvery; next = s.bus.next; }
      // A bus brakes, waits at the stop in the bay and drives away on the lower road.
      for (const at of [came, next]) { const a = f.t - at, w = a < 0 ? -a : Math.max(0, a - 72), far = (w < 9 ? 0.6 * w * w : 48.6 + (w - 9) * 10.8) * Math.sign(a), q = STOP + far; if (q < 0 || q > GROUND.len) continue; const [x, y, z, yaw, rz] = GROUND.pose(q), u = Math.min(1, Math.abs(far) / 44), side = 1 - u * u * (3 - 2 * u); put(x, y, z + 10.4 * side, yaw - Math.sign(far) * Math.atan((10.4 * 6 * u * (1 - u)) / 44), rz); buses.put(M, COACH, PAINT[7]!); light(x, y, z + 10.4 * side, yaw, 5.8, 5.6); }
      // Technicians: a van outside, a person at the machine
      for (const w of mt?.wo ?? []) if (w.tech && ['isolate', 'work', 'test'].includes(w.st)) { const a = REGISTRY.assets.get(w.asset); if (!a) continue; const l = a.level ?? 'EXT', [sx, , sz] = a.size ?? [1, 1, 1]; if (l === 'EXT') { put(a.pos[0] + sx / 2 + 4.5, 0, a.pos[2], Math.PI / 2); vans.put(M, TAXI, PAINT[7]!); } if (l === 'EXT' || f.view === 'xray' || (f.view === 'inside' && f.level === l) || (f.inner && f.view !== 'inside')) { put(a.pos[0] + sx / 2 + 1.1, l === 'EXT' ? 0 : LEVELS[l as Level] ?? a.pos[1], a.pos[2] + Math.min(1, sz / 4), Math.PI / 2); man.put(M); } }
      for (const x of [cars, buses, vans, man]) x.end(); lamps.end(innerHeight * 1.2);
    },
  };
}
