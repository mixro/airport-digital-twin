import * as THREE from 'three';
import type { HvacState } from '@/engine/systems/hvac';
import type { ItState } from '@/engine/systems/it';
import type { LiftsState } from '@/engine/systems/lifts';
import type { SecurityState } from '@/engine/systems/security';
import type { UtilityState } from '@/engine/systems/utility';
import type { EnergyState } from '@/engine/systems/energy';
import { AIR_ZONES, CHILLERS, CRACS } from '@/seed/hvac';
import { APPS, HOSTS } from '@/seed/it';
import { LIFT_DEFS } from '@/seed/lifts';
import { CAMERAS, DOORS, PATROLS, VGATES } from '@/seed/security';
import { REGISTRY } from '@/seed/registry';
import { ESCALATORS, LEVELS, WALKS, type Level } from '@/seed/site';
import { t } from '@/i18n';
import { Batch } from './batch';
import { floodlit } from './flood';
import { RESCUE_MODELS, VEHICLE_MODELS } from './models/vehicles';
import { Fleet, painted } from './models/shape';
import { Glows } from './traffic';
import { ease, History, turn as angle } from './smooth';
import type { Frame, Item, SceneLayer } from './world';

type Place = Level | 'EXT';
const pos = (id: string) => REGISTRY.assets.get(id)!.pos, frac = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), C2 = new THREE.Color();
const put = (x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz));
const SLOPE = 0.463, STEPS = 34, TREADS = 90;
const steel = '#aab4b8', dark = '#343f45', pale = '#dfe4e3', blue = '#3f7391', copper = '#9a6a48';

