import * as THREE from 'three';
import type { Belts, BagView } from '@/engine/systems/baggage';
import type { Crowd, PaxView } from '@/engine/systems/pax';
import type { TrafficState } from '@/engine/systems/traffic';
import { hm } from '@/engine/time';
import { placePos, walk, walkAt, type P3, type Walk } from '@/engine/walk';
import { AIRLINE, CITY } from '@/seed/fleet';
import { bagTag, carouselLoop, ZONES } from '@/seed/baggage';
import { GROUPS } from '@/seed/passengers';
import { CHECKIN_X, laneX, LEVELS, passportX, type Level } from '@/seed/site';
import { t } from '@/i18n';
import { query } from '@/twin/store';
import { Batch } from './batch';
import { floodlit } from './flood';
import { Fleet, painted, part, Shape } from './models/shape';
import { ease, Slides, Slots, turn } from './smooth';
import type { Frame, Item, SceneLayer } from './world';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
/** Colours that people and bags share. Reading a colour text for each person in each picture is slow. */
const HUES = new Map<string, THREE.Color>(), hue = (c: string) => { let k = HUES.get(c); if (!k) HUES.set(c, k = new THREE.Color(c)); return k; };
const mat = (x: number, y: number, z: number, yaw = 0, pitch = 0, sx = 1, sy = 1, sz = 1) => M.compose(V.set(x, y, z), Q.setFromEuler(E.set(pitch, yaw, 0, 'YXZ')), S.set(sx, sy, sz));
const hash = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
const SKIN = ['#f1c9a5', '#d9a77c', '#b67d52', '#8a5a37', '#5c3a24'], TOP = ['#2f5d7c', '#a8442f', '#e4dfd3', '#3e6b4c', '#26313a', '#c98f2b', '#7b4d79', '#6f8fa8', '#b5b0a4', '#365a8c', '#8c2f4a', '#4a8a86'], LEG = ['#2b3440', '#4a4f57', '#6b5b47', '#1f2429', '#3a5270', '#8a8272'], CASE = ['#22303a', '#7a2230', '#2c5d87', '#33503d', '#8c8f92', '#b77a2a', '#4b3a62', '#111517'];
const pick = (l: string[], i: number, k: number) => l[Math.floor(hash(i, k) * l.length)]!;
const levelOf = (y: number): Level => (y < -2 ? 'B1' : y < 3 ? 'L0' : y < 9 ? 'L1' : 'L2');

/** A walking person: the legs and arms swing with the number `aStep`. */
function personModel() {
  const s = new Shape();
  for (const x of [-0.1, 0.1]) { s.box(x, 0, 0.03, 0.13, 0.08, 0.27, '#1b1e21'); s.box(x, 0.08, 0, 0.15, 0.8, 0.17, '#fff', 1); s.box(x * 2.75, 0.86, 0, 0.1, 0.56, 0.12, '#fff', 2); }
  s.add(new THREE.CylinderGeometry(0.23, 0.17, 0.62, 7, 1).scale(1, 1, 0.62), '#fff', 0, 1.15, 0, 2);
  s.add(new THREE.IcosahedronGeometry(0.125, 1).scale(0.9, 1.12, 1), '#fff', 0, 1.6, 0.01); s.add(new THREE.IcosahedronGeometry(0.135, 1).scale(0.95, 0.9, 1), '#3b2a20', 0, 1.66, -0.03);
  return s.build();
}
function personMaterial() {
  const m = painted(floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }))), before = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { before(s, r); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aStep;').replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.z += aStep * sign(position.x) * (position.y < 0.87 ? 0.87 - position.y : abs(position.x) > 0.22 && position.y < 1.4 ? position.y - 1.42 : 0.0);'); };
  m.customProgramCacheKey = () => `${key}-person`;
  return m;
}

interface Way { p: P3[]; s: number[]; len: number }
const way = (p: P3[]): Way => { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1]! + Math.hypot(p[i]![0] - p[i - 1]![0], p[i]![1] - p[i - 1]![1], p[i]![2] - p[i - 1]![2])); return { p, s, len: s[s.length - 1]! }; };
const spot = { x: 0, y: 0, z: 0, yaw: 0 };
interface Body { id: number; out?: string | undefined; n: number; a: string; b: string; w?: Walk; t0: number; t1: number; mode: number; marks: number; bags: number; x: number; y: number; z: number; yaw: number; far: number; seen: number; ph: number; v: number; swing: number }

