import * as THREE from 'three';
import type { FireState } from '@/engine/systems/fire';
import type { FuelState } from '@/engine/systems/fuel';
import type { RescueState } from '@/engine/systems/rescue';
import type { WaterState } from '@/engine/systems/water';
import { getPath, poseAt } from '@/engine/motion';
import { TYPES } from '@/seed/fleet';
import { FIRE_ZONES } from '@/seed/fire';
import { FUEL_PUMPS, PITS, SECTIONS, VALVES } from '@/seed/fuel';
import { UNITS } from '@/seed/rescue';
import { REGISTRY } from '@/seed/registry';
import { LEVELS, TAXI_EDGE, TAXI_NODE } from '@/seed/site';
import { DRAIN, DRAIN_PUMPS } from '@/seed/water';
import { nameOf } from '@/app/components/ui';
import { Batch } from './batch';
import { floodlit } from './flood';
import { buildAircraft } from './models/aircraft';
import { RESCUE_MODELS, VEHICLE_MODELS } from './models/vehicles';
import { Fleet, painted } from './models/shape';
import { Glows } from './traffic';
import { cutCount, ease, Slides } from './smooth';
import type { Item, SceneLayer } from './world';

const pos = (id: string) => REGISTRY.assets.get(id)!.pos, frac = (n: number) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color(), C2 = new THREE.Color();
const put = (x: number, y: number, z: number, yaw = 0, sx = 1, sy = 1, sz = 1) => M.compose(V.set(x, y, z), Q.setFromAxisAngle(UP, yaw), S.set(sx, sy, sz));

/** Pumps, filters, pits, drains and the fire water tank. They never move, so they are one mesh. */
function fixed(): THREE.BufferGeometry {
  const b = new Batch(), steel = '#aab4b8', dark = '#3d474c', yellow = '#d9ab35', pipe = '#7f8d94', con = '#a7aaa3';
  b.box(-968, 0, 508, -930, 0.18, 516.5, con);
  for (const id of FUEL_PUMPS) { const [x, , z] = pos(id); b.box(x - 1.4, 0.18, z - 0.8, x + 1.4, 0.4, z + 0.8, dark).add(new THREE.CylinderGeometry(0.42, 0.42, 1.5, 18), '#3f7391', x - 0.55, 1, z, 0, 0, Math.PI / 2).add(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 20), steel, x + 0.75, 1, z, 0, 0, Math.PI / 2).cyl(x + 0.75, 1.4, z, 0.16, 1, pipe); }
  b.add(new THREE.CylinderGeometry(0.18, 0.18, 34, 12), pipe, -949, 2.45, 512, 0, 0, Math.PI / 2);
  for (const id of ['FF-1', 'FF-2']) { const [x, , z] = pos(id); b.cyl(x, 0.5, z, 0.85, 2.3, '#e3e6e2').cyl(x, 2.8, z, 0.85, 0.4, '#e3e6e2', 0.3).cyl(x, 0.18, z, 0.5, 0.4, dark); }
  b.box(-914, 0, 518.5, -896, 0.12, 533.5, con); for (const x of [-913, -897]) for (const z of [519.5, 532.5]) b.box(x - 0.2, 0, z - 0.2, x + 0.2, 5.6, z + 0.2, steel); b.box(-914.5, 5.6, 518, -895.5, 6, 534, '#e8ebe9').box(-914.6, 5.7, 517.9, -895.4, 5.95, 518.1, yellow);
  for (const z of [526, 526.8]) b.box(-908 + (z - 526) * 4, 0.1, 525.4, -907 + (z - 526) * 4, 1.7, 526.4, '#c4cbc9');
  for (const p of PITS) { const [x, , z] = pos(`PIT-${p.id}`); b.cyl(x, 0.02, z, 1, 0.05, yellow, 1, 24).cyl(x, 0.05, z, 0.62, 0.05, dark, 0.62, 20); }
  for (const v of VALVES) b.cyl(v.pos[0], 0.02, v.pos[1], 0.9, 0.06, '#8d979c', 0.9, 20);
  { const [x, , z] = pos('SMP-1'); b.box(x - 8, 0, z - 5, x + 8, 0.35, z + 5, con); for (const id of DRAIN_PUMPS) { const [px] = pos(id); b.cyl(px, 0.35, z, 0.5, 1.4, '#3f7391').cyl(px, 1.75, z, 0.6, 0.15, dark).add(new THREE.CylinderGeometry(0.25, 0.25, 3.4, 12), pipe, px, 0.8, z + 2, 0, Math.PI / 2); } b.box(x + 5.6, 0.35, z - 3, x + 7.2, 2.2, z - 1.6, '#c4cbc9'); }
  { const [x, , z] = pos('OS-1'); b.box(x - 9, 0, z - 4.5, x + 9, 0.9, z + 4.5, con); for (const k of [-6, -2, 2, 6]) b.box(x + k - 1.4, 0.9, z - 3.4, x + k + 1.4, 1, z + 3.4, '#6f7c82'); b.cyl(x + 11, 0, z, 1.1, 2.4, '#c8a03c'); }
  { const [x, , z] = pos('GV-1'); b.box(x - 0.8, 0, z - 3, x + 0.8, 1.2, z - 2, con).box(x - 0.8, 0, z + 2, x + 0.8, 1.2, z + 3, con).box(x - 0.2, 0, z - 2.2, x + 0.2, 3.4, z - 1.9, dark).box(x - 0.2, 0, z + 1.9, x + 0.2, 3.4, z + 2.2, dark).box(x - 0.3, 3.3, z - 2.2, x + 0.3, 3.7, z + 2.2, dark); }
  { const [x, , z] = pos('FWT-1'); b.cyl(x, 0, z, 6, 6, '#cfd6d6', 6, 32).cyl(x, 6, z, 6, 0.9, '#bfc7c7', 0.8, 32); }
  return b.geometry();
}