/** A pump: motor, housing and base. */
const pump = (b: Batch, id: string, color = blue) => { const [x, y, z] = pos(id); b.box(x - 0.55, y, z - 1.1, x + 0.55, y + 0.25, z + 1.1, dark).add(new THREE.CylinderGeometry(0.38, 0.38, 1.2, 16), color, x, y + 0.75, z - 0.45, 0, Math.PI / 2).add(new THREE.CylinderGeometry(0.52, 0.52, 0.45, 18), steel, x, y + 0.75, z + 0.5, 0, Math.PI / 2).cyl(x, y + 1, z + 0.5, 0.16, 1.1, steel, 0.16, 10); };
/** Everything that does not move, one mesh for each level. */
function fixed(): Record<Place, Batch> {
  const L: Record<Place, Batch> = { EXT: new Batch(), B1: new Batch(), L0: new Batch(), L1: new Batch(), L2: new Batch(), RF: new Batch() }, e = L.EXT, b1 = L.B1, rf = L.RF;
  // Energy centre: chillers, pumps and the pipes above them
  CHILLERS.forEach((id, i) => {
    const [x, , z] = pos(id); e.box(x - 1.7, 0, z - 3.6, x + 1.7, 0.3, z + 3.6, dark); for (const dx of [-0.75, 0.75]) e.add(new THREE.CylinderGeometry(0.72, 0.72, 6.4, 22), dx < 0 ? '#3f7391' : '#8f6b4c', x + dx, 1.1, z, 0, Math.PI / 2); e.add(new THREE.CylinderGeometry(0.62, 0.62, 2.6, 20), pale, x, 2.4, z - 0.6, 0, Math.PI / 2).box(x - 1.2, 1.9, z + 2, x + 1.2, 3, z + 2.5, '#e9ecea').box(x - 0.6, 2.2, z + 2.5, x + 0.6, 2.8, z + 2.55, '#1f3d49');
    pump(e, `CHWP-${i + 1}`); pump(e, `CWP-${i + 1}`, '#9a5b3a'); e.cyl(x - 1.6, 1.8, 658.6, 0.16, 5, '#3f7391', 0.16, 10).cyl(x + 1.6, 1.8, 658.6, 0.16, 10.8, '#9a5b3a', 0.16, 10);
    const [cx, cy, cz] = pos(`CT-${i + 1}`); rf.box(cx - 4, cy, cz - 4.5, cx + 4, cy + 0.6, cz + 4.5, '#7e8b90').box(cx - 4, cy + 2, cz - 4.5, cx + 4, cy + 4.6, cz + 4.5, '#c3ccca'); for (const s of [-1, 1]) { for (let k = 0; k < 5; k++) rf.box(cx - 4, cy + 0.7 + k * 0.27, cz + s * 4.4 - 0.1, cx + 4, cy + 0.8 + k * 0.27, cz + s * 4.4 + 0.1, '#97a5a8'); for (const q of [-1, 1]) rf.box(cx + s * 3.9 - 0.1, cy + 0.6, cz + q * 4.4 - 0.1, cx + s * 3.9 + 0.1, cy + 2, cz + q * 4.4 + 0.1, '#7e8b90'); }
    rf.add(new THREE.CylinderGeometry(3.2, 3.5, 1.2, 32, 1, true), '#aebbbb', cx, cy + 5.2, cz);
  });
  for (const [z, c] of [[659.5, '#3f7391'], [661, '#9a5b3a']] as const) e.add(new THREE.CylinderGeometry(0.3, 0.3, 50, 14), c, 308, 6.8, z, 0, 0, Math.PI / 2);
  // Air handling units on the roofs, one in the basement
  for (const d of AIR_ZONES) { const [x, y, z] = d.pos, b = d.level === 'B1' ? b1 : rf; b.box(x - 6, y, z - 2, x + 6, y + 0.35, z + 2, dark).box(x - 6, y + 0.35, z - 2, x + 2.2, y + 3.2, z + 2, pale).box(x + 2.2, y + 0.35, z - 1.6, x + 6, y + 2.6, z + 1.6, '#c4cecd'); for (const k of [-4, -2, 0]) b.box(x + k - 0.03, y + 0.4, z - 2.04, x + k + 0.03, y + 3.15, z + 2.04, '#8d9a9c'); for (let k = 0; k < 7; k++) b.box(x - 6.08, y + 0.7 + k * 0.32, z - 1.7, x - 6, y + 0.88 + k * 0.32, z + 1.7, '#76868a'); if (d.level !== 'B1') b.box(x + 4, y, z - 1, x + 5.6, y + 0.5, z + 1, steel); }
  // Water
  for (const id of ['WT-1', 'WT-2']) { const [x, , z] = pos(id); e.cyl(x, 0, z, 5.3, 7.6, '#d3dbdc', 5.3, 36).cyl(x, 7.6, z, 5.4, 0.9, '#bcc7c9', 0.8, 36).box(x - 5.55, 0.3, z - 0.35, x - 5.3, 7.4, z + 0.35, '#22343c'); }
  for (const id of ['P-W1', 'P-W2', 'P-W3']) pump(e, id); e.box(358.4, 0, 665, 362, 0.1, 678.5, '#a7aaa3').add(new THREE.CylinderGeometry(0.2, 0.2, 14, 12), '#3f7391', 361.4, 1.6, 672, 0, Math.PI / 2);
  { const [x, , z] = pos('WIN-1'); e.box(x - 2.5, 0, z - 1.5, x + 2.5, 0.2, z + 1.5, '#a7aaa3').add(new THREE.CylinderGeometry(0.3, 0.3, 4.6, 14), '#3f7391', x, 1, z, 0, 0, Math.PI / 2).cyl(x - 0.8, 1.1, z, 0.35, 0.6, '#c2553f', 0.35, 14).box(x + 0.5, 0.7, z - 0.35, x + 1.2, 1.7, z + 0.35, pale); }
  { const [x, y, z] = pos('HWT-1'); b1.cyl(x, y, z, 1.3, 3.4, pale, 1.3, 24).cyl(x, y + 3.4, z, 1.3, 0.4, steel, 0.5, 24).cyl(x + 1.9, y, z, 0.12, 3, copper, 0.12, 8); }
  { const [x, , z] = pos('SPS-1'); e.box(x - 3, 0, z - 2.5, x + 3, 0.35, z + 2.5, '#a7aaa3').box(x - 2.6, 0.35, z + 0.8, x - 0.4, 0.42, z + 2, '#6f7c82').box(x + 0.4, 0.35, z + 0.8, x + 2.6, 0.42, z + 2, '#6f7c82'); for (const id of ['P-S1', 'P-S2']) { const p = pos(id); e.cyl(p[0], 0.35, p[2] - 0.8, 0.35, 1.1, '#6e5a3c', 0.35, 16).cyl(p[0], 1.45, p[2] - 0.8, 0.42, 0.12, dark, 0.42, 16); } }
  for (const id of ['BL-1', 'BL-2']) { const [x, , z] = pos(id); e.box(x - 1.5, 0, z - 1.2, x + 1.5, 1.9, z + 1.2, '#6c8f86').box(x - 1.3, 1.9, z - 0.5, x - 0.7, 2.6, z + 0.5, steel); } pump(e, 'IRR-1', '#4d8a55');
  { const [x, , z] = pos('AWS-1'); e.box(x - 4.5, 0, z - 3, x + 4.5, 0.15, z + 3, '#a7aaa3').add(new THREE.CylinderGeometry(1.4, 1.4, 5.5, 22), '#7a6a8c', x - 0.6, 1.9, z - 0.8, 0, 0, Math.PI / 2).box(x + 3, 0.15, z - 1, x + 4, 1.9, z + 1, pale).cyl(x + 3.5, 0.15, z + 1.8, 0.12, 1.4, '#6a4b9a', 0.12, 8); }
  (['SWC-1', 'SWC-2'] as const).forEach((id, i) => { const [x, , z] = pos(id), c = i ? '#8a4a3c' : '#3f7a58'; e.box(x - 3.5, 0.3, z - 1.3, x + 1.6, 2.7, z + 1.3, c).box(x + 1.6, 0, z - 1.3, x + 3.5, 2, z + 1.3, dark); for (let k = 0; k < 6; k++) e.box(x - 3.3 + k * 0.85, 0.4, z - 1.36, x - 3.2 + k * 0.85, 2.6, z + 1.36, '#2a3a35'); });
  // Server room
  for (const id of [...HOSTS, 'SAN-1', 'SW-C1', 'SW-C2', 'NTP-1', 'WLC-1', 'TEL-1', ...APPS.map((a) => a.id), 'ACS-1']) { const a = REGISTRY.assets.get(id)!, [x, y, z] = a.pos, [w, h, d] = a.size!; b1.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, '#262f34').box(x - w / 2 + 0.05, y + 0.1, z + d / 2, x + w / 2 - 0.05, y + h - 0.1, z + d / 2 + 0.03, '#39464d'); for (let k = 1; k < 7; k++) b1.box(x - w / 2 + 0.08, y + (k * h) / 7, z + d / 2 + 0.03, x + w / 2 - 0.08, y + (k * h) / 7 + 0.03, z + d / 2 + 0.05, '#5d6d75'); }
  for (const c of CRACS) { const [x, y, z] = pos(c.id); b1.box(x - 1.3, y, z - 0.45, x + 1.3, y + 2, z + 0.45, c.dx ? '#d9b98a' : pale).box(x - 1.1, y + 0.2, z - 0.5, x + 1.1, y + 0.8, z - 0.45, '#5b6a70'); }
  // Security: doors, gates, cameras
  for (const d of DOORS) { const [x, y, z] = d.pos, b = L[(d.level === 'EXT' ? 'EXT' : d.level) as Place]; b.box(x - 0.8, y, z - 0.12, x - 0.65, y + 2.4, z + 0.12, dark).box(x + 0.65, y, z - 0.12, x + 0.8, y + 2.4, z + 0.12, dark).box(x - 0.8, y + 2.3, z - 0.12, x + 0.8, y + 2.45, z + 0.12, dark).box(x + 0.9, y + 1, z + 0.02, x + 1.05, y + 1.3, z + 0.14, '#4bb0c9'); }
  for (const g of VGATES) { const { x, z } = g; e.box(x - 9.5, 0, z - 2.5, x - 6, 3.1, z + 2.5, '#e3e6e2').box(x - 9.6, 1.1, z - 1.9, x - 5.95, 2.4, z + 1.9, '#29414c').box(x - 10, 3.1, z - 3, x + 6, 3.45, z + 3, '#2f6f86').box(x + 5.3, 0, z - 0.3, x + 5.8, 3.1, z + 0.3, steel); for (const s of [-1, 1]) e.box(x - 5.6, 0, z + s * 5.4 - 0.3, x - 5, 1.05, z + s * 5.4 + 0.3, '#d9ab35'); }
  for (const c of CAMERAS) { const [x, y, z] = c.pos, b = L[c.level as Place]; b.box(x - 0.16, y - 0.14, z - 0.35, x + 0.16, y + 0.14, z + 0.35, '#f1f4f4').box(x - 0.1, y - 0.09, z - 0.38, x + 0.1, y + 0.09, z - 0.35, '#10181c'); if (c.level === 'EXT' && c.view !== 'apron') b.cyl(x, 0, z, 0.1, y, steel, 0.08, 8); }
  // Charging points, daylight sensor
  { const [x, , z] = pos('EVC-1'); for (let i = 0; i < 13; i++) e.box(x - 15 + i * 2.5, 0, z - 0.25, x - 14.6 + i * 2.5, 1.5, z + 0.25, '#e9ecea').box(x - 14.98 + i * 2.5, 0.9, z + 0.25, x - 14.62 + i * 2.5, 1.35, z + 0.28, '#1f8f6a'); e.box(x - 15.5, 0, z - 0.6, x + 16, 0.12, z + 0.6, '#d9ab35'); }
  { const [x, , z] = pos('LUX-1'); rf.cyl(x, 20.4, z, 0.06, 1.2, steel, 0.06, 8).cyl(x, 21.6, z, 0.22, 0.2, '#f4f1dc', 0.1, 14); }
  return L;
}