/** People, bags, belts and information screens. */
let shared = new Map<number, Body>();
/** All people with their last drawn place. The density layer counts them. */
export const crowdNow = () => shared.values();

export function peopleLayer(): SceneLayer {
  const group = new THREE.Group(), MAX = 3600;
  const model = personModel(), stepAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); model.setAttribute('aStep', stepAttr);
  const crowd = new Fleet(model, personMaterial(), MAX, true, false);
  const caseShape = new Shape(); caseShape.box(0, 0.06, 0, 0.44, 0.62, 0.26, '#fff'); caseShape.box(0, 0.68, 0.08, 0.26, 0.34, 0.03, '#556');
  const bagShape = new Shape(); bagShape.box(0, 0, 0, 0.5, 0.3, 0.74, '#fff'); bagShape.box(0, 0.3, 0, 0.05, 0.03, 0.2, '#333');
  const plain = floodlit(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })), cases = new Fleet(caseShape.build(), plain, 1600, false, false), bags = new Fleet(bagShape.build(), plain, 1800, false, false);
  // Belts: one box for each piece; the colour shows the state of the motor.
  const pieces = ZONES.flatMap((d, k) => { const p = d.path; return p.slice(1).map((b, i) => ({ k, a: p[i]!, b, w: d.kind === 'sorter' ? 1.3 : 1.05 })); });
  const belt = new Fleet(new THREE.BoxGeometry(1, 0.1, 1), floodlit(new THREE.MeshStandardMaterial({ roughness: 0.8 })), pieces.length, false, false), rail = new Fleet(new THREE.BoxGeometry(1, 0.22, 1), floodlit(new THREE.MeshStandardMaterial({ color: '#9aa5a9', roughness: 0.4, metalness: 0.5 })), pieces.length * 2, false, false);
  const upper = new THREE.Group(), hall = new THREE.Group();
  { const b = new Batch(), y = -6;
    for (const z of [640, 652]) { b.box(-28, y, z - 1.5, -18, y + 3, z + 1.5, '#dfe5e6'); b.box(-29, y + 1.4, z - 1, -17, y + 2.4, z + 1, '#26343b'); b.box(-26, y + 3, z - 0.8, -20, y + 3.4, z + 0.8, '#2f6f86'); }
    b.box(-8, y, 624.5, 4, y + 1, 625.6, '#46555c'); for (let i = 0; i < 4; i++) b.box(-7.5 + i * 3, y + 1, 624.8, -5.3 + i * 3, y + 1.8, 624.9, '#67bcd3');
    for (let i = 0; i < 3; i++) b.box(-8 + i * 6, y, 612, -4 + i * 6, y + 0.9, 614, '#b9c2c4');
    for (let x = 36; x <= 124; x += 8) for (const z of [656.5, 661.5, 666.5]) { for (const q of [0, 6.5]) b.box(x + q, y, z - 0.9, x + q + 0.12, y + 4.4, z + 0.9, '#3a5b78'); for (let h = 0; h < 4; h++) b.box(x, y + 0.5 + h * 1.05, z - 0.9, x + 6.6, y + 0.58 + h * 1.05, z + 0.9, '#c9803a'); }
    for (const p of pieces) if (p.a[1] < -4 && p.b[1] < -4) { const n = Math.max(1, Math.round(Math.hypot(p.b[0] - p.a[0], p.b[2] - p.a[2]) / 6)); for (let i = 0; i <= n; i++) { const x = p.a[0] + ((p.b[0] - p.a[0]) * i) / n, z = p.a[2] + ((p.b[2] - p.a[2]) * i) / n; b.box(x - 0.06, y, z - 0.06, x + 0.06, p.a[1] - 0.15, z + 0.06, '#7d898e'); } }
    hall.add(b.mesh(plain, { cast: false })); }
  group.add(crowd.mesh, cases.mesh, bags.mesh, belt.mesh, rail.mesh, hall, upper);

  // Information screens: one picture for all screens
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 384; const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const scr = new THREE.MeshBasicMaterial({ map: tex }), frames = new Batch();
  for (const [x, y, z, w, ry] of [[0, 9.2, 676.7, 9, 0], [-80, 9.2, 676.7, 7, 0], [80, 9.2, 676.7, 7, 0], [-62, 9, 634, 6, Math.PI], [62, 9, 634, 6, Math.PI], [-62, 9, 631.8, 6, 0], [62, 9, 631.8, 6, 0]] as const) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.375), scr), s = ry ? -1 : 1; m.position.set(x, y, z + 0.13 * s); m.rotation.y = ry; m.updateMatrix(); m.matrixAutoUpdate = false; upper.add(m); frames.box(x - w / 2 - 0.12, y - w * 0.19 - 0.1, z - 0.1, x + w / 2 + 0.12, y + w * 0.19 + 0.1, z + 0.1, '#12181b');
  }
  upper.add(frames.mesh(plain, { cast: false }));
  let page = '';
  const paint = (f: Frame) => {
    const px = f.snap.mods.pax as PaxView | undefined, tr = f.snap.mods.traffic as TrafficState | undefined; if (!px || !tr) return;
    const on = f.snap.supply['FIDS-1']?.on !== false, now = f.snap.t - px.age, rows = on ? Object.entries(px.fids).flatMap(([id, s]) => { const q = tr.flights[id]; return q ? [{ q, s }] : []; }).sort((a, b) => a.q.std - b.q.std).slice(0, 8) : [];
    const lines = rows.map(({ q, s }) => { const left = s.etd - now, r = px.acc[q.id]?.closed && px.link ? 'closed' : left < 900 ? 'last' : left < 2400 ? 'board' : s.etd > q.std + 300 ? 'delay' : left < 3900 ? 'go' : 'shop'; return [hm(q.std), q.depNo, CITY.get(q.to)?.name ?? q.to, s.g, t(`px.r.${r}`, { t: hm(s.etd) }), AIRLINE.get(q.airline)!.accent]; });
    const key = JSON.stringify(lines) + hm(f.snap.t); if (key === page) return; page = key;
    const g = canvas.getContext('2d')!; g.fillStyle = on ? '#081115' : '#020303'; g.fillRect(0, 0, 1024, 384); g.textBaseline = 'middle';
    if (on) { g.fillStyle = '#17333f'; g.fillRect(0, 0, 1024, 50); g.font = '600 27px sans-serif'; g.fillStyle = '#fff'; g.fillText(t('sign.departures'), 22, 26); g.textAlign = 'right'; g.fillText(hm(f.snap.t), 1002, 26); g.textAlign = 'left';
      lines.forEach((l, i) => { const y = 72 + i * 40; if (i % 2) { g.fillStyle = '#0e1c22'; g.fillRect(0, y - 20, 1024, 40); } g.fillStyle = l[5]!; g.fillRect(118, y - 11, 8, 22); g.font = '500 25px sans-serif'; g.fillStyle = '#ffd166'; g.fillText(l[0]!, 22, y); g.fillText(l[1]!, 138, y); g.fillText(l[2]!, 270, y, 330); g.fillStyle = '#fff'; g.fillText(l[3]!, 640, y); g.fillStyle = '#ffd166'; g.fillText(l[4]!, 730, y, 280); }); }
    tex.needsUpdate = true;
  };

  const zoneWay = ZONES.map((d) => way(d.path)), loopWay = ZONES.map((d) => (d.kind === 'carousel' ? way(carouselLoop(Number(d.id.split('-')[1]) - 1)) : undefined));
  const walkers = new Slides(80), riders = new Slides(12), cells = new Slots(), heads = new Map<number, number>();
  let only: Level | null = null, bodies = new Map<number, Body>(), list: Body[] = [], belts: Belts | null = null, beltAt = 0, items: Item[] = [], ask = 0, askB = 0, paintAt = 0;
  const steady = (b: Body): number => {
    const k = b.b, n = Number(k.split('.')[1] ?? 0);
    if (b.mode === 1) { if (k[0] === 'C') return n < 6 ? Math.PI / 2 : -Math.PI / 2; if (k[0] === 'j' || k[0] === 'U' || k[0] === 'k') return 0; return Math.PI; }
    if (b.mode === 3) { if (!n) return k[0] === 'i' ? 0 : Math.PI; const a = placePos(`${k.split('.')[0]}.${Math.max(0, n - ('cqi'.includes(k[0]!) ? 2 : 1))}`), c = placePos(k); return Math.atan2(a[0] - c[0], a[2] - c[2]) || Math.PI; }
    return hash(b.id, 7) * 6.28;
  };
  const load = (c: Crowd) => {
    const next = new Map<number, Body>(), R = c.rows;
    for (let i = 0; i < R.length; i += 9) {
      const id = R[i]!, a = c.keys[R[i + 2]!]!, [b, out] = c.keys[R[i + 3]!]!.split('|') as [string, string?], old = bodies.get(id), o: Body = old ?? { id, n: 1, a, b, t0: 0, t1: 0, mode: 0, marks: 0, bags: 0, x: NaN, y: 0, z: 0, yaw: 0, far: 0, seen: 0, ph: hash(id, 1) * 6, v: 0, swing: 0 };
      o.out = out; if (!old || old.a !== a || old.b !== b || old.mode !== R[i + 6]) { o.w = undefined; o.a = a; o.b = b; }
      o.n = R[i + 1]!; o.t0 = R[i + 4]!; o.t1 = R[i + 5]!; o.mode = R[i + 6]!; o.marks = R[i + 7]!; o.bags = R[i + 8]!; next.set(id, o);
    }
    bodies = next; shared = next;
  };
  /** Where is this person at time `t`? */
  const locate = (b: Body, now: number) => {
    if (b.mode === 0 && b.t1 > b.t0) { b.w ??= walk(b.a, b.b, b.out); return walkAt(b.w, (now - b.t0) / (b.t1 - b.t0), spot); }
    const p = placePos(b.b); spot.x = p[0]; spot.y = p[1]; spot.z = p[2]; spot.yaw = steady(b); return spot;
  };

  const person = (x: number, y: number, z: number, yaw: number, id: number, step: number, staff: string | null, size = 1) => {
    if (staff && only && levelOf(y) !== only) return;
    const i = crowd.put(mat(x, y, z, yaw, 0, size, size, size), hue(staff ? '#1c2a38' : pick(LEG, id, 2)), hue(staff ?? pick(TOP, id, 3))); if (i < 0) return;
    crowd.color(i, hue(pick(SKIN, id, 4))); stepAttr.setX(i, step);
  };
  const staffAt = (px: PaxView) => {
    const L1 = LEVELS.L1;
    GROUPS.forEach((d, gi) => { const g = px.g[d.id]; if (!g || !d.staff) return;
      for (let i = 0; i < d.desks; i++) {
        if (!g.sv[i]) continue; // closed
        const key = d.server(i), id = 9000 + gi * 40 + i, n = Number(key.slice(1).split('.')[0]);
        if (key[0] === 'C') { const k = Number(key.split('.')[1]), s = k < 6 ? -1 : 1; person(CHECKIN_X[n]! + s * 2.1, L1, 656.9 + (k % 6) * 2.8, (s * Math.PI) / 2, id, 0, '#1f7a8c'); }
        else if (key[0] === 'S') { const x = laneX(n); for (const [dx, z, yaw] of [[-2.6, 647, 1.6], [-2.6, 642.4, 1.4], [1.4, 638.4, 0], [3, 640, -1.2], [-2.5, 636.4, 1.5]] as const) person(x + dx, L1, z, yaw, id * 5 + z * 3, 0, '#3f4f8a'); }
        else if (key[0] === 't') for (let q = 0; q < 3; q++) person((n ? 7 : -7) - 2 + q * 2, L1, 602.4, 0, id * 5 + q, 0, '#3f4f8a');
        else if (key[0] === 'p') person(passportX(n) - 0.2, L1, 623.4, 0, id, 0, '#26523f'); else if (key[0] === 'j') person(-71.7 + n * 11, 0, 615.6, Math.PI, id, 0, '#26523f');
        else person(-30 + n * 20, 0, 663.8, Math.PI, id, 0, '#26523f');
      } });
  };
  const at = (w: Way, u: number) => walkAt(w, u, spot);

  return {
    group,
    update(f) {
      const now = performance.now(), sel = f.selected?.startsWith('PX-') ? Number(f.selected.slice(3)) : -1, bagSel = f.selected?.startsWith('BG-') ? Number(f.selected.slice(3)) : -1, inner = f.inner || bagSel >= 0, one = f.view === 'inside' || f.view === 'walk' ? f.level : null;
      const people = inner || f.view === 'walk' || sel >= 0 || f.focus.distanceTo(V.set(0, 0, 660)) < 420, low = one === null ? inner : one === 'B1'; only = one;
      upper.visible = one === 'L1' || (inner && one === null); hall.visible = belt.mesh.visible = rail.mesh.visible = low;
      if (people && now > ask) { ask = now + 60_000; void query<Crowd>({ q: 'mod', mod: 'pax', name: 'crowd' }).then((c) => { if (c) load(c); }).finally(() => { ask = performance.now() + (f.snap.speed > 10 ? 500 : 900); }); }
      if (inner && now > askB) { askB = now + 60_000; void query<Belts>({ q: 'mod', mod: 'baggage', name: 'belts' }).then((c) => { belts = c; beltAt = c?.t ?? 0; }).finally(() => { askB = performance.now() + (f.snap.speed > 10 ? 400 : 900); }); }
      if (upper.visible && now > paintAt) { paintAt = now + 1500; paint(f); }
      const c = f.cam.position, limit = Math.round((f.detail >= 1 ? 3000 : f.detail > 0.5 ? 2000 : 700));
      crowd.begin(); cases.begin(); bags.begin(); belt.begin(); rail.begin(); items = [];
      const px = f.snap.mods.pax as PaxView | undefined;
      if (people) {
        list = [];
        walkers.begin();
        for (const b of bodies.values()) {
          const q = locate(b, f.t), first = Number.isNaN(b.x), v = Math.max(1, f.snap.speed), d = Math.hypot(q.x - b.x, q.z - b.z), walking = b.mode === 0 && b.t1 > b.t0; let aim = q.yaw;
          // In a queue people step forward to the next free place. All others follow their way.
          if (b.mode === 3 && !first && d < 15 * v && Math.abs(q.y - b.y) < 2) {
            b.v += (Math.min(1.5, d * 3) - b.v) * ease(f.dt * v, 8); const m = Math.min(d, b.v * v * f.dt), k = d > 0 ? m / d : 0; aim = d > 0.12 ? Math.atan2(q.x - b.x, q.z - b.z) : q.yaw;
            b.x += (q.x - b.x) * k; b.z += (q.z - b.z) * k; b.y += (q.y - b.y) * k; b.far = d > 0.12 ? 1 : 0; const p = walkers.put(b.id, 'q', b, f.dt, v, 1.6); p.x = b.x; p.y = b.y; p.z = b.z;
          } else {
            const x = b.x, z = b.z, key = `${b.a}>${b.b}/${b.mode}`; spot.yaw = 0; const p = walkers.put(b.id, key, spot, f.dt, v, 2.2, 11); b.x = p.x; b.y = p.y; b.z = p.z; b.v = 0;
            const g = first ? 0 : Math.hypot(b.x - x, b.z - z); b.far = (walking && f.t < b.t1 && f.t > b.t0) || g > 0.2 * f.dt * v ? 1 : 0;
          }
          b.yaw = first ? aim : b.yaw + turn(b.yaw, aim) * ease(f.dt * Math.min(20, v), 7); b.swing += ((f.snap.speed ? b.far : 0) - b.swing) * ease(f.dt, 7);
          const l = levelOf(b.y), outside = b.z > 684 || (b.y < 1 && Math.abs(b.x) > 164.5);
          if (b.id !== sel && (one ? l !== one && !(b.y > LEVELS[one] - 1 && b.y < LEVELS[one] + 4) : !inner && !outside)) continue;
          b.seen = Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z); list.push(b);
        }
        let near = Infinity;
        const total = list.reduce((s, b) => s + b.n, 0); if (total > limit) { list.sort((a, b) => a.seen - b.seen); let n = 0; for (const b of list) { n += b.n; if (n > limit) { near = b.seen; break; } } }
        const move = f.snap.speed === 0 ? 0 : f.dt * 5.4 * Math.min(3, Math.max(1, f.snap.speed));
        for (const b of list) {
          if (b.seen > near && b.id !== sel) continue;
          const sin = Math.sin(b.yaw), cos = Math.cos(b.yaw); if (b.far) b.ph += move;
          for (let k = 0; k < b.n; k++) {
            const side = k ? ((k % 2 ? 1 : -1) * 0.62 * Math.ceil(k / 2)) : 0, back = k ? 0.25 + hash(b.id, k + 9) * 0.35 : 0, child = b.n > 2 && k > 1, x = b.x + cos * side - sin * back, z = b.z - sin * side - cos * back;
            person(x, b.y, z, b.yaw, b.id * 7 + k, Math.sin(b.ph + k) * 0.42 * b.swing, null, child ? 0.62 + hash(b.id, k) * 0.15 : 0.92 + hash(b.id, k + 3) * 0.14);
          }
          const wheels = b.bags + (hash(b.id, 5) > 0.45 ? 1 : 0);
          if (b.seen < 180) for (let k = 0; k < Math.min(4, wheels); k++) { const i = cases.put(mat(b.x - sin * (0.55 + k * 0.35) - cos * 0.3, b.y, b.z - cos * (0.55 + k * 0.35) + sin * 0.3, b.yaw, 0, 1, k < b.bags ? 1.1 : 0.8, 1)); cases.color(i, hue(pick(CASE, b.id, k + 20))); }
          items.push({ id: `PX-${b.id}`, label: t('pers.title'), x: b.x, y: b.y, z: b.z, yaw: b.yaw, size: [0.5 + (b.n - 1) * 0.5, 1.75, 0.5], indoor: levelOf(b.y), minor: true, quiet: true });
        }
        if (px && inner) staffAt(px);
      }
      if (inner && belts) {
        const view = f.snap.mods.baggage as BagView, ahead = Math.max(-60, Math.min(30, f.t - beltAt)), R = belts.rows, pow = f.snap.supply['LV-BH']?.on !== false;
        riders.begin(); cells.begin();
        for (let i = 0; i < R.length; i += 4) {
          const id = R[i]!, k = R[i + 1]!, d = ZONES[k]!, u = R[i + 2]! + belts.rate[k]! * ahead; let x: number, y: number, z: number, yaw: number;
          if (d.kind === 'store') { const n = cells.of(id) % 432; x = 36.9 + (n % 12) * 8 + Math.floor((n % 36) / 12) * 1.9; z = [656.5, 661.5, 666.5][Math.floor(n / 36) % 3]!; y = -5.42 + (Math.floor(n / 108) % 4) * 1.05; yaw = 0; if (x > 131) continue; }
          else { const L = loopWay[k], q = L && u > 1 ? at(L, (((u - 1) * d.time * 0.6) / L.len + hash(id, 6)) % 1) : at(zoneWay[k]!, d.loop ? ((u % 1) + 1) % 1 : Math.min(1, Math.max(0, u))); x = q.x; y = q.y + 0.06; z = q.z; yaw = q.yaw + (hash(id, 8) - 0.5) * 0.3;
            // Bags change to the next belt, turn at corners and wait without a jump.
            const p = riders.put(id, `${k}/${beltAt}`, { x, y, z, yaw: 0 }, f.dt, f.snap.speed, 2.5); x = p.x; y = p.y; z = p.z; const w = heads.get(id); yaw = w === undefined ? yaw : w + turn(w, yaw) * ease(f.dt * Math.max(1, Math.min(20, f.snap.speed)), 5); heads.set(id, yaw); }
          if (id !== bagSel && one ? (one === 'L1' ? y < 6 : one === 'L0' ? d.kind !== 'carousel' || y < 0.3 : one === 'B1' ? y > 0 : true) : false) continue;
          if (id === bagSel) items.push({ id: `BG-${id}`, label: `${t('bg.one')} ${bagTag(id)}`, x, y, z, yaw, size: [0.8, 0.6, 0.5], indoor: levelOf(y), minor: true });
          bags.color(bags.put(mat(x, y, z, yaw)), hue(id === bagSel ? '#ffd166' : pick(CASE, id, 21)));
        }
        cells.end(); if (heads.size > 4000) heads.clear();
        if (low) pieces.forEach(({ k, a, b, w }) => {
          if (one && a[1] > 0 && b[1] > 0) return;
          const z = view.z[ZONES[k]!.id]!, l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), yaw = Math.atan2(b[0] - a[0], b[2] - a[2]), pitch = -Math.atan2(b[1] - a[1], Math.hypot(b[0] - a[0], b[2] - a[2])), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2;
          belt.color(belt.put(mat(mx, my, mz, yaw, pitch, w, 1, l + w * 0.5)), hue(z.jam || z.es ? '#c9382c' : !pow || z.iso ? '#15191b' : !z.on ? '#b9791f' : z.held ? '#7a6a35' : '#3b4b52'));
          for (const s of [-1, 1]) rail.put(mat(mx + Math.cos(yaw) * s * (w / 2 + 0.06), my + 0.02, mz - Math.sin(yaw) * s * (w / 2 + 0.06), yaw, pitch, 0.07, 1, Math.max(0.1, l - w)));
        });
      }
      for (const x of [crowd, cases, bags, belt, rail]) x.end();
      part(stepAttr, crowd.count);
    },
    items: () => items,
  };
}
