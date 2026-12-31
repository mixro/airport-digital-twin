import * as THREE from 'three';
import type { TrafficState } from '@/engine/systems/traffic';
import type { StandsState, Vehicle } from '@/engine/systems/stands';
import type { Flight } from '@/engine/flights';
import { PARKED } from '@/engine/flights';
import { at, getPath, poseAt } from '@/engine/motion';
import { AIRLINE, TYPES } from '@/seed/fleet';
import { STAND, STANDS } from '@/seed/site';
import { t } from '@/i18n';
import { floodlit } from './flood';
import { buildAircraft, type Anchors } from './models/aircraft';
import { Fleet, glow, painted, part as sendPart, Shape } from './models/shape';
import { cartModel, VEHICLE_MODELS, type VehicleModel } from './models/vehicles';
import { cutCount, ease, History, Slides, turn } from './smooth';
import type { Frame, Item, SceneLayer } from './world';

const M = new THREE.Matrix4(), P = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), W = new THREE.Vector3(), CA = new THREE.Color(), CB = new THREE.Color();
const clamp = THREE.MathUtils.clamp, ramp = (x: number, a: number, b: number) => clamp((x - a) / (b - a), 0, 1), DEG = Math.PI / 180;
/** Matrix of a part: position, turn and size in the space of its parent. */
const part = (parent: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz)).premultiply(parent);

/** Lights and smoke: soft points with their own size and colour. */
export class Glows {
  readonly points: THREE.Points; private n = 0; private p: THREE.BufferAttribute; private c: THREE.BufferAttribute; private s: THREE.BufferAttribute;
  constructor(readonly max: number, add: boolean) {
    const g = new THREE.BufferGeometry(), dyn = (k: number) => { const a = new THREE.BufferAttribute(new Float32Array(max * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', (this.p = dyn(3))); g.setAttribute('tint', (this.c = dyn(4))); g.setAttribute('psize', (this.s = dyn(1)));
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uPx: { value: 900 } },
      vertexShader: 'uniform float uPx; attribute vec4 tint; attribute float psize; varying vec4 vT;\n#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vT = tint; gl_Position = projectionMatrix * mv; gl_PointSize = clamp(uPx * psize / -mv.z, ' + (add ? '2.5, 70.0' : '1.0, 260.0') + ');\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: 'varying vec4 vT;\n#include <common>\n#include <logdepthbuf_pars_fragment>\nvoid main(){\n#include <logdepthbuf_fragment>\n float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; ' + (add ? 'float a = smoothstep(0.35, 0.0, r) + pow(1.0 - r, 2.5) * 0.6; gl_FragColor = vec4(vT.rgb * a * vT.a, 1.0);' : 'gl_FragColor = vec4(vT.rgb, vT.a * pow(1.0 - r, 1.3));') + ' }',
    }));
    this.points.frustumCulled = false; this.points.renderOrder = add ? 31 : 29;
  }
  begin() { this.n = 0; }
  put(m: THREE.Matrix4 | null, x: number, y: number, z: number, r: number, g: number, b: number, a: number, size: number) {
    if (this.n >= this.max || a <= 0.01) return;
    W.set(x, y, z); if (m) W.applyMatrix4(m);
    this.p.setXYZ(this.n, W.x, W.y, W.z); this.c.setXYZW(this.n, r, g, b, a); this.s.setX(this.n++, size);
  }
  end(px: number) { (this.points.material as THREE.ShaderMaterial).uniforms.uPx!.value = px; this.points.geometry.setDrawRange(0, this.n); for (const a of [this.p, this.c, this.s]) sendPart(a, this.n); }
}

const unit = (f: (s: Shape) => void) => { const s = new Shape(); f(s); return s.build(); };
function names(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), list = [...AIRLINE.values()]; c.width = 512; c.height = 64 * list.length;
  const g = c.getContext('2d')!; g.font = 'italic 700 46px "Segoe UI", Arial, sans-serif'; g.textBaseline = 'middle';
  list.forEach((a, i) => { g.fillStyle = a.tail; g.fillText(a.name, 8, 64 * i + 33); });
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; return tx;
}