export function safetyLayer(): SceneLayer {
  const group = new THREE.Group(), std = () => floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide }));
  const base = new THREE.Mesh(fixed(), std()); base.castShadow = base.receiveShadow = true; group.add(base);
  const gate = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.7, 3.8), floodlit(new THREE.MeshStandardMaterial({ color: '#4f86b8', roughness: 0.5 }))); group.add(gate);
  const paint = painted(std()), tm = RESCUE_MODELS.tender(), cm = RESCUE_MODELS.command(), tender = new Fleet(tm.geo, paint, 3, true), command = new Fleet(cm.geo, paint, 1, true), road = new Fleet(VEHICLE_MODELS.refueller!().geo, paint, 2, true);
  const wreckT = TYPES.N180!, wreckModel = buildAircraft(wreckT), wreck = new Fleet(wreckModel.geo, paint, 1, true);
  const flat = (color: string, o: number) => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color, transparent: true, opacity: o, roughness: 0.05, metalness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.renderOrder = -4; m.visible = false; group.add(m); return m; };
  const spill = flat('#2f2a1c', 0.62), foam = flat('#f2f5f4', 0.9), e = TAXI_EDGE.get(DRAIN.edge)!, a = TAXI_NODE.get(e.a)!, b = TAXI_NODE.get(e.b)!, pool = flat('#33586e', 0.72); pool.position.set((a.x + b.x) / 2, 0.06, a.z - 2);
  const light = new Glows(260, true), smoke = new Glows(620, false); group.add(tender.mesh, command.mesh, road.mesh, wreck.mesh, light.points, smoke.points);
  const slides = new Slides(80), yaws = new Map<string, number>(); let cut = 0, gateY = 0.85; let items: Item[] = [];
  return {
    group, items: () => items,
    update(f) {
      const fu = f.snap.mods.fuel as FuelState | undefined, fi = f.snap.mods.fire as FireState | undefined, re = f.snap.mods.rescue as RescueState | undefined, wa = f.snap.mods.water as WaterState | undefined; if (!fu || !fi || !re || !wa) return;
      const out = f.view !== 'inside' && f.view !== 'under', vx = f.wind.x, vz = f.wind.z, T = performance.now() / 1000;
      for (const x of [base, gate]) x.visible = f.view !== 'under';
      { const [x, , z] = pos('GV-1'); gateY += ((wa.gate ? 2.4 : 0.85) - gateY) * ease(f.dt, 1.5); gate.position.set(x, gateY, z); }
      items = []; tender.begin(); command.begin(); road.begin(); wreck.begin(); light.begin(); smoke.begin();
      const night = 1 - f.day;
      const burn = (x: number, y: number, z: number, size: number, dense: number, seed: number) => { // flames and dark smoke that goes with the wind
        for (let k = 0; k < 16; k++) { const age = (T * 1.7 + frac(seed + k)) % 1, r = size * 0.55 * (1 - age * 0.6); light.put(null, x + (frac(seed * 3 + k) - 0.5) * 2 * r, y + age * size * 1.3, z + (frac(seed * 7 + k) - 0.5) * 2 * r, 1, 0.42 - age * 0.25, 0.08, 1.3 * (1 - age), size * (1.1 - age * 0.5)); }
        plume(x, y + size * 0.7, z, size, dense, seed);
      };
      const plume = (x: number, y: number, z: number, size: number, dense: number, seed: number, tone = 0.12) => { for (let k = 0; k < 46; k++) { const L = 13, age = (f.calm * 0.95 + frac(seed + k * 1.7) * L) % L; smoke.put(null, x + vx * age * 1.2 + (frac(seed + k * 3) - 0.5) * size, y + age * (2.6 + size * 0.22) * (1 - age * 0.022), z + vz * age * 1.2 + (frac(seed + k * 5) - 0.5) * size, tone, tone, tone + 0.01, dense * (1 - age / L), size * 0.7 + age * (0.9 + size * 0.12)); } };
      // Rescue vehicles
      slides.begin(); if (cut !== cutCount()) { cut = cutCount(); yaws.clear(); }
      UNITS.forEach((d, i) => {
        const u = re.u[d.id]!, m = d.kind === 'tender' ? tm : cm; let x: number, z: number, yaw: number;
        const home = getPath(`F|${i}|ST|STBY|0`);
        if (u.m) { const p = poseAt(u.m, f.t, m.wb, false, 3); x = p.x; z = p.z; yaw = p.yaw; }
        else if (u.at === 'ST') { x = home.x[0]!; z = home.z[0]!; yaw = -Math.PI / 2; }
        else { const p = getPath(`F|${i}|ST|${u.at}|0`), n = p.x.length - 1; x = p.x[n]!; z = p.z[n]!; yaw = Math.atan2(-(z - p.z[n - 1]!), x - p.x[n - 1]!); }
        ({ x, z, yaw } = slides.put(d.id, u.m ? u.m.p : u.at, { x, y: 0, z, yaw }, f.dt, f.snap.speed, 14));
        const old = yaws.get(d.id); if (old !== undefined) { let q = yaw - old; q = Math.atan2(Math.sin(q), Math.cos(q)); const lim = f.dt * Math.max(1, f.snap.speed) * 1.1; yaw = old + THREE.MathUtils.clamp(q * ease(f.dt * Math.max(1, f.snap.speed), 6), -lim, lim); } yaws.set(d.id, yaw);
        if (!out) return;
        (d.kind === 'tender' ? tender : command).put(put(x, 0, z, yaw)); const me = M.clone(), inc = u.inc ? re.inc[u.inc] : undefined;
        items.push({ id: d.id, label: nameOf(d.id), x: x - Math.cos(yaw) * (m.wb / 2), y: 0, z: z + Math.sin(yaw) * (m.wb / 2), yaw, size: m.size, ...(inc ? { tone: 'warn' as const } : { quiet: true }) });
        if (inc || (u.m && u.go === undefined && u.at === 'ST')) for (const s of [1, -1]) { if ((T * 2.6 + (s > 0 ? 0.5 : 0) + i * 0.2) % 1 < 0.45) light.put(me, m.beacon[0], m.beacon[1], s * m.beacon[2], 0.2, 0.45, 1, 1.5, 2.6 + night * 2); }
        if (u.m && night > 0.3) for (const s of [1, -1]) light.put(me, m.front, 1.1, s * 1.05, 1, 0.96, 0.85, 1.1, 1.8);
        // Foam jet
        if (inc && !u.m && d.kind === 'tender' && ((inc.kind === 'aircraft' && (inc.heat ?? 0) > 0) || (inc.kind === 'spill' && inc.t1 && f.t - inc.t1 < 60))) {
          const tx = inc.kind === 'aircraft' ? 350 - 17 : pos(`PIT-${inc.place}`)[0], tz = inc.kind === 'aircraft' ? 0 : pos(`PIT-${inc.place}`)[2], sx = x + Math.cos(yaw) * 1, sz = z - Math.sin(yaw), h = m.beacon[1] + 0.4, dx = tx - sx, dz = tz - sz, arc = Math.hypot(dx, dz) * 0.2;
          for (let k = 0; k < 70; k++) { const g = (T * 1.15 + k / 70) % 1; smoke.put(null, sx + dx * g + (frac(k) - 0.5) * g * 3, h * (1 - g) + 1.2 * g + 4 * arc * g * (1 - g), sz + dz * g + (frac(k * 3) - 0.5) * g * 3, 0.95, 0.97, 0.98, 0.62, 0.45 + g * 2); }
        }
      });
      // Road tankers in the bays
      if (out) fu.bay.forEach((l, i) => { if (l > 0) { const [x, , z] = pos(`BAY-${i + 1}`); road.put(put(x + 4, 0.1, z + 0.5, 0)); items.push({ id: `BAY-${i + 1}`, label: '', x: x - 1, y: 0, z, yaw: 0, size: [11, 3.2, 2.6], quiet: true, minor: true }); } });
      // Aircraft on fire
      const air = Object.values(re.inc).find((i) => i.kind === 'aircraft'); foam.visible = false;
      if (air && out) { const x = 350; C.set('#d8dde0'); C2.set('#2f7d8c'); wreck.put(put(x, -0.9, 0, 0), C, C2); const h = air.heat ?? 0; if (h > 0) { burn(x - 17, 1.5, 6, 2 + Math.min(8, h * 0.3), 0.75, 5); burn(x - 14, 1.2, 3, 1 + Math.min(5, h * 0.18), 0.4, 9); } if (air.t1) { foam.visible = true; const r = Math.min(26, 5 + (f.t - air.t1) * 0.35); foam.position.set(x - 16, 0.05, 2); foam.scale.set(r, 1, r * 0.62); } }
      // Spill
      const sp = Object.entries(fu.spill)[0]; spill.visible = !!sp && out;
      if (sp) { const [x, , z] = pos(`PIT-${sp[0]}`), r = Math.sqrt(Math.max(4, sp[1].l) / 6.5); spill.position.set(x, 0.05, z); spill.scale.set(r * 1.25, 1, r); const crew = Object.values(re.inc).find((i) => i.kind === 'spill' && i.place === sp[0])?.t1; if (crew && out) { foam.visible = true; const q = Math.min(r * 1.05, (f.t - crew) * 0.2); foam.position.set(x, 0.07, z); foam.scale.set(q * 1.25, 1, q); } }
      pool.visible = wa.depth > 2 && out; if (pool.visible) { const k = Math.min(1, 0.35 + wa.depth / 90); pool.scale.set(118 * k, 1, 21 * k); }
      // Fire and smoke in the terminal
      for (const d of FIRE_ZONES) {
        const z = fi.z[d.id]!; if (z.q < 1 && z.sm < 1) continue; const x = d.pier ? (d.x0 + d.x1) / 2 + (d.pier === 'A' ? 9 : -9) : (d.x0 + d.x1) / 2 + 30, zz = (d.z0 + d.z1) / 2, y = LEVELS[d.level], seen = f.view === 'inside' ? f.level === d.level : f.view === 'walk' || f.view === 'xray';
        if (seen) { if (z.q > 1) burn(x, y + 0.3, zz, Math.min(4, 0.6 + z.q / 220), 0, 3); const n = Math.round(Math.min(1, z.sm / 45) * 150), w = Math.min(60, 12 + z.sm * 1.4); for (let k = 0; k < n; k++) smoke.put(null, THREE.MathUtils.clamp(x + (frac(k) - 0.5) * 2 * Math.min(w, (d.x1 - d.x0) / 2), d.x0 + 2, d.x1 - 2), y + 2.6 + frac(k * 3) * 1.8 + Math.sin(T * 0.4 + k) * 0.2, THREE.MathUtils.clamp(zz + (frac(k * 5) - 0.5) * 2 * w, d.z0 + 2, d.z1 - 2), 0.22, 0.22, 0.23, 0.34, 7); }
        else if (out && z.sm > 3 && d.level !== 'B1') { const top = d.pier ? 14 : 20; plume(x, top, zz, 3 + z.sm * 0.05, Math.min(0.6, z.sm / 45), 11, fi.fans[d.fan] ? 0.3 : 0.16); if (z.q > 150 && d.pier) burn(x + (d.pier === 'A' ? 7 : -7), y + 1.2, zz, Math.min(3.4, 1 + z.q / 400), 0.25, 21); }
      }
      tender.end(); command.end(); road.end(); wreck.end(); light.end(innerHeight * 1.2); smoke.end(innerHeight * 1.2);
    },
  };
}