/** Cooling, water, lifts, servers, security and charging equipment. Moving parts follow the engine state. */
export function servicesLayer(): SceneLayer {
  const group = new THREE.Group(), std = () => floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide })), mats = std(), F = fixed();
  const base = Object.fromEntries((Object.keys(F) as Place[]).map((k) => { const m = F[k].mesh(mats, { cast: k === 'EXT' || k === 'RF' }); group.add(m); return [k, m]; })) as Record<Place, THREE.Mesh>;
  const inst = (g: THREE.BufferGeometry, n: number, o: THREE.MeshStandardMaterialParameters = {}) => { const m = new THREE.InstancedMesh(g, floodlit(new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2, ...o })), n); m.frustumCulled = false; m.receiveShadow = true; group.add(m); return m; }, box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const blade = new Batch(); for (let i = 0; i < 4; i++) blade.add(box(2.7, 0.08, 0.6), '#4b5a60', Math.cos((i * Math.PI) / 2) * 1.6, 0, Math.sin((i * Math.PI) / 2) * 1.6, (-i * Math.PI) / 2, 0.35); blade.cyl(0, -0.2, 0, 0.4, 0.5, '#2f3b40');
  const fans = new THREE.InstancedMesh(blade.geometry(), std(), 5); fans.frustumCulled = false; group.add(fans);
  const cars = inst(box(2.5, 2.7, 2.6), 6, { transparent: true, opacity: 0.45, depthWrite: false }), floorsM = inst(box(2.5, 0.14, 2.6), 12, { color: '#46545b' }), doors = inst(box(1.1, 2.2, 0.06), 12, { color: '#c9d3d6', metalness: 0.6, roughness: 0.3 });
  const steps = inst(box(1.1, 0.2, 0.36), ESCALATORS.length * STEPS), treads = inst(box(1.3, 0.03, 0.12), WALKS.length * TREADS), leafs = inst(box(1.3, 2.25, 0.07).translate(0.65, 1.12, 0), DOORS.length), arms = inst(box(9.6, 0.14, 0.14).translate(4.8, 0, 0), 4), gauge = inst(box(0.12, 1, 0.5).translate(0, 0.5, 0), 2, { color: '#338ced' }), lids = inst(box(0.5, 0.25, 0.06), 5 + 7);
  const water = new THREE.InstancedMesh(new THREE.CircleGeometry(10.6, 36).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ roughness: 0.08, metalness: 0.3 }), 3), bridge = inst(box(21, 0.18, 0.7), 3, { color: '#8c979b' }); water.frustumCulled = false; group.add(water);
  const steam = new Glows(420, false), led = new Glows(420, true); group.add(steam.points, led.points);
  const cm = RESCUE_MODELS.security(), paint = painted(std()), patrol = new Fleet(cm.geo, paint, 3, true), vm = VEHICLE_MODELS.catering!(), queue = new Fleet(vm.geo, paint, 16, true); group.add(patrol.mesh, queue.mesh);
  const officer = new THREE.Mesh(new Batch().cyl(0, 0, 0, 0.18, 0.85, '#26323c', 0.2, 10).cyl(0, 0.85, 0, 0.27, 0.62, '#d7e04a', 0.24, 12).add(new THREE.SphereGeometry(0.14, 12, 10), '#a9785a', 0, 1.62, 0).cyl(0, 1.68, 0, 0.16, 0.1, '#1d2830', 0.14, 12).geometry(), std()); group.add(officer);
  const bag = new THREE.Mesh(new Batch().box(-0.3, 0.05, -0.18, 0.3, 0.75, 0.18, '#8c3d33').box(-0.08, 0.75, -0.04, 0.08, 1.05, 0.04, dark).geometry(), std()), ring = new THREE.Mesh(new THREE.TorusGeometry(9, 0.07, 6, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff5a48' })); group.add(bag, ring);
  const lifts = new History<string>(), walks = new History<string>(), leaf: number[] = [], phase: Record<string, number> = {}, spin = [0, 0, 0, 0, 0], arm: number[] = [0, 0], heads = new Map<string, [number, number, number]>(); let items: Item[] = [], turn = 0;
  const hide = (m: THREE.InstancedMesh, i: number) => { m.setMatrixAt(i, M.makeScale(0, 0, 0)); };
  return {
    group, items: () => items,
    update(f: Frame) {
      const mods = f.snap.mods, hv = mods.hvac as HvacState | undefined, it = mods.it as ItState | undefined, lf = mods.lifts as LiftsState | undefined, se = mods.security as SecurityState | undefined, ut = mods.utility as UtilityState | undefined, en = mods.energy as EnergyState | undefined; if (!hv || !it || !lf || !se || !ut || !en) return;
      const deep = f.view === 'xray' || f.view === 'under', inside = f.view === 'inside', out = !inside && f.view !== 'under', see = (l: Place) => (l === 'EXT' ? !inside : l === 'RF' ? out : deep || (inside ? f.level === l : f.inner)), T = performance.now() / 1000, dt = f.dt * Math.min(20, f.snap.speed);
      for (const k of Object.keys(base) as Place[]) base[k].visible = see(k); items = [];
      const wx = mods.weather as { rh: number }, vx = f.wind.x, vz = f.wind.z, night = 1 - f.day;
      steam.begin(); led.begin();
      // Cooling towers: fans and white vapour
      fans.visible = out; CHILLERS.forEach((id, i) => { const c = hv.ch[id]!, on = c.st === 'run' || c.st === 'start', [x, cy, z] = pos(`CT-${i + 1}`); if (on) spin[i]! += dt * 7; fans.setMatrixAt(i, put(x, cy + 5.4, z, spin[i]!)); if (on && out) for (let k = 0; k < 46; k++) { const age = (((f.calm * 0.8 + k * 0.16 + frac(i + k)) % 7) + 7) % 7, d = 0.14 + 0.24 * (wx.rh / 100) * (0.4 + (0.6 * c.q) / 3500); steam.put(null, x + vx * age * 0.8 + (frac(k * 3.1) - 0.5) * 4, cy + 6 + age * (2.9 - age * 0.14), z + vz * age * 0.8 + (frac(k * 7.7) - 0.5) * 4, 0.93, 0.95, 0.97, d * Math.min(1, age * 2) * (1 - age / 7), 2.4 + age * 1.5); } }); fans.instanceMatrix.needsUpdate = true;
      // Lamps on the chillers and air handling units
      CHILLERS.forEach((id, i) => { const [x, , z] = pos(id), st = hv.ch[id]!.st; lids.setMatrixAt(i, inside ? M.makeScale(0, 0, 0) : put(x, 2.85, z + 2.56, 0, 0, 0, 2)); lids.setColorAt(i, C.set(st === 'run' ? '#57d38c' : st === 'trip' ? '#ff5a48' : st === 'off' ? '#5b666b' : '#ffc34a')); });
      AIR_ZONES.forEach((d, i) => { const z = hv.z[d.id]!; if (see(d.level === 'B1' ? 'B1' : 'RF')) lids.setMatrixAt(5 + i, put(d.pos[0] + 1.6, d.pos[1] + 2.6, d.pos[2] + 2.05)); else hide(lids, 5 + i); lids.setColorAt(5 + i, C.set(z.fan > 5 ? '#57d38c' : '#ff5a48')); }); lids.instanceMatrix.needsUpdate = lids.instanceColor!.needsUpdate = true;
      // Lifts and patrols: the place at the time of this picture, between two snapshots
      lifts.push(f.snap.t, () => Object.fromEntries(LIFT_DEFS.flatMap((d) => [[d.id, lf.l[d.id]!.y], [`${d.id}/d`, lf.l[d.id]!.door]])));
      walks.push(f.snap.t, () => Object.fromEntries(PATROLS.flatMap((d) => [[`${d.id}/x`, se.p[d.id]!.x], [`${d.id}/z`, se.p[d.id]!.z]])));
      LIFT_DEFS.forEach((d, i) => {
        const l = lf.l[d.id]!, Y = lifts.at(d.id, f.t), show = deep || (f.inner && !inside) || (inside && Math.abs(Y - (LEVELS[f.level] ?? 0)) < 4.5), open = lifts.at(`${d.id}/d`, f.t) * 0.9; C.set(l.st === 'stuck' ? '#ff5a48' : l.st === 'recall' ? '#ffb02e' : l.st === 'off' ? '#4b5358' : '#8fd0e0');
        cars.setColorAt(i, C); if (!show) { hide(cars, i); for (const k of [0, 1]) { hide(floorsM, i * 2 + k); hide(doors, i * 2 + k); } return; } cars.setMatrixAt(i, put(d.x, Y + 1.4, d.z)); floorsM.setMatrixAt(i * 2, put(d.x, Y + 0.07, d.z)); floorsM.setMatrixAt(i * 2 + 1, put(d.x, Y + 2.75, d.z)); for (const k of [0, 1]) doors.setMatrixAt(i * 2 + k, put(d.x + (k ? 1 : -1) * (0.55 + open), Y + 1.2, d.z + 1.38)); items.push({ id: d.id, label: '', x: d.x, y: Y, z: d.z, yaw: 0, size: [2.6, 2.8, 2.8], minor: true, quiet: true });
      }); for (const m of [cars, floorsM, doors]) m.instanceMatrix.needsUpdate = true; cars.instanceColor!.needsUpdate = true;
      // Escalators and moving walks
      ESCALATORS.forEach((e, i) => { const m = lf.m[e.id]!, up = m.dir === 'up', a = LEVELS[e.from], c = LEVELS[e.to], lo = Math.min(a, c), th = Math.sign(c - a) * SLOPE, show = deep || (f.inner && !inside) || (inside && (f.level === e.from || f.level === e.to)); phase[e.id] = (phase[e.id] ?? 0) + m.v * dt * (up ? 1 : -1); for (let k = 0; k < STEPS; k++) { const n = i * STEPS + k; if (!show) { hide(steps, n); continue; } const q = (((k * 0.4 + phase[e.id]!) % 13.6) + 13.6) % 13.6 - 6.8, z = e.z - Math.sign(th) * q * Math.cos(SLOPE); steps.setMatrixAt(n, put(e.x, lo + 3.02 + q * Math.sin(SLOPE), z)); steps.setColorAt(n, C.set(m.v < 0.02 ? '#a65a4e' : k % 2 ? '#9aa6ab' : '#7e8b90')); } });
      WALKS.forEach((w, i) => { const m = lf.m[w.id]!, show = deep || (inside && f.level === 'L1') || (f.inner && !inside), len = w.z1 - w.z0, gap = len / TREADS; phase[w.id] = (phase[w.id] ?? 0) + m.v * dt * (m.dir === 'north' ? -1 : 1); for (let k = 0; k < TREADS; k++) { const n = i * TREADS + k; if (!show) { hide(treads, n); continue; } treads.setMatrixAt(n, put(w.x, LEVELS.L1 + 0.08, w.z0 + ((((k * gap + phase[w.id]!) % len) + len) % len))); treads.setColorAt(n, C.set(m.v < 0.02 ? '#a65a4e' : '#c9d3d6')); } });
      for (const m of [steps, treads]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      // Water: tank gauges, treatment basins with air bubbles
      for (const [i, id] of (['WT-1', 'WT-2'] as const).entries()) { const [x, , z] = pos(id); if (inside) hide(gauge, i); else gauge.setMatrixAt(i, put(x - 5.6, 0.4, z, 0, 0, 0, 1, Math.max(0.05, (ut.tank / 1200) * 6.9), 1)); } gauge.instanceMatrix.needsUpdate = true;
      water.visible = bridge.visible = out; const run = ut.pumps['BL-1']!.on || ut.pumps['BL-2']!.on; if (run) turn += dt * 0.05; [-745, -715, -685].forEach((x, i) => { water.setMatrixAt(i, put(x, 2.64, 540)); water.setColorAt(i, C.set(i === 2 ? '#6b5a3a' : '#5d6b4a').lerp(C2.set('#3f7f86'), (ut.qual / 100) * (i === 0 ? 0.9 : i === 1 ? 0.5 : 0.1))); bridge.setMatrixAt(i, put(x, 2.95, 540, turn + i)); if (run && out && i > 0) for (let k = 0; k < 26; k++) { const r = 10 * Math.sqrt(frac(k * 1.7 + i)), a = frac(k * 5.3 + i) * 6.28, age = (T * 0.9 + frac(k)) % 1; steam.put(null, x + Math.cos(a) * r, 2.75, 540 + Math.sin(a) * r, 0.9, 0.93, 0.9, 0.35 * (1 - age), 0.4 + age * 1.1); } }); water.instanceMatrix.needsUpdate = water.instanceColor!.needsUpdate = bridge.instanceMatrix.needsUpdate = true;
      // Servers blink
      if (see('B1')) for (const id of [...HOSTS, 'SAN-1', 'SW-C1', 'SW-C2', ...APPS.map((a) => a.id), 'NTP-1', 'WLC-1', 'TEL-1', 'ACS-1']) { const a = REGISTRY.assets.get(id)!, [x, cy, z] = a.pos, [w, h, d] = a.size!, up = f.snap.supply[id]?.on !== false && (it.host[id]?.up ?? it.sw[id]?.up ?? (it.app[id] ? it.app[id]!.st === 'up' : true)); for (let k = 0; k < 10; k++) { if (up && frac(k + Math.floor(T * 3 + k * 0.37) + x) < 0.35) continue; led.put(null, x - w / 2 + 0.15 + frac(k * 2.3) * (w - 0.3), cy + 0.25 + (k % 6) * (h / 7) + 0.1, z + d / 2 + 0.08, up ? 0.3 : 1, up ? 1 : 0.25, up ? 0.55 : 0.2, 0.9, 0.16); } }
      // Doors, vehicle gates and their queues
      DOORS.forEach((d, i) => { const D = se.doors[d.id]!, [x, cy, z] = d.pos; leafs.setColorAt(i, C.set(Object.values(se.calls).some((c) => c.place === d.id) ? '#e0584a' : '#5b7f8f')); if (see(d.level as Place)) leafs.setMatrixAt(i, put(x - 0.65, cy, z, (leaf[i] = (leaf[i] ?? 0) + ((D.open > 0 ? 1.25 : 0) - (leaf[i] ?? 0)) * ease(f.dt, 5)))); else hide(leafs, i); }); leafs.instanceMatrix.needsUpdate = leafs.instanceColor!.needsUpdate = true;
      queue.begin(); arms.visible = out; VGATES.forEach((g, i) => { const G = se.gate[g.id]!, left = G.busy - f.t, open = left > 0 && left < 9 ? 1 : 0; arm[i]! += (open - arm[i]!) * Math.min(1, f.dt * 3); for (const s of [0, 1]) { arms.setMatrixAt(i * 2 + s, put(g.x - 5.3, 1.05, g.z + (s ? 5.4 : -5.4), 0, 0, arm[i]! * 1.35)); arms.setColorAt(i * 2 + s, C.set('#e8584a')); } if (out) for (let k = 0; k < Math.min(7, G.q.length + (left > 0 ? 1 : 0)); k++) { const s = frac(k * 3.3 + g.x); queue.put(put(g.x - 1.6, 0, g.z + (left > 0 ? 1.5 : 9) + k * 11.5, Math.PI / 2), C.set(['#e9eced', '#c9d6d2', '#dfd3b4'][Math.floor(s * 3)]!), C2.set('#2f7d8c')); } }); arms.instanceMatrix.needsUpdate = true; arms.instanceColor!.needsUpdate = true; queue.end();
      patrol.begin(); PATROLS.forEach((d) => {
        const p = se.p[d.id]!, h = heads.get(d.id) ?? [p.x, p.z, 0], nx = walks.at(`${d.id}/x`, f.t), nz = walks.at(`${d.id}/z`, f.t), dx = nx - h[0], dz = nz - h[1]; if (Math.hypot(dx, dz) > 0.01 * Math.max(1, f.snap.speed)) h[2] += angle(h[2], Math.atan2(-dz, dx)) * ease(f.dt * Math.max(1, Math.min(10, f.snap.speed)), 3); heads.set(d.id, [nx, nz, h[2]]); const c = p.call ? se.calls[p.call] : undefined, level = c ? pos(c.place)[1] : LEVELS.L1;
        if (d.v < 5) { officer.visible = f.inner && (!inside || Math.abs((LEVELS[f.level] ?? 0) - level) < 1); officer.position.set(nx, level, nz); if (officer.visible) items.push({ id: d.id, label: t(`team.${d.id}`), x: nx, y: level, z: nz, yaw: 0, size: [0.8, 1.9, 0.8], quiet: !c }); return; }
        if (!out) return; C.set('#e9eced'); C2.set('#2f6f9f'); patrol.put(put(nx, 0, nz, h[2]), C, C2); const me = M.clone(); items.push({ id: d.id, label: t(`team.${d.id}`), x: nx, y: 0, z: nz, yaw: h[2], size: cm.size, quiet: !c }); if (c) for (const s of [1, -1]) if ((T * 2.6 + (s > 0 ? 0.5 : 0)) % 1 < 0.45) led.put(me, cm.beacon[0], cm.beacon[1], s * cm.beacon[2], 0.25, 0.5, 1, 1.4, 2.4);
        if (night > 0.3) for (const s of [1, -1]) led.put(me, cm.front, 1, s * 0.8, 1, 0.96, 0.85, 1, 1.5);
      }); patrol.end();
      const item = Object.values(se.calls).find((c) => c.kind === 'item'); bag.visible = ring.visible = !!item && see('L1'); if (item) { const [x, cy, z] = pos(item.place); bag.position.set(x + 7, cy, z); ring.position.set(x + 7, cy + 0.9, z); ring.visible &&= !!item.shut; }
      for (const c of Object.values(se.calls)) if (c.kind === 'fence' && out && (T * 1.6) % 1 < 0.6) { const [x, , z] = pos(c.place); for (const k of [-120, -60, 0, 60, 120]) led.put(null, x + k, 2.7, z, 1, 0.25, 0.15, 1.2, 3); }
      if (out && en.use.charging > 5) { const [x, , z] = pos('EVC-1'); for (let i = 0; i < 13; i++) led.put(null, x - 14.8 + i * 2.5, 1.25, z + 0.35, 0.2, 1, 0.5, 0.8, 0.5); }
      steam.end(innerHeight * 1.2); led.end(innerHeight * 1.2);
    },
  };
}
