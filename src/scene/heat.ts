import * as THREE from 'three';
import { poseAt } from '@/engine/motion';
import type { TrafficState } from '@/engine/systems/traffic';
import { AIR_ZONES } from '@/seed/hvac';
import { LEVELS } from '@/seed/site';
import { REGISTRY } from '@/seed/registry';
import { LOUD, noiseRadius } from './noise';
import { crowdNow } from './people';
import type { Frame, SceneLayer } from './world';

/** Coloured surfaces over the airport: temperature, passenger density, queue time and noise. All values come from the engine. */
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), C = new THREE.Color();
export const HEAT = { cold: '#3f8fe0', good: '#35b779', warm: '#f2b23c', hot: '#e0452f' };
const shapes = { box: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), disc: () => new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2) };
function sheet(shape: keyof typeof shapes, max: number, opacity: number) {
  const mesh = new THREE.InstancedMesh(shapes[shape](), new THREE.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false, depthTest: false }), max); mesh.frustumCulled = false; mesh.renderOrder = 8; mesh.count = 0; mesh.visible = false; mesh.setColorAt(0, C.set('#fff'));
  return { mesh, put(x: number, y: number, z: number, sx: number, sy: number, sz: number, c: string) { if (mesh.count >= max) return; mesh.setMatrixAt(mesh.count, M.compose(P.set(x, y, z), Q, S.set(sx, sy, sz))); mesh.setColorAt(mesh.count++, C.set(c)); }, done() { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; } };
}
type Sheet = ReturnType<typeof sheet>;
/** A layer that is calculated again twice a second while it is switched on. */
const heat = (overlay: string, s: Sheet, draw: (f: Frame, s: Sheet, on: (level: string) => boolean) => void) => (): SceneLayer => {
  const group = new THREE.Group(); group.add(s.mesh); let at = 0, key = '';
  return { group, overlay, update(f) {
    s.mesh.visible = !!f.show[overlay]; const k = `${f.view}${f.level}`; if (!s.mesh.visible || (performance.now() < at && k === key)) return; at = performance.now() + 500; key = k; s.mesh.count = 0;
    draw(f, s, (l) => (f.view === 'inside' || f.view === 'walk' ? l === f.level : f.view === 'under' ? l === 'B1' : l !== 'B1')); s.done();
  } };
};
const ZONES = [...AIR_ZONES.map((z) => ({ id: z.id, level: z.level as string, x0: z.x0, x1: z.x1, z0: z.z0, z1: z.z1 })), ...['HZ-SRV', 'HZ-AOC'].map((id) => { const a = REGISTRY.assets.get(id)!, [w, , d] = a.size!; return { id, level: a.level as string, x0: a.pos[0] - w / 2, x1: a.pos[0] + w / 2, z0: a.pos[2] - d / 2, z1: a.pos[2] + d / 2 }; })];
export const tempColour = (t: number, want: number) => (t < want - 2 ? HEAT.cold : t < want + 1.5 ? HEAT.good : t < want + 3.5 ? HEAT.warm : HEAT.hot);
export const queueColour = (min: number) => (min < 5 ? HEAT.good : min < 15 ? HEAT.warm : HEAT.hot);
export const densityColour = (n: number) => (n < 0.25 ? HEAT.good : n < 0.6 ? HEAT.warm : HEAT.hot);
const CELL = 6, QUEUES = ['CK-1', 'CK-2', 'CK-3', 'CK-4', 'KSK-1', 'SEC-W', 'SEC-E', 'TRF-1', 'PPD-1', 'PPA-1', 'CUS-1'];

export const heatLayers = (): (() => SceneLayer)[] => [
  heat('temp', sheet('box', ZONES.length, 0.42), (f, s, on) => { for (const z of ZONES) if (on(z.level)) s.put((z.x0 + z.x1) / 2, LEVELS[z.level as 'L1'] + 0.25, (z.z0 + z.z1) / 2, z.x1 - z.x0 - 1, 0.1, z.z1 - z.z0 - 1, tempColour(f.snap.points[`${z.id}.temp`]?.v ?? 24, z.id === 'HZ-SRV' ? 22 : z.id === 'HZ-BAG' ? 26 : 24)); }),
  heat('density', sheet('box', 1500, 0.5), (_f, s, on) => {
    const cells = new Map<string, number>(); for (const b of crowdNow()) if (Number.isFinite(b.x)) { const l = b.y < -2 ? 'B1' : b.y < 3 ? 'L0' : b.y < 9 ? 'L1' : 'L2'; if (!on(l)) continue; const k = `${Math.floor(b.x / CELL)}|${l}|${Math.floor(b.z / CELL)}`; cells.set(k, (cells.get(k) ?? 0) + b.n); }
    for (const [k, n] of cells) { const [x, l, z] = k.split('|') as [string, 'L1', string], d = n / CELL ** 2; s.put((Number(x) + 0.5) * CELL, LEVELS[l] + 0.2, (Number(z) + 0.5) * CELL, CELL - 0.3, 0.15 + d * 3, CELL - 0.3, densityColour(d)); }
  }),
  heat('queue', sheet('box', QUEUES.length, 0.6), (f, s, on) => { for (const id of QUEUES) { const a = REGISTRY.assets.get(id)!, w = f.snap.points[`${id}.wait`]?.v ?? 0; if (on(a.level as string)) s.put(a.pos[0], a.pos[1], a.pos[2], 5, 0.4 + w * 0.6, 5, queueColour(w)); } }),
  heat('noise', sheet('disc', 200, 0.22), (f, s) => {
    const tr = f.snap.mods.traffic as TrafficState | undefined; if (!tr) return;
    for (const a of Object.values(tr.flights)) { if (!a.m || !LOUD[a.st]) continue; const p = poseAt(a.m, f.t, 12); for (const [lim, c] of [[65, HEAT.good], [75, HEAT.warm], [85, HEAT.hot]] as const) { const r = noiseRadius(a.st, lim, Math.max(0, p.y)); if (r > 5) s.put(p.x, 1, p.z, r, 1, r, c); } }
  }),
];