/** The underground fuel ring. The colour shows the pressure. */
export function hydrantLayer(): SceneLayer {
  const segs = SECTIONS.flatMap((s) => s.way.slice(1).map((b, i) => ({ id: s.id, a: s.way[i]!, b, w: 3.4 }))), pits = PITS.map((p) => { const [x, , z] = pos(`PIT-${p.id}`), way = SECTIONS.find((s) => s.pier === p.pier)!; const lane = p.pier === 'A' ? (x > -150 ? -110 : -190) : x < 150 ? 110 : 190; return { id: way.id, a: [lane, z] as [number, number], b: [x, z] as [number, number], w: 1.6 }; }), all = [...segs, ...pits, { id: 'FARM', a: [-942, 512] as [number, number], b: [-930, 520] as [number, number], w: 3.4 }];
  const mat = new THREE.MeshBasicMaterial({ transparent: true, fog: false }), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, all.length), m = new THREE.Matrix4(), c = new THREE.Color();
  all.forEach((s, i) => { const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]); m.makeRotationY(-Math.atan2(s.b[1] - s.a[1], s.b[0] - s.a[0])).scale(new THREE.Vector3(l + s.w, 0.7, s.w)).setPosition((s.a[0] + s.b[0]) / 2, -1.6, (s.a[1] + s.b[1]) / 2); mesh.setMatrixAt(i, m); mesh.setColorAt(i, c); });
  mesh.frustumCulled = false; mesh.renderOrder = 41; const group = new THREE.Group(); group.add(mesh);
  return { group, overlay: 'fuel', update(f) {
    const s = f.snap.mods.fuel as FuelState | undefined, deep = f.view === 'under' || f.view === 'xray'; mesh.visible = !!s && (deep || !!f.show.fuel); if (!s || !mesh.visible) return;
    mat.depthTest = !f.show.fuel && !deep; const leak = new Set(Object.entries(s.res?.drop ?? {}).filter(([, d]) => d > 0.5).map(([k]) => k));
    all.forEach((q, i) => { const b = q.id === 'FARM' ? s.bar : s.sec[q.id]!.bar; mesh.setColorAt(i, c.set(leak.has(q.id) ? '#ff5a48' : b > 6 ? '#f2b23c' : b > 2 ? '#a4823c' : '#69767d')); }); mesh.instanceColor!.needsUpdate = true;
  } };
}