export const callsign = (f: Flight) => (f.aibt || f.st === 'cancelled' ? f.depNo : f.arrNo);
export const vehicleName = (id: string) => { const [, k, n] = id.split('-'); return `${t(`veh.${k}`)} ${n}`; };

export function trafficLayer(): SceneLayer {
  const group = new THREE.Group();
  const std = (rough: number, metal = 0.1) => floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal, side: THREE.DoubleSide }));
  const paint = painted(std(0.38, 0.12)), plain = std(0.6);
  const planes = Object.fromEntries(Object.values(TYPES).map((T) => { const b = buildAircraft(T); return [T.id, { fleet: new Fleet(b.geo, paint, 40, true), a: b.a }]; })) as Record<string, { fleet: Fleet; a: Anchors }>;
  // Moving parts, shared by all types
  const fan = new Fleet(unit((s) => { for (let i = 0; i < 18; i++) { const a = (i / 18) * 2 * Math.PI, b = a + 0.26; s.tri([[0, 0, 0], [0.02, Math.cos(a), Math.sin(a)], [0.05, Math.cos(b), Math.sin(b)]], i % 6 ? '#4b555b' : '#6d787e'); } s.tube([[0.25, 0, 0.01, 0.01], [0.1, 0, 0.22, 0.22], [0, 0, 0.3, 0.3]], 0, 12, (_x, up) => [up > 0.6 ? '#f2f2f2' : '#2a3034', 0]); }), plain, 90, false, false);
  const propel = new Fleet(unit((s) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * 2 * Math.PI, d = 0.075; s.quad([[0.03, 0.12 * Math.cos(a - d * 4), 0.12 * Math.sin(a - d * 4)], [0.03, Math.cos(a - d), Math.sin(a - d)], [-0.03, Math.cos(a + d), Math.sin(a + d)], [-0.03, 0.12 * Math.cos(a + d * 4), 0.12 * Math.sin(a + d * 4)]], '#2c3337'); } }), plain, 30, false, true);
  const wheel = new Fleet(unit((s) => { for (const z of [0.42, -0.42]) { s.wheel(0, 1, z * 2, 1, 0.62); s.wheel(0, 1, z * 2, 0.5, 0.66, '#9ca6ab'); } }), plain, 260), leg = new Fleet(unit((s) => s.box(0, 0, 0, 1, 1, 1, '#a4adb1')), plain, 160);
  const flap = new Fleet(unit((s) => s.box(-0.5, -0.5, 0, 1, 1, 1, '#aeb7bb')), plain, 340), dark = new Fleet(unit((s) => s.box(0, 0, 0, 1, 1, 1, '#14191c')), plain, 160, false, false);
  const nameTex = names(), nameGeo = new THREE.PlaneGeometry(1, 0.125), rows = new THREE.InstancedBufferAttribute(new Float32Array(120), 1); nameGeo.setAttribute('row', rows);
  const nameMat = new THREE.MeshStandardMaterial({ map: nameTex, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), count = AIRLINE.size;
  nameMat.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float row;').replace('#include <uv_vertex>', `#include <uv_vertex>\n vMapUv = vec2(uv.x, 1.0 - (row + 1.0 - uv.y) / ${count}.0);`); };
  const nameFleet = new Fleet(nameGeo, nameMat, 120, false, false), airlineRow = new Map([...AIRLINE.keys()].map((k, i) => [k, i]));
  const box = new Fleet(new THREE.BoxGeometry(1, 1, 1), floodlit(new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.15 })), 400);
  const models = Object.fromEntries(Object.entries(VEHICLE_MODELS).map(([k, f]) => { const m = f(); return [k, { m, geo: new Fleet(m.geo, paint, 24), ...(m.lift ? { lift: new Fleet(m.lift, paint, 24) } : {}) }]; })) as Record<string, { m: VehicleModel; geo: Fleet; lift?: Fleet }>;
  const cart = new Fleet(cartModel(), paint, 60);
  // Vehicles use the painted material too, so they need the two colour channels.
  for (const f of [...Object.values(models).flatMap((x) => [x.geo, x.lift]), cart]) if (f) for (const n of ['aTail', 'aAccent']) f.mesh.geometry.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(f.max * 3), 3));
  const lights = new Glows(700, true), smoke = new Glows(200, false);
  const fleets = [...Object.values(planes).map((x) => x.fleet), fan, propel, wheel, leg, flap, dark, nameFleet, box, cart, ...Object.values(models).flatMap((x) => (x.lift ? [x.geo, x.lift] : [x.geo]))];
  for (const f of fleets) group.add(f.mesh);
  group.add(lights.points, smoke.points);
  const trail = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, depthTest: false })); trail.frustumCulled = false; trail.renderOrder = 40; trail.visible = false; group.add(trail);
  let trailAt = 0,  items: Item[] = [];
  const slides = new Slides(), yaws = new Map<string, number>(), gaps = new Map<string, number>(), lefts = new Map<string, number>(), dock = new History<string>(), carts = new Map<string, { x: number; z: number; yaw: number }[]>();

  /** Attitude, flaps and other parts that change with the phase of the flight. They move softly to their new value. */
  const soft = new Map<string, { v: number[]; n: number; ph: number }>(); let pic = 0, cut = 0;
  const drawPlane = (f: Flight, fr: Frame, night: number) => {
    const T = TYPES[f.type]!, { fleet, a } = planes[f.type]!, m = f.m!, now = fr.t, base = a.base;
    const parked = PARKED.includes(f.st), raw = poseAt(m, now, base, m.p.startsWith('P|'), 6), old = m.prev && now < m.k[0]![0], spec = old ? m.prev!.p : m.p, K = spec[0]!, path = getPath(spec), s = raw.s, po = { ...raw, ...slides.put(f.id, spec, raw, fr.dt, fr.snap.speed, 8) };
    const hx = Math.cos(po.yaw), hz = -Math.sin(po.yaw), y = po.y;
    let pitch = 0, roll = 0, gear = 1, flaps = 0, spoil = 0, reverse = 0;
    if (K === 'A') {
      const td = path.mark.td!;
      pitch = s < td ? (2.4 + 3 * ramp(y, 14, 1)) * DEG : 5.4 * DEG * (1 - ramp(s, td + 60, td + 420));
      gear = 1 - ramp(y, 640, 720); flaps = y > 5 ? 0.35 + 0.65 * (1 - ramp(y, 500, 760)) : ramp(po.v, 6, 14); spoil = s > td + 20 ? ramp(po.v, 14, 24) : 0; reverse = s > td + 60 ? ramp(po.v, 28, 40) : 0;
      // Tyre smoke stands where the wheels touched the runway.
      const age = (s - td - base) / Math.max(20, po.v);
      if (s > td + base && age < 3.5 && spec.endsWith('|0')) for (const g of a.gear) for (let i = 0; i < 4; i++) { const q = at(path, td + i * 5); smoke.put(null, q.x + age * 1.5, 0.6 + age * (0.8 + i * 0.2), q.z + g.z + i * 0.3, 0.82, 0.84, 0.86, 0.5 * (1 - age / 3.5), 3 + age * 5); }
    } else if (K === 'D') { const air = path.mark.air!; pitch = (9 * ramp(s, air - 260, air + 40) + 4 * ramp(y, 10, 80)) * DEG; gear = 1 - ramp(y, 25, 80); flaps = 0.4 * (1 - ramp(y, 250, 420)); }
    else if (K === 'G') { pitch = (po.pitch / DEG + 4) * DEG; gear = s < 900 ? 1 - ramp(s, 300, 800) : 0; flaps = 0.4; }
    if (y > 30) { const q = at(path, s + 120), o = at(path, s + 240), h1 = Math.atan2(q.z - po.z, q.x - po.x), h2 = Math.atan2(o.z - q.z, o.x - q.x); let d = h2 - h1; d = Math.atan2(Math.sin(d), Math.cos(d)); roll = clamp(d * 3.2, -0.42, 0.42); }
    const engines = !parked && f.st !== 'pushback' && !(f.st === 'startup' && now - f.since < 40), aim = [pitch, roll, flaps, spoil, reverse, 0, engines ? 1 : 0];
    aim[5] = K === 'A' && y > 1 ? 0 : (() => { const q = at(path, s + (K === 'P' ? -2 : 3)), l = Math.hypot(q.x - raw.x, q.z - raw.z); return l < 0.5 ? 0 : clamp(turn(raw.yaw, Math.atan2(-(q.z - raw.z), q.x - raw.x)), -1.1, 1.1) * ramp(l, 0.5, 2); })();
    let sf = soft.get(f.id); if (!sf || sf.n < pic - 2) soft.set(f.id, sf = { v: aim, n: pic, ph: 0 }); sf.n = pic;
    const pace = Math.max(1, Math.min(20, fr.snap.speed)); aim.forEach((q, i) => { sf.v[i]! += (q - sf.v[i]!) * ease(fr.dt * pace, i === 6 ? 0.35 : i > 1 ? 2.5 : 1.6); });
    [pitch, roll, flaps, spoil, reverse] = sf.v as [number, number, number, number, number]; const steer = sf.v[5]!; if (fr.snap.speed > 0) sf.ph += fr.dt * 24 * sf.v[6]!;
    P.compose(V.set(po.x - hx * base, y, po.z - hz * base), Q.setFromEuler(E.set(roll, po.yaw, 0, 'YXZ')), S.set(1, 1, 1)); if (Math.abs(pitch) > 1e-5) P.multiply(M.makeRotationZ(pitch));
    const A = AIRLINE.get(f.airline)!; CA.set(A.tail); CB.set(A.accent); fleet.put(P, CA, CB);
    const dist = fr.cam.position.distanceTo(V.set(po.x, y, po.z)), near = dist < 900;
    items.push({ id: f.id, label: callsign(f), x: po.x - hx * (T.len / 2), y, z: po.z - hz * (T.len / 2), yaw: po.yaw, size: [T.len, a.cy + a.r, a.r * 2.4], ...(f.emergency ? { tone: 'warn' as const } : {}) });
    if (gear > 0.02 && dist < 2500) {
      const up = (h: number) => (1 - gear) * h * 0.9;
      for (const g of a.gear) { for (let i = 0; i < g.n; i++) wheel.put(part(P, g.x + (i - (g.n - 1) / 2) * g.r * 2.3, up(g.h), g.z, 0, 0, 0, g.r, g.r, g.r)); leg.put(part(P, g.x, g.r + up(g.h), g.z, 0, 0, 0, 0.3, Math.max(0.2, (g.h - g.r) * gear), 0.3)); }
      const n = a.nose; wheel.put(part(P, n.x, up(n.h), 0, 0, K === 'P' ? steer * 0.6 : steer, 0, n.r, n.r, n.r * 0.7)); leg.put(part(P, n.x, n.r + up(n.h), 0, 0, 0, 0, 0.2, Math.max(0.2, (n.h - n.r) * gear), 0.2));
    }
    if (near) {
      for (const q of a.flaps) flap.put(part(P, q.x - q.w * 0.35 * flaps + 0.25, q.y - 0.05 - 0.3 * flaps, q.z, -q.di, q.sweep, flaps * 0.6, q.w, 0.14, q.len));
      if (spoil > 0.05) for (const q of a.spoilers) flap.put(part(P, q.x, q.y + 0.1, q.z, 0, q.sweep, spoil * -0.85, q.w, 0.08, q.len));
      if (reverse > 0.05) for (const e of a.engines) if (!e.prop) dark.put(part(P, e.x - e.l * 0.42, e.y - e.r, e.z, 0, 0, 0, 0.7 * reverse, e.r * 2.02, e.r * 2.02));
    }
    if (dist < 1500) for (const e of a.engines) (e.prop ? propel : fan).put(part(P, e.x, e.y, e.z, e.z + sf.ph * (e.prop ? 1 : 1.3), 0, 0, 1, e.r, e.r));
    if (dist < 1200) for (const z of [1, -1]) { const w = a.r * 4.6, i = nameFleet.put(part(P, a.name.x, a.cy + a.name.h * 1.02, z * a.r * 0.885, z > 0 ? -0.5 : 0.5, z > 0 ? 0 : Math.PI, 0, w, w, 1)); if (i >= 0) rows.setX(i, airlineRow.get(f.airline)!); }
    // Doors and holds are open while people work on the aircraft.
    const task = (k: string) => f.tasks?.find((q) => q.k === k);
    if (parked && near && f.tasks) {
      const un = task('unload')!, ld = task('load')!, open = un.st > 0 && ld.st < 2;
      if (open) for (const h of a.hold) { const side = Math.sign(h[2]), w = f.cargo ? 3.4 : T.size === 'E' ? 2.6 : 1.5; dark.put(part(P, h[0], h[1], h[2] * 0.985, 0, 0, 0, w, f.cargo ? a.r : a.r * 0.62, 0.2)); const i = box.put(part(P, h[0], h[1] + (f.cargo ? a.r : a.r * 0.62) + 0.3, h[2] + side * 0.6, side * 0.5, 0, 0, w, 0.08, 1.3)); box.color(i, CA.set('#c9d0d3')); }
      if (task('bridge')!.st > 0 && task('doors')!.st < 2) dark.put(part(P, a.door[0], a.door[1], -a.r * 0.94, 0, 0, 0, T.size === 'E' ? 1.15 : 0.85, 1.95, 0.2));
    }
    // Lights
    const on = !parked || (f.tasks?.find((q) => q.k === 'doors')?.st ?? 0) > 0 ? 1 : 0, L = 0.45 + 0.55 * night, face = (() => { W.set(fr.cam.position.x - po.x, fr.cam.position.y - y, fr.cam.position.z - po.z).normalize(); return Math.max(0, W.x * hx + W.z * hz); })();
    if (on || night > 0.3) { lights.put(P, a.tip[0], a.tip[1], -a.tip[2], 1, 0.1, 0.08, L * 0.9, 0.9); lights.put(P, a.tip[0], a.tip[1], a.tip[2], 0.1, 1, 0.3, L * 0.9, 0.9); lights.put(P, ...a.tail, 1, 1, 0.95, L * 0.8, 0.8); }
    const w = performance.now() / 1000 + (f.sta % 7) * 0.13;
    if (!parked && w % 1.1 < 0.12) { lights.put(P, ...a.top, 1, 0.08, 0.05, 1.2, 1.8); lights.put(P, ...a.belly, 1, 0.08, 0.05, 1.2, 1.8); }
    if (['final', 'goaround', 'landed', 'lineup', 'takeoff'].includes(f.st) && w % 1.3 < 0.09) for (const z of [1, -1]) lights.put(P, a.tip[0], a.tip[1], z * a.tip[2], 1, 1, 1, 1.6, 2.6);
    if (['final', 'landed', 'lineup', 'takeoff'].includes(f.st) && face > 0.2) for (const z of [1, -1]) lights.put(P, 4, a.cy - a.r * 0.5, z * a.r * 1.15, 1, 0.97, 0.88, 2.2 * face, 3.4 + 2 * night);
    else if (['taxiin', 'taxiout', 'holdpoint'].includes(f.st) && face > 0.1) lights.put(P, a.nose.x + 0.3, 1.7, 0, 1, 0.96, 0.85, 1.4 * face, 1.8 + night);
  };

  const drawVehicle = (v: Vehicle, fr: Frame, tr: TrafficState, night: number) => {
    const e = models[v.k]!, m = e.m, now = fr.t, prev = yaws.get(v.id);
    const mv = v.m ?? { p: `V|${v.home}|${v.at}`, k: [] as never[] };
    let x: number, z: number, yaw: number, left = 0, speed = 0, spot = '';
    if (v.m) { const po = poseAt(v.m, now, m.wb, false, 2), L = getPath(v.m.p).len; x = po.x; z = po.z; yaw = po.yaw; speed = po.v; const [, from, to] = v.m.p.split('|') as [string, string, string]; if (to.includes(':') && L - po.s < 14) { spot = to; left = 1 - (L - po.s) / 14; } else if (from.includes(':') && po.s < 14) { spot = from; left = 1 - po.s / 14; } }
    else if (v.at === v.home) { const q = getPath(`V|${v.home}|BSA0`); x = q.x[0]!; z = q.z[0]!; yaw = -Math.PI / 2; }
    else { const q = getPath(mv.p), o = at(q, q.len), b = at(q, q.len - 1.5); x = o.x; z = o.z; yaw = Math.atan2(-(o.z - b.z), o.x - b.x); if (v.at.includes(':')) { spot = v.at; left = 1; } }
    const f = v.f ? tr.flights[v.f] : undefined, T = f ? TYPES[f.type]! : TYPES.N180!, A = planes[T.id]!.a, rate = Math.max(1, fr.snap.speed);
    // At a door the vehicle goes the last metres to the aircraft.
    if (spot && m.dock) { const S0 = STAND.get(spot.split(':')[0]!)!, lat = Math.abs((x - S0.nose[0]) * S0.heading[1] - (z - S0.nose[1]) * S0.heading[0]), gap = Math.max(0, lat - A.r - m.front - 0.15), was = gaps.get(v.id) ?? gap, g = left < 0.05 ? gap : was + (f ? (gap - was) * ease(fr.dt * rate, 1.2) : 0); gaps.set(v.id, g); x += Math.cos(yaw) * g * left; z -= Math.sin(yaw) * g * left; }
    ({ x, z, yaw } = slides.put(v.id, v.m ? v.m.p : v.at, { x, y: 0, z, yaw }, fr.dt, fr.snap.speed, 5));
    // A vehicle that sets off in another direction turns with a limited rate.
    if (prev !== undefined) { const lim = fr.dt * rate * 1.1; yaw = prev + clamp(turn(prev, yaw) * ease(fr.dt * rate, 6), -lim, lim); }
    yaws.set(v.id, yaw); const low = lefts.get(v.id) ?? left; left = low + (left - low) * ease(fr.dt * rate, 3); lefts.set(v.id, left);
    const lift = m.dock ? ramp(left, 0.75, 0.98) : 0, px = x, pz = z;
    P.compose(V.set(px, 0, pz), Q.setFromEuler(E.set(0, yaw, 0, 'YXZ')), S.set(1, 1, 1));
    if (v.k === 'tug') P.multiply(M.makeTranslation(3.2 * ramp(left, 0.6, 0.98), 0, 0));
    e.geo.put(P);
    if (e.lift) { const sill = v.k === 'loader' ? A.cy - A.r * 0.6 : A.cy - A.r * 0.35; e.lift.put(m.liftMode === 'stretch' ? part(P, 0, 0.95, 0, 0, 0, 0, 1, 0.7 + Math.max(0.3, sill - 1.65) * lift, 1) : part(P, 0, Math.max(0, sill - 1.05) * lift, 0)); }
    if (m.carts) {
      let c = carts.get(v.id); if (!c || Math.hypot(c[0]!.x - px, c[0]!.z - pz) > 14 * Math.max(1, fr.snap.speed / 8)) { c = Array.from({ length: m.carts }, (_, i) => ({ x: px - Math.cos(yaw) * (2.4 + i * 3.4), z: pz + Math.sin(yaw) * (2.4 + i * 3.4), yaw })); carts.set(v.id, c); }
      let ax = px - Math.cos(yaw) * 2.3, az = pz + Math.sin(yaw) * 2.3;
      for (const k of c) { const dx = ax - (k.x - Math.cos(k.yaw) * 3), dz = az - (k.z + Math.sin(k.yaw) * 3), l = Math.hypot(dx, dz) || 1; k.yaw = Math.atan2(-dz / l, dx / l); k.x = ax; k.z = az; cart.put(P.compose(V.set(ax, 0, az), Q.setFromEuler(E.set(0, k.yaw, 0)), S.set(1, 1, 1))); ax -= Math.cos(k.yaw) * 3.3; az += Math.sin(k.yaw) * 3.3; }
      P.compose(V.set(px, 0, pz), Q.setFromEuler(E.set(0, yaw, 0, 'YXZ')), S.set(1, 1, 1));
    }
    if (speed > 0.3) { if (performance.now() % 900 < 200) lights.put(P, 0, m.size[1] + 0.2, 0, 1, 0.55, 0.05, 1, 1); if (night > 0.2) for (const s of [1, -1]) { lights.put(P, m.front, 0.9, s * 0.7, 1, 0.95, 0.8, night, 0.9); lights.put(P, m.front - m.size[0], 0.9, s * 0.7, 1, 0.05, 0.03, night * 0.7, 0.6); } }
    items.push({ id: v.id, label: vehicleName(v.id), x: px + Math.cos(yaw) * (m.front - m.size[0] / 2), y: 0, z: pz - Math.sin(yaw) * (m.front - m.size[0] / 2), yaw, size: m.size, minor: true });
  };

  /** Boarding bridges: a round head at the pier, a tunnel that grows and a cab at the aircraft door. */
  const bridge = (stand: (typeof STANDS)[number], k: number, type: string | undefined) => {
    const T = TYPES[type ?? (stand.size === 'E' ? 'W300' : 'N180')]!, A = planes[T.id]!.a, [hx, hz] = stand.heading, [nx, nz] = stand.nose, lx = hz, lz = -hx; // left of the aircraft
    const wall = stand.pier === 'A' ? (nx < -150 ? -165 : -135) : nx < 150 ? 135 : 165, out = Math.sign(nx - wall), side = stand.size === 'E' ? 13 : 9;
    const rx = wall + out * 3, rz = nz + lz * side, back = A.base - A.door[0], sill = A.cy - A.r * 0.35;
    const dx = nx - hx * back + lx * (A.r + 1.5), dz = nz - hz * back + lz * (A.r + 1.5), px = rx + out * (stand.size === 'E' ? 6 : 6.5), pz = rz + lz * 4;
    const e = k * k * (3 - 2 * k), cx = px + (dx - px) * e, cz = pz + (dz - pz) * e, cy = 5 + (sill - 5) * e, y0 = 6.1, len = Math.hypot(cx - rx, cz - rz), yaw = Math.atan2(-(cz - rz), cx - rx), tilt = Math.atan2(cy - y0, len);
    const put = (x: number, y: number, z: number, ry: number, rzz: number, l: number, h: number, w: number, c: string) => box.color(box.put(M.compose(V.set(x, y, z), Q.setFromEuler(E.set(0, ry, rzz, 'YXZ')), S.set(l, h, w))), CA.set(c));
    put((wall + rx) / 2, y0 + 1.3, rz, 0, 0, 3.4, 2.7, 2.6, '#c5cdd0'); put(rx, y0 + 1.35, rz, yaw, 0, 3.8, 3, 3.8, '#9fabb0'); put(rx, y0 / 2, rz, 0, 0, 0.9, y0, 0.9, '#7f8b90');
    const mid = (u: number): [number, number, number] => [rx + (cx - rx) * u, y0 + (cy - y0) * u, rz + (cz - rz) * u];
    const a = mid(0.32), b = mid(0.66); put(a[0], a[1] + 1.35, a[2], yaw, tilt, len * 0.6, 2.8, 2.9, '#d3dadc'); put(b[0], b[1] + 1.3, b[2], yaw, tilt, len * 0.66, 2.5, 2.5, '#bcc6ca');
    put(a[0], a[1] + 1.6, a[2], yaw, tilt, len * 0.58, 0.9, 2.96, '#33444e'); put(b[0], b[1] + 1.6, b[2], yaw, tilt, len * 0.62, 0.8, 2.56, '#33444e');
    const cabYaw = Math.atan2(lz, -lx); // the cab looks at the aircraft
    put(cx, cy + 1.3, cz, yaw + (cabYaw - yaw) * e, 0, 3, 2.9, 3.2, '#e0b33c'); const w = mid(0.74); put(w[0], w[1] / 2, w[2], yaw, 0, 0.6, w[1], 2.2, '#8a969b'); put(w[0], 0.5, w[2], yaw, 0, 1.2, 1, 3.4, '#1b2023');
  };

  return {
    group, overlay: 'trails',
    items: () => items,
    update(fr) {
      const tr = fr.snap.mods.traffic as TrafficState | undefined, st = fr.snap.mods.stands as StandsState | undefined;
      const below = fr.view === 'under' || (fr.view === 'inside' && fr.level === 'B1');
      items = []; for (const f of fleets) f.begin(); lights.begin(); smoke.begin();
      if (!tr || !st) return;
      pic++; slides.begin(); if (cut !== cutCount()) { cut = cutCount(); yaws.clear(); gaps.clear(); lefts.clear(); carts.clear(); soft.clear(); } dock.push(fr.snap.t, () => ({ ...st.docked }));
      if (pic % 600 === 0) for (const [k, q] of soft) if (q.n < pic - 5) soft.delete(k);
      const night = 1 - fr.day; glow.uGlow.value = night * 1.1;
      if (!below) {
        const at_ = new Map<string, string>();
        for (const f of Object.values(tr.flights)) { if (!f.m) continue; if (PARKED.includes(f.st)) at_.set(f.stand, f.type); drawPlane(f, fr, night); }
        for (const v of Object.values(st.v)) drawVehicle(v, fr, tr, night);
        for (const s of STANDS) if (s.contact) bridge(s, dock.at(s.id, fr.t), at_.get(s.id));
      }
      rows.needsUpdate = true;
      for (const f of fleets) f.end(); lights.end(innerHeight); smoke.end(innerHeight * 1.2);
      trail.visible = !!fr.show.trails && !below;
      if (trail.visible && performance.now() - trailAt > 500) {
        trailAt = performance.now(); const p: number[] = [], c: number[] = [];
        for (const f of Object.values(tr.flights)) if (f.m && !PARKED.includes(f.st)) { const q = getPath(f.m.p), A = AIRLINE.get(f.airline)!; CA.set(A.accent); for (let i = 1; i < q.s.length; i++) { const k = q.s[i]! < f.m.s ? 0.35 : 1; p.push(q.x[i - 1]!, q.y[i - 1]! + 1, q.z[i - 1]!, q.x[i]!, q.y[i]! + 1, q.z[i]!); for (let j = 0; j < 2; j++) c.push(CA.r * k, CA.g * k, CA.b * k); } }
        trail.geometry.dispose(); trail.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)).setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
      }
    },
  };
}
